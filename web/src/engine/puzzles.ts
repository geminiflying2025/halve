import type { Polygon, PuzzleDef, Vec2 } from '../game/types.ts';
import { ensurePositiveOrientation, getBounds, polygonCentroid } from './geometry.ts';
import { createRng, hashString } from './prng.ts';

function rotatePolygon(poly: Polygon, angle: number): Polygon {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return poly.map((p) => ({
    x: p.x * c - p.y * s,
    y: p.x * s + p.y * c,
  }));
}

function normalizeAndCenter(
  outer: Polygon,
  holes: Polygon[] = [],
  targetRadius = 0.78
): { outer: Polygon; holes: Polygon[] } {
  const cleanOuter = ensurePositiveOrientation(outer);
  const cleanHoles = holes.map((h) => ensurePositiveOrientation(h));
  const b = getBounds(cleanOuter);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const halfW = (b.maxX - b.minX) / 2;
  const halfH = (b.maxY - b.minY) / 2;
  const maxHalf = Math.max(halfW, halfH, 1e-4);
  const scaleFactor = targetRadius / maxHalf;

  const xform = (poly: Polygon) =>
    poly.map((p) => ({
      x: (p.x - cx) * scaleFactor,
      y: (p.y - cy) * scaleFactor,
    }));

  // Also gently nudge toward true centroid for visual balance
  const centeredOuter = xform(cleanOuter);
  const centeredHoles = cleanHoles.map(xform);
  const cen = polygonCentroid(centeredOuter);
  const shiftX = -cen.x * 0.25;
  const shiftY = -cen.y * 0.25;
  const shift = (poly: Polygon) =>
    poly.map((p) => ({ x: p.x + shiftX, y: p.y + shiftY }));

  return {
    outer: shift(centeredOuter),
    holes: centeredHoles.map(shift),
  };
}

