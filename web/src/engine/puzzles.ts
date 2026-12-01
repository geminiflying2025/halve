import type { Polygon, PuzzleDef, Vec2 } from '../game/types.ts';
import {
  ensurePositiveOrientation,
  findVisualCenter,
  getBounds,
  pointInPolygon,
  polygonCentroid,
} from './geometry.ts';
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
  heavyCores: Polygon[] = [],
  targetRadius = 0.78
): { outer: Polygon; holes: Polygon[]; heavyCores: Polygon[]; transformPt: (p: Vec2) => Vec2 } {
  const cleanOuter = ensurePositiveOrientation(outer);
  const cleanHoles = holes.map((h) => ensurePositiveOrientation(h));
  const cleanCores = heavyCores.map((c) => ensurePositiveOrientation(c));
  const b = getBounds(cleanOuter);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const halfW = (b.maxX - b.minX) / 2;
  const halfH = (b.maxY - b.minY) / 2;
  const maxHalf = Math.max(halfW, halfH, 1e-4);
  const scaleFactor = targetRadius / maxHalf;

  const baseXform = (p: Vec2): Vec2 => ({
    x: (p.x - cx) * scaleFactor,
    y: (p.y - cy) * scaleFactor,
  });

  const centeredOuter = cleanOuter.map(baseXform);
  const cen = polygonCentroid(centeredOuter);
  const shiftX = -cen.x * 0.25;
  const shiftY = -cen.y * 0.25;

  const transformPt = (p: Vec2): Vec2 => {
    const q = baseXform(p);
    return { x: q.x + shiftX, y: q.y + shiftY };
  };

  return {
    outer: cleanOuter.map(transformPt),
    holes: cleanHoles.map((h) => h.map(transformPt)),
    heavyCores: cleanCores.map((c) => c.map(transformPt)),
    transformPt,
  };
}

function genConvexShape(rng: () => number): Polygon {
  const vertices = 5 + Math.floor(rng() * 3);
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
    const r = 0.65 + rng() * 0.35 + (idx === 0 ? 0.14 : 0);
    return { x: Math.cos(a) * r * stretchX, y: Math.sin(a) * r * stretchY };
  });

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
  return rotatePolygon(lower.concat(upper), rng() * Math.PI * 2);
}

