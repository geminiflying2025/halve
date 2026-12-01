import assert from 'node:assert/strict';
import {
  clipPolygonHalfPlane,
  findParallelIdealCut,
  findPivotedIdealCut,
  findVisualCenter,
  makePiece,
  pointInShape,
  polygonArea,
  splitPiece,
} from './geometry.ts';

function approx(a: number, b: number, tol = 1e-4, msg = '') {
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${a} ≈ ${b} (diff ${Math.abs(a - b)})`);
}

// 1. Convex square 50/50 vertical & diagonal
const square = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
];
const sqPiece = makePiece(square);
approx(sqPiece.area, 4, 1e-6, 'square area');

const vSplit = splitPiece(sqPiece, { a: { x: 0, y: -2 }, b: { x: 0, y: 2 } });
assert.equal(vSplit.didSplit, true);
assert.equal(vSplit.posPieces.length, 1);
assert.equal(vSplit.negPieces.length, 1);
approx(vSplit.posPieces[0].area, 2, 1e-5, 'square vertical half A');
approx(vSplit.negPieces[0].area, 2, 1e-5, 'square vertical half B');

const dSplit = splitPiece(sqPiece, { a: { x: -2, y: -2 }, b: { x: 2, y: 2 } });
assert.equal(dSplit.didSplit, true);
approx(dSplit.posPieces[0].area, 2, 1e-5, 'square diagonal half A');
approx(dSplit.negPieces[0].area, 2, 1e-5, 'square diagonal half B');

// 2. Concave U-shape sliced across BOTH prongs (creates 2 pieces on top, 1 U-cup on bottom)
const uShape = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: 0.4, y: 1 },
  { x: 0.4, y: -0.2 },
  { x: -0.4, y: -0.2 },
  { x: -0.4, y: 1 },
  { x: -1, y: 1 },
];
const uPiece = makePiece(uShape);
const expectedUArea = 4 - 0.8 * 1.2; // 3.04
approx(uPiece.area, expectedUArea, 1e-5, 'U-shape area');

const uSplit = splitPiece(uPiece, { a: { x: -2, y: 0.4 }, b: { x: 2, y: 0.4 } });
assert.equal(uSplit.didSplit, true);
assert.equal(uSplit.posPieces.length, 2, 'top of U splits into 2 prongs');
assert.equal(uSplit.negPieces.length, 1, 'bottom of U stays 1 cup');
const uTotalAfter =
  uSplit.posPieces.reduce((s, p) => s + p.area, 0) +
  uSplit.negPieces.reduce((s, p) => s + p.area, 0);
approx(uTotalAfter, expectedUArea, 1e-5, 'U-shape area conserved');
// Each top prong is width 0.6 * height 0.6 = 0.36
approx(uSplit.posPieces[0].area, 0.36, 1e-5, 'prong 1 area');
approx(uSplit.posPieces[1].area, 0.36, 1e-5, 'prong 2 area');

// 3. Shape with a hole cut straight through the hole
const hole = [
  { x: -0.4, y: -0.4 },
  { x: 0.4, y: -0.4 },
  { x: 0.4, y: 0.4 },
  { x: -0.4, y: 0.4 },
];
const donut = makePiece(square, [hole]);
const expectedDonutArea = 4 - 0.64; // 3.36
approx(donut.area, expectedDonutArea, 1e-5, 'donut area');
assert.equal(pointInShape(donut.labelPoint, donut.outer, donut.holes), true, 'donut visual center inside solid');

const donutSplit = splitPiece(donut, { a: { x: -2, y: 0 }, b: { x: 2, y: 0 } });
assert.equal(donutSplit.didSplit, true);
assert.equal(donutSplit.posPieces.length, 1);
assert.equal(donutSplit.negPieces.length, 1);
approx(donutSplit.posPieces[0].area, expectedDonutArea / 2, 1e-5, 'donut half A');
approx(donutSplit.negPieces[0].area, expectedDonutArea / 2, 1e-5, 'donut half B');
assert.equal(donutSplit.cutSegments.length, 2, 'cut across hole produces 2 disjoint solid cut chords');
assert.equal(
  pointInShape(donutSplit.posPieces[0].labelPoint, donutSplit.posPieces[0].outer, donutSplit.posPieces[0].holes),
  true,
  'split donut visual center inside solid'
);

// 4. Multi-cut (2 cuts -> 3 pieces) conservation test
const cut1 = splitPiece(sqPiece, { a: { x: -0.333333, y: -2 }, b: { x: -0.333333, y: 2 } });
const allAfter1 = [...cut1.posPieces, ...cut1.negPieces];
const allAfter2 = [];
for (const p of allAfter1) {
  const res = splitPiece(p, { a: { x: 0.333333, y: -2 }, b: { x: 0.333333, y: 2 } });
  if (res.didSplit) allAfter2.push(...res.posPieces, ...res.negPieces);
  else allAfter2.push(p);
}
assert.equal(allAfter2.length, 3, 'two vertical cuts produce 3 pieces');
const areas = allAfter2.map((p) => p.area).sort((a, b) => a - b);
approx(areas[0], 4 / 3, 1e-4, 'third 1');
approx(areas[1], 4 / 3, 1e-4, 'third 2');
approx(areas[2], 4 / 3, 1e-4, 'third 3');

// 5. Random stress test on concave star
const star = [];
for (let i = 0; i < 10; i++) {
  const angle = (i * Math.PI) / 5;
  const r = i % 2 === 0 ? 1.0 : 0.45;
  star.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
}
const starArea = polygonArea(star);
for (let k = 0; k < 24; k++) {
  const ang = (k / 24) * Math.PI;
  const n = { x: Math.cos(ang), y: Math.sin(ang) };
  const origin = { x: Math.sin(ang) * 0.12, y: -Math.cos(ang) * 0.12 };
  const pos = clipPolygonHalfPlane(star, origin, n);
  const neg = clipPolygonHalfPlane(star, origin, { x: -n.x, y: -n.y });
  const sumArea =
    pos.reduce((s, p) => s + polygonArea(p), 0) +
    neg.reduce((s, p) => s + polygonArea(p), 0);
  approx(sumArea, starArea, 1e-4, `star cut ${k} conservation`);
}
const starCenter = findVisualCenter(star);
assert.equal(pointInShape(starCenter, star), true, 'star visual center inside');

// 6. Parallel ideal cut binary search verification
const ideal = findParallelIdealCut(
  square,
  [],
  { a: { x: 0.35, y: -2 }, b: { x: 0.35, y: 2 } },
  [50, 50]
);
assert.ok(ideal !== null, 'ideal cut found');
approx(ideal.a.x, 0, 1e-4, 'ideal vertical cut on square is x=0');

const idealDonut = findParallelIdealCut(
  square,
  [hole],
  { a: { x: -2, y: 0.3 }, b: { x: 2, y: 0.3 } },
  [50, 50]
);
assert.ok(idealDonut !== null, 'ideal donut cut found');
approx(idealDonut.a.y, 0, 1e-4, 'ideal horizontal cut on centered donut is y=0');

// 7. Heavy Core 2x effective mass conservation & ideal cut shift
const offCore = [
  { x: 0.2, y: -0.4 },
  { x: 0.8, y: -0.4 },
  { x: 0.8, y: 0.4 },
  { x: 0.2, y: 0.4 },
]; // area 0.48 on right side
const heavySq = makePiece(square, [], 0, [offCore]);
approx(heavySq.area, 4 + 0.48, 1e-5, 'heavy core adds 1x mass');
const heavySplit = splitPiece(heavySq, { a: { x: 0, y: -2 }, b: { x: 0, y: 2 } });
const heavyTotal =
  heavySplit.posPieces.reduce((s, p) => s + p.area, 0) +
  heavySplit.negPieces.reduce((s, p) => s + p.area, 0);
approx(heavyTotal, 4.48, 1e-5, 'heavy mass conserved');
const heavyIdeal = findParallelIdealCut(
  square,
  [],
  { a: { x: 0, y: -2 }, b: { x: 0, y: 2 } },
  [50, 50],
  [offCore]
);
assert.ok(heavyIdeal !== null && heavyIdeal.a.x > 0.08, 'ideal cut shifts toward heavy core');

// 8. Pivoted ideal cut through an off-center pin
const pivotedIdeal = findPivotedIdealCut(square, [], { x: 0.3, y: 0.2 }, [50, 50]);
assert.ok(pivotedIdeal !== null, 'pivoted ideal cut found');
const pivSplit = splitPiece(sqPiece, { a: pivotedIdeal.a, b: pivotedIdeal.b });
approx(pivSplit.posPieces[0].area / sqPiece.area, 0.5, 1e-3, 'pivoted ideal cut yields 50%');

console.log('✅ All geometry engine tests passed!');