/** Smooth organic asymmetric convex polygon (5-7 vertices, visually deceptive). */
function genConvexShape(rng: () => number): Polygon {
  const vertices = 5 + Math.floor(rng() * 3); // 5..7
  const angles: number[] = [];
  for (let i = 0; i < vertices; i++) {
    const base = (i / vertices) * Math.PI * 2;
    const jitter = (rng() - 0.5) * ((Math.PI * 2) / vertices) * 0.32;
    angles.push(base + jitter);
  }
  angles.sort((a, b) => a - b);

  const stretchX = 0.85 + rng() * 0.45;
  const stretchY = 0.85 + rng() * 0.45;
  const pts: Vec2[] = angles.map((a, idx) => {
    // Give one side slightly wider weight to create optical illusion
    const r = 0.65 + rng() * 0.35 + (idx === 0 ? 0.14 : 0);
    return {
      x: Math.cos(a) * r * stretchX,
      y: Math.sin(a) * r * stretchY,
    };
  });

  // Compute convex hull (Graham/Andrew monotone chain) so guaranteed convex
  const sorted = [...pts].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross2 = (o: Vec2, a: Vec2, b: Vec2) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Vec2[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross2(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross2(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  const hull = lower.concat(upper);
  const rot = rng() * Math.PI * 2;
  return rotatePolygon(hull, rot);
}

/** Curated architectural concave silhouettes (L, T, Stair, Arrow, Wedge, Keystone) with parametric variety. */
function genConcaveShape(rng: () => number): Polygon {
  const family = Math.floor(rng() * 6);
  let poly: Polygon;

  if (family === 0) {
    // Asymmetric L-block
    const w = 1.2 + rng() * 0.4;
    const h = 1.2 + rng() * 0.4;
    const tx = 0.42 + rng() * 0.24;
    const ty = 0.42 + rng() * 0.24;
    poly = [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: ty },
      { x: tx, y: ty },
      { x: tx, y: h },
      { x: 0, y: h },
    ];
  } else if (family === 1) {
    // Bauhaus T-block
    const topW = 1.3 + rng() * 0.35;
    const stemW = 0.42 + rng() * 0.22;
    const topH = 0.42 + rng() * 0.2;
    const totalH = 1.25 + rng() * 0.3;
    const offset = (rng() - 0.5) * 0.25;
    const leftStem = (topW - stemW) / 2 + offset;
    poly = [
      { x: 0, y: 0 },
      { x: topW, y: 0 },
      { x: topW, y: topH },
      { x: leftStem + stemW, y: topH },
      { x: leftStem + stemW, y: totalH },
      { x: leftStem, y: totalH },
      { x: leftStem, y: topH },
      { x: 0, y: topH },
    ];
  } else if (family === 2) {
    // Stepped Ziggurat / Staircase
    const s1 = 0.45 + rng() * 0.2;
    const s2 = 0.45 + rng() * 0.2;
    const s3 = 0.45 + rng() * 0.2;
    const h1 = 0.45 + rng() * 0.2;
    const h2 = 0.45 + rng() * 0.2;
    const h3 = 0.45 + rng() * 0.2;
    poly = [
      { x: 0, y: 0 },
      { x: s1 + s2 + s3, y: 0 },
      { x: s1 + s2 + s3, y: h1 },
      { x: s1 + s2, y: h1 },
      { x: s1 + s2, y: h1 + h2 },
      { x: s1, y: h1 + h2 },
      { x: s1, y: h1 + h2 + h3 },
      { x: 0, y: h1 + h2 + h3 },
    ];
  } else if (family === 3) {
    // Architectural Arrow / Chevron
    const shaftW = 0.44 + rng() * 0.18;
    const shaftL = 0.65 + rng() * 0.35;
    const headW = 1.2 + rng() * 0.35;
    const headL = 0.65 + rng() * 0.25;
    const halfS = shaftW / 2;
    const halfH = headW / 2;
    poly = [
      { x: 0, y: -halfS },
      { x: shaftL, y: -halfS },
      { x: shaftL, y: -halfH },
      { x: shaftL + headL, y: 0 },
      { x: shaftL, y: halfH },
      { x: shaftL, y: halfS },
      { x: 0, y: halfS },
    ];
  } else if (family === 4) {
    // Notched Pac-Prism / Wedge
    const sides = 7 + Math.floor(rng() * 3);
    const notchIdx = Math.floor(rng() * sides);
    const notchDepth = 0.36 + rng() * 0.16;
    poly = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const r = i === notchIdx ? notchDepth : 0.85 + rng() * 0.22;
      poly.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
  } else {
    // Offset Hammer / Boot
    const baseW = 1.2 + rng() * 0.3;
    const baseH = 0.42 + rng() * 0.18;
    const neckW = 0.44 + rng() * 0.16;
    const neckH = 0.55 + rng() * 0.22;
    const crownW = 0.85 + rng() * 0.3;
    const crownH = 0.38 + rng() * 0.16;
    poly = [
      { x: 0, y: 0 },
      { x: baseW, y: 0 },
      { x: baseW, y: baseH },
      { x: neckW, y: baseH },
      { x: neckW, y: baseH + neckH },
      { x: crownW, y: baseH + neckH },
      { x: crownW, y: baseH + neckH + crownH },
      { x: 0, y: baseH + neckH + crownH },
    ];
  }

  const rot = (Math.floor(rng() * 12) * Math.PI) / 6 + (rng() - 0.5) * 0.25;
  return rotatePolygon(poly, rot);
}

/** Outer silhouette with an off-center geometric cutout (hole) to trick visual intuition. */
function genCutoutShape(rng: () => number): { outer: Polygon; holes: Polygon[] } {
  const outerType = Math.floor(rng() * 3);
  let outer: Polygon;

  if (outerType === 0) {
    // Chamfered architectural slab
    const w = 1.25 + rng() * 0.35;
    const h = 1.05 + rng() * 0.35;
    const c = 0.2 + rng() * 0.18;
    outer = [
      { x: -w / 2 + c, y: -h / 2 },
      { x: w / 2, y: -h / 2 },
      { x: w / 2, y: h / 2 - c },
      { x: w / 2 - c, y: h / 2 },
      { x: -w / 2, y: h / 2 },
      { x: -w / 2, y: -h / 2 + c },
    ];
  } else if (outerType === 1) {
    // Regular-ish octagon / hexagon
    const n = rng() > 0.5 ? 6 : 8;
    const sx = 0.9 + rng() * 0.3;
    const sy = 0.85 + rng() * 0.3;
    outer = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / n;
      outer.push({ x: Math.cos(a) * sx, y: Math.sin(a) * sy });
    }
  } else {
    // Trapezoid monument
    const topW = 0.85 + rng() * 0.35;
    const botW = 1.35 + rng() * 0.3;
    const h = 1.15 + rng() * 0.25;
    outer = [
      { x: -botW / 2, y: -h / 2 },
      { x: botW / 2, y: -h / 2 },
      { x: topW / 2, y: h / 2 },
      { x: -topW / 2, y: h / 2 },
    ];
  }

  // Place a distinct off-center inner cutout strictly inside outer
  const holeSides = rng() > 0.45 ? 4 : 6;
  const holeR = 0.24 + rng() * 0.1;
  const offsetAngle = rng() * Math.PI * 2;
  const offsetDist = 0.14 + rng() * 0.12;
  const hx = Math.cos(offsetAngle) * offsetDist;
  const hy = Math.sin(offsetAngle) * offsetDist;
  const holeRot = rng() * Math.PI;
  const hole: Polygon = [];
  for (let i = 0; i < holeSides; i++) {
    const a = (i / holeSides) * Math.PI * 2 + holeRot;
    hole.push({ x: hx + Math.cos(a) * holeR, y: hy + Math.sin(a) * holeR });
  }

  const rot = rng() * Math.PI * 2;
  return {
    outer: rotatePolygon(outer, rot),
    holes: [rotatePolygon(hole, rot)],
  };
}

/** Bold wide shape ideal for a 2-cut, 3-equal-thirds finale. */
function genTripleShape(rng: () => number): Polygon {
  const variant = Math.floor(rng() * 3);
  let poly: Polygon;
  if (variant === 0) {
    // Tapered architectural trapezoid
    const topW = 0.9 + rng() * 0.45;
    const botW = 1.55 + rng() * 0.3;
    const h = 0.95 + rng() * 0.28;
    poly = [
      { x: -botW / 2, y: -h / 2 },
      { x: botW / 2, y: -h / 2 },
      { x: topW / 2, y: h / 2 },
      { x: -topW / 2, y: h / 2 },
    ];
  } else if (variant === 1) {
    // Elongated asymmetric hexagon
    const w = 1.5 + rng() * 0.25;
    const h = 0.9 + rng() * 0.28;
    poly = [
      { x: -w * 0.5, y: -h * 0.15 },
      { x: -w * 0.2, y: -h * 0.5 },
      { x: w * 0.35, y: -h * 0.46 },
      { x: w * 0.5, y: h * 0.1 },
      { x: w * 0.15, y: h * 0.5 },
      { x: -w * 0.35, y: h * 0.42 },
    ];
  } else {
    // Wide asymmetric diamond-slab
    const w = 1.5 + rng() * 0.25;
    const h = 1.0 + rng() * 0.25;
    poly = [
      { x: -w * 0.5, y: 0.08 * h },
      { x: -w * 0.1, y: -h * 0.52 },
      { x: w * 0.5, y: -h * 0.18 },
      { x: w * 0.32, y: h * 0.48 },
      { x: -w * 0.28, y: h * 0.46 },
    ];
  }
  const rot = (rng() - 0.5) * 0.85;
  return rotatePolygon(poly, rot);
}

/** Generates the deterministic Daily 5-Round Challenge for any UTC dayKey. */
export function generateDailyPuzzles(dayKey: string): PuzzleDef[] {
  const rng = createRng(hashString(`HALVE_DAILY_V1_${dayKey}`));

  // Round 1: Warmup asymmetric convex 50/50
  const r1 = normalizeAndCenter(genConvexShape(rng), [], 0.76);

  // Round 2: Architectural concave 50/50
  const r2 = normalizeAndCenter(genConcaveShape(rng), [], 0.78);

  // Round 3: Ratio twist (33/67 or 25/75)
  const useThirds = rng() > 0.45;
  const r3Targets = useThirds ? [33.3, 66.7] : [25, 75];
  const r3Shape = rng() > 0.5 ? genConvexShape(rng) : genConcaveShape(rng);
  const r3 = normalizeAndCenter(r3Shape, [], 0.77);

  // Round 4: Off-center cutout (hole) 50/50
  const rawCutout = genCutoutShape(rng);
  const r4 = normalizeAndCenter(rawCutout.outer, rawCutout.holes, 0.78);

  // Round 5: Two-cut 3-way equal split (33.3 / 33.3 / 33.3)
  const r5 = normalizeAndCenter(genTripleShape(rng), [], 0.8);

  return [
    {
      id: `${dayKey}_1`,
      title: 'Split in Half',
      subtitle: '1 cut · 50% / 50%',
      kind: 'convex',
      targets: [50, 50],
      cutsRequired: 1,
      outer: r1.outer,
      holes: r1.holes,
      colorSlot: 0,
    },
    {
      id: `${dayKey}_2`,
      title: 'Optical Trick',
      subtitle: '1 cut · 50% / 50%',
      kind: 'concave',
      targets: [50, 50],
      cutsRequired: 1,
      outer: r2.outer,
      holes: r2.holes,
      colorSlot: 1,
    },
    {
      id: `${dayKey}_3`,
      title: useThirds ? 'One Third' : 'Quarter Slice',
      subtitle: useThirds ? '1 cut · 33% / 67%' : '1 cut · 25% / 75%',
      kind: 'ratio',
      targets: r3Targets,
      cutsRequired: 1,
      outer: r3.outer,
      holes: r3.holes,
      colorSlot: 2,
    },
    {
      id: `${dayKey}_4`,
      title: 'Hollow Core',
      subtitle: '1 cut · ignore the void · 50% / 50%',
      kind: 'cutout',
      targets: [50, 50],
      cutsRequired: 1,
      outer: r4.outer,
      holes: r4.holes,
      colorSlot: 3,
    },
    {
      id: `${dayKey}_5`,
      title: 'Triple Split',
      subtitle: '2 cuts · 33% / 33% / 33%',
      kind: 'triple',
      targets: [33.33, 33.33, 33.34],
      cutsRequired: 2,
      outer: r5.outer,
      holes: r5.holes,
      colorSlot: 4,
    },
  ];
}

/** Generates progressive Endless Mode puzzles with escalating variety. */
export function generateEndlessPuzzle(level: number, sessionSeed: number): PuzzleDef {
  const rng = createRng(hashString(`HALVE_ENDLESS_${sessionSeed}_${level}`));
  const colorSlot = (level - 1) % 5;

  // Progressive difficulty curve
  const roll = rng();
  if (level <= 2) {
    const geom = normalizeAndCenter(genConvexShape(rng), [], 0.76);
    return {
      id: `endless_${level}`,
      title: 'Exact Half',
      subtitle: '1 cut · 50% / 50%',
      kind: 'convex',
      targets: [50, 50],
      cutsRequired: 1,
      outer: geom.outer,
      holes: geom.holes,
      colorSlot,
    };
  }

  if (level % 5 === 0) {
    const geom = normalizeAndCenter(genTripleShape(rng), [], 0.8);
    return {
      id: `endless_${level}`,
      title: 'Triple Split',
      subtitle: '2 cuts · 33% / 33% / 33%',
      kind: 'triple',
      targets: [33.33, 33.33, 33.34],
      cutsRequired: 2,
      outer: geom.outer,
      holes: geom.holes,
      colorSlot,
    };
  }

  if (roll < 0.34) {
    const geom = normalizeAndCenter(genConcaveShape(rng), [], 0.78);
    return {
      id: `endless_${level}`,
      title: 'Concave Balance',
      subtitle: '1 cut · 50% / 50%',
      kind: 'concave',
      targets: [50, 50],
      cutsRequired: 1,
      outer: geom.outer,
      holes: geom.holes,
      colorSlot,
    };
  }

  if (roll < 0.66) {
    const raw = genCutoutShape(rng);
    const geom = normalizeAndCenter(raw.outer, raw.holes, 0.78);
    return {
      id: `endless_${level}`,
      title: 'Hollow Core',
      subtitle: '1 cut · 50% / 50%',
      kind: 'cutout',
      targets: [50, 50],
      cutsRequired: 1,
      outer: geom.outer,
      holes: geom.holes,
      colorSlot,
    };
  }

  const ratioChoices: Array<{ targets: number[]; title: string; subtitle: string }> = [
    { targets: [33.3, 66.7], title: 'One Third', subtitle: '1 cut · 33% / 67%' },
    { targets: [25, 75], title: 'Quarter Slice', subtitle: '1 cut · 25% / 75%' },
    { targets: [40, 60], title: 'Golden Lean', subtitle: '1 cut · 40% / 60%' },
  ];
  const choice = ratioChoices[Math.floor(rng() * ratioChoices.length)];
  const rawShape = rng() > 0.5 ? genConvexShape(rng) : genConcaveShape(rng);
  const geom = normalizeAndCenter(rawShape, [], 0.77);

  return {
    id: `endless_${level}`,
    title: choice.title,
    subtitle: choice.subtitle,
    kind: 'ratio',
    targets: choice.targets,
    cutsRequired: 1,
    outer: geom.outer,
    holes: geom.holes,
    colorSlot,
  };
}