function genConcaveShape(rng: () => number): Polygon {
  const family = Math.floor(rng() * 6);
  let poly: Polygon;

  if (family === 0) {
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

function genInnerBoxShape(rng: () => number): { outer: Polygon; inner: Polygon } {
  const outerType = Math.floor(rng() * 3);
  let outer: Polygon;

  if (outerType === 0) {
    const w = 1.3 + rng() * 0.3;
    const h = 1.1 + rng() * 0.3;
    const c = 0.2 + rng() * 0.16;
    outer = [
      { x: -w / 2 + c, y: -h / 2 },
      { x: w / 2, y: -h / 2 },
      { x: w / 2, y: h / 2 - c },
      { x: w / 2 - c, y: h / 2 },
      { x: -w / 2, y: h / 2 },
      { x: -w / 2, y: -h / 2 + c },
    ];
  } else if (outerType === 1) {
    const n = rng() > 0.5 ? 6 : 8;
    const sx = 0.95 + rng() * 0.25;
    const sy = 0.9 + rng() * 0.25;
    outer = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / n;
      outer.push({ x: Math.cos(a) * sx, y: Math.sin(a) * sy });
    }
  } else {
    const topW = 0.9 + rng() * 0.3;
    const botW = 1.4 + rng() * 0.25;
    const h = 1.18 + rng() * 0.22;
    outer = [
      { x: -botW / 2, y: -h / 2 },
      { x: botW / 2, y: -h / 2 },
      { x: topW / 2, y: h / 2 },
      { x: -topW / 2, y: h / 2 },
    ];
  }

  const innerSides = rng() > 0.45 ? 4 : 6;
  const innerR = 0.26 + rng() * 0.08;
  const offsetAngle = rng() * Math.PI * 2;
  const offsetDist = 0.16 + rng() * 0.1;
  const hx = Math.cos(offsetAngle) * offsetDist;
  const hy = Math.sin(offsetAngle) * offsetDist;
  const innerRot = rng() * Math.PI;
  const inner: Polygon = [];
  for (let i = 0; i < innerSides; i++) {
    const a = (i / innerSides) * Math.PI * 2 + innerRot;
    inner.push({ x: hx + Math.cos(a) * innerR, y: hy + Math.sin(a) * innerR });
  }

  const rot = rng() * Math.PI * 2;
  return {
    outer: rotatePolygon(outer, rot),
    inner: rotatePolygon(inner, rot),
  };
}

/** Places a pivot pin off-center strictly inside a clean convex/concave shape. */
function genPinShape(rng: () => number): { outer: Polygon; pin: Vec2 } {
  const raw = rng() > 0.35 ? genConvexShape(rng) : genConcaveShape(rng);
  const norm = normalizeAndCenter(raw, [], [], 0.78);
  const center = findVisualCenter(norm.outer);

  // Offset pin meaningfully from center while staying comfortably inside
  let pin = center;
  for (let attempt = 0; attempt < 16; attempt++) {
    const ang = rng() * Math.PI * 2;
    const d = 0.18 + rng() * 0.16;
    const candidate = { x: center.x + Math.cos(ang) * d, y: center.y + Math.sin(ang) * d };
    if (pointInPolygon(candidate, norm.outer)) {
      pin = candidate;
      break;
    }
  }
  return { outer: norm.outer, pin };
}

function genTripleShape(rng: () => number): Polygon {
  const variant = Math.floor(rng() * 3);
  let poly: Polygon;
  if (variant === 0) {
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
  return rotatePolygon(poly, (rng() - 0.5) * 0.85);
}

/** Deterministic Daily 5-Round Challenge (rotating special mechanics across days!). */
export function generateDailyPuzzles(dayKey: string): PuzzleDef[] {
  const rng = createRng(hashString(`HALVE_DAILY_V2_${dayKey}`));

  // Round 1: Warmup asymmetric convex 50/50
  const r1 = normalizeAndCenter(genConvexShape(rng), [], [], 0.76);

  // Round 2: Architectural concave 50/50 OR Anchor Pin pivot
  const usePinR2 = rng() > 0.45;
  const r2Pin = usePinR2 ? genPinShape(rng) : null;
  const r2Concave = !usePinR2 ? normalizeAndCenter(genConcaveShape(rng), [], [], 0.78) : null;

  // Round 3: Ratio twist (33/67 or 25/75)
  const useThirds = rng() > 0.45;
  const r3Targets = useThirds ? [33.3, 66.7] : [25, 75];
  const r3Shape = rng() > 0.5 ? genConvexShape(rng) : genConcaveShape(rng);
  const r3 = normalizeAndCenter(r3Shape, [], [], 0.77);

  // Round 4: Alternate between Hollow Core (0x void) and Heavy Core (2x mass)
  const useHeavyR4 = rng() > 0.45;
  const rawInner = genInnerBoxShape(rng);
  const r4 = useHeavyR4
    ? normalizeAndCenter(rawInner.outer, [], [rawInner.inner], 0.78)
    : normalizeAndCenter(rawInner.outer, [rawInner.inner], [], 0.78);

  // Round 5: Two-cut 3-way equal split (33.3 / 33.3 / 33.3)
  const r5 = normalizeAndCenter(genTripleShape(rng), [], [], 0.8);

  return [
    {
      id: `${dayKey}_1`,
      title: 'Split in Half',
      subtitle: '1 cut · 50% / 50%',
      kind: 'convex',
      targets: [50, 50],
      cutsRequired: 1,
      outer: r1.outer,
      holes: [],
      colorSlot: 0,
    },
    usePinR2 && r2Pin
      ? {
          id: `${dayKey}_2`,
          title: 'Anchor Pivot',
          subtitle: '1 pivoted cut through the pin · 50% / 50%',
          kind: 'pin',
          targets: [50, 50],
          cutsRequired: 1,
          outer: r2Pin.outer,
          holes: [],
          pin: r2Pin.pin,
          colorSlot: 1,
        }
      : {
          id: `${dayKey}_2`,
          title: 'Optical Trick',
          subtitle: '1 cut · 50% / 50%',
          kind: 'concave',
          targets: [50, 50],
          cutsRequired: 1,
          outer: r2Concave!.outer,
          holes: [],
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
      holes: [],
      colorSlot: 2,
    },
    useHeavyR4
      ? {
          id: `${dayKey}_4`,
          title: 'Heavy Core 2×',
          subtitle: 'Inner gold core counts double weight · 50% / 50%',
          kind: 'heavy',
          targets: [50, 50],
          cutsRequired: 1,
          outer: r4.outer,
          holes: [],
          heavyCores: r4.heavyCores,
          colorSlot: 3,
        }
      : {
          id: `${dayKey}_4`,
          title: 'Hollow Core',
          subtitle: 'Ignore the void · 50% / 50%',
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
      holes: [],
      colorSlot: 4,
    },
  ];
}

/** Progressive Endless Mode puzzles showcasing every mechanic including Anchor Pin, 2x Core & Spin! */
export function generateEndlessPuzzle(level: number, sessionSeed: number): PuzzleDef {
  const rng = createRng(hashString(`HALVE_ENDLESS_V2_${sessionSeed}_${level}`));
  const colorSlot = (level - 1) % 5;

  if (level === 1) {
    const geom = normalizeAndCenter(genConvexShape(rng), [], [], 0.76);
    return {
      id: `endless_${level}`,
      title: 'Exact Half',
      subtitle: '1 cut · 50% / 50%',
      kind: 'convex',
      targets: [50, 50],
      cutsRequired: 1,
      outer: geom.outer,
      holes: [],
      colorSlot,
    };
  }

  // Showcase Anchor Pin early on Level 3, Heavy Core on Level 4, Triple Split every 6th
  if (level % 6 === 0) {
    const geom = normalizeAndCenter(genTripleShape(rng), [], [], 0.8);
    return {
      id: `endless_${level}`,
      title: 'Triple Split',
      subtitle: '2 cuts · 33% / 33% / 33%',
      kind: 'triple',
      targets: [33.33, 33.33, 33.34],
      cutsRequired: 2,
      outer: geom.outer,
      holes: [],
      colorSlot,
    };
  }

  // Kinetic Spin levels start appearing at Level 5+
  if (level >= 5 && level % 4 === 1) {
    const raw = rng() > 0.5 ? genConvexShape(rng) : genConcaveShape(rng);
    const geom = normalizeAndCenter(raw, [], [], 0.75);
    const dirSign = rng() > 0.5 ? 1 : -1;
    const speed = dirSign * Math.min(0.36, 0.16 + level * 0.014);
    return {
      id: `endless_${level}`,
      title: 'Kinetic Spin',
      subtitle: 'Moving target · 50% / 50%',
      kind: 'spin',
      targets: [50, 50],
      cutsRequired: 1,
      outer: geom.outer,
      holes: [],
      rotationSpeed: speed,
      colorSlot,
    };
  }

  const roll = rng();
  if (level === 3 || roll < 0.22) {
    const pinGeom = genPinShape(rng);
    return {
      id: `endless_${level}`,
      title: 'Anchor Pivot',
      subtitle: 'Rotate through the pin · 50% / 50%',
      kind: 'pin',
      targets: [50, 50],
      cutsRequired: 1,
      outer: pinGeom.outer,
      holes: [],
      pin: pinGeom.pin,
      colorSlot,
    };
  }

  if (level === 4 || roll < 0.44) {
    const raw = genInnerBoxShape(rng);
    const geom = normalizeAndCenter(raw.outer, [], [raw.inner], 0.78);
    return {
      id: `endless_${level}`,
      title: 'Heavy Core 2×',
      subtitle: 'Gold core counts double weight · 50% / 50%',
      kind: 'heavy',
      targets: [50, 50],
      cutsRequired: 1,
      outer: geom.outer,
      holes: [],
      heavyCores: geom.heavyCores,
      colorSlot,
    };
  }

  if (roll < 0.64) {
    const geom = normalizeAndCenter(genConcaveShape(rng), [], [], 0.78);
    return {
      id: `endless_${level}`,
      title: 'Concave Balance',
      subtitle: '1 cut · 50% / 50%',
      kind: 'concave',
      targets: [50, 50],
      cutsRequired: 1,
      outer: geom.outer,
      holes: [],
      colorSlot,
    };
  }

  if (roll < 0.82) {
    const raw = genInnerBoxShape(rng);
    const geom = normalizeAndCenter(raw.outer, [raw.inner], [], 0.78);
    return {
      id: `endless_${level}`,
      title: 'Hollow Core',
      subtitle: 'Ignore the void · 50% / 50%',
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
  const geom = normalizeAndCenter(rawShape, [], [], 0.77);

  return {
    id: `endless_${level}`,
    title: choice.title,
    subtitle: choice.subtitle,
    kind: 'ratio',
    targets: choice.targets,
    cutsRequired: 1,
    outer: geom.outer,
    holes: [],
    colorSlot,
  };
}

/** Fast, snappy 1-cut puzzles tailored for 60s Blitz Time Attack. */
export function generateBlitzPuzzle(round: number, sessionSeed: number): PuzzleDef {
  const rng = createRng(hashString(`HALVE_BLITZ_${sessionSeed}_${round}`));
  const colorSlot = (round - 1) % 5;
  const roll = rng();

  if (round <= 2 || roll < 0.3) {
    const geom = normalizeAndCenter(genConvexShape(rng), [], [], 0.77);
    return {
      id: `blitz_${round}`,
      title: 'Quick Half',
      subtitle: '50% / 50%',
      kind: 'convex',
      targets: [50, 50],
      cutsRequired: 1,
      outer: geom.outer,
      holes: [],
      colorSlot,
    };
  }
  if (roll < 0.52) {
    const geom = normalizeAndCenter(genConcaveShape(rng), [], [], 0.78);
    return {
      id: `blitz_${round}`,
      title: 'Concave Blitz',
      subtitle: '50% / 50%',
      kind: 'concave',
      targets: [50, 50],
      cutsRequired: 1,
      outer: geom.outer,
      holes: [],
      colorSlot,
    };
  }
  if (roll < 0.72) {
    const pinGeom = genPinShape(rng);
    return {
      id: `blitz_${round}`,
      title: 'Anchor Pivot',
      subtitle: 'Pivot · 50% / 50%',
      kind: 'pin',
      targets: [50, 50],
      cutsRequired: 1,
      outer: pinGeom.outer,
      holes: [],
      pin: pinGeom.pin,
      colorSlot,
    };
  }
  if (roll < 0.88) {
    const raw = genInnerBoxShape(rng);
    const geom = normalizeAndCenter(raw.outer, [], [raw.inner], 0.78);
    return {
      id: `blitz_${round}`,
      title: 'Heavy Core 2×',
      subtitle: '2× Core · 50% / 50%',
      kind: 'heavy',
      targets: [50, 50],
      cutsRequired: 1,
      outer: geom.outer,
      holes: [],
      heavyCores: geom.heavyCores,
      colorSlot,
    };
  }
  const raw = genInnerBoxShape(rng);
  const geom = normalizeAndCenter(raw.outer, [raw.inner], [], 0.78);
  return {
    id: `blitz_${round}`,
    title: 'Hollow Core',
    subtitle: 'Void · 50% / 50%',
    kind: 'cutout',
    targets: [50, 50],
    cutsRequired: 1,
    outer: geom.outer,
    holes: geom.holes,
    colorSlot,
  };
}
