import type { CutLine, Piece, Polygon, Vec2 } from '../game/types.ts';

const EPS = 1e-6;

export function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function scale(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, y: v.y * s };
}

export function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

export function cross(a: Vec2, b: Vec2): number {
  return a.x * b.y - a.y * b.x;
}

export function len(v: Vec2): number {
  return Math.hypot(v.x, v.y);
}

export function normalize(v: Vec2): Vec2 {
  const l = Math.hypot(v.x, v.y);
  if (l < 1e-12) return { x: 1, y: 0 };
  return { x: v.x / l, y: v.y / l };
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function rotateVec(v: Vec2, angle: number): Vec2 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

export function signedArea(poly: Polygon): number {
  const n = poly.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return 0.5 * sum;
}

export function polygonArea(poly: Polygon): number {
  return Math.abs(signedArea(poly));
}

export function ensurePositiveOrientation(poly: Polygon): Polygon {
  if (signedArea(poly) < 0) {
    return [...poly].reverse();
  }
  return poly.map((p) => ({ x: p.x, y: p.y }));
}

/**
 * Effective mass of a shape: solid area (outer - holes) + extra 1x weight for each 2x heavyCore.
 */
export function shapeArea(
  outer: Polygon,
  holes: Polygon[] = [],
  heavyCores: Polygon[] = []
): number {
  let a = polygonArea(outer);
  for (const h of holes) a -= polygonArea(h);
  for (const c of heavyCores) a += polygonArea(c);
  return Math.max(0, a);
}

export function getBounds(poly: Polygon): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export function polygonCentroid(poly: Polygon): Vec2 {
  const n = poly.length;
  if (n === 0) return { x: 0, y: 0 };
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const p0 = poly[i];
    const p1 = poly[(i + 1) % n];
    const f = p0.x * p1.y - p1.x * p0.y;
    a += f;
    cx += (p0.x + p1.x) * f;
    cy += (p0.y + p1.y) * f;
  }
  if (Math.abs(a) < 1e-9) {
    const avgX = poly.reduce((s, p) => s + p.x, 0) / n;
    const avgY = poly.reduce((s, p) => s + p.y, 0) / n;
    return { x: avgX, y: avgY };
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

export function pointInPolygon(pt: Vec2, poly: Polygon): boolean {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-18) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInShape(pt: Vec2, outer: Polygon, holes: Polygon[] = []): boolean {
  if (!pointInPolygon(pt, outer)) return false;
  for (const h of holes) {
    if (pointInPolygon(pt, h)) return false;
  }
  return true;
}

function pointToSegmentDist(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function distToShapeBoundary(p: Vec2, outer: Polygon, holes: Polygon[]): number {
  let minD = Infinity;
  const checkPoly = (poly: Polygon) => {
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const d = pointToSegmentDist(p, poly[i], poly[(i + 1) % n]);
      if (d < minD) minD = d;
    }
  };
  checkPoly(outer);
  for (const h of holes) checkPoly(h);
  return minD;
}

/** Pole of Inaccessibility approximation for crisp label placement inside any piece. */
export function findVisualCenter(outer: Polygon, holes: Polygon[] = []): Vec2 {
  const centroid = polygonCentroid(outer);
  const bounds = getBounds(outer);
  const w = bounds.maxX - bounds.minX;
  const h = bounds.maxY - bounds.minY;
  if (w < 1e-6 || h < 1e-6) return centroid;

  let bestPt = centroid;
  let bestDist = pointInShape(centroid, outer, holes)
    ? distToShapeBoundary(centroid, outer, holes)
    : -1;

  const gridN = 12;
  for (let iy = 0; iy < gridN; iy++) {
    for (let ix = 0; ix < gridN; ix++) {
      const pt = {
        x: bounds.minX + ((ix + 0.5) / gridN) * w,
        y: bounds.minY + ((iy + 0.5) / gridN) * h,
      };
      if (!pointInShape(pt, outer, holes)) continue;
      const d = distToShapeBoundary(pt, outer, holes);
      if (d > bestDist) {
        bestDist = d;
        bestPt = pt;
      }
    }
  }

  let stepX = w / gridN;
  let stepY = h / gridN;
  for (let pass = 0; pass < 2; pass++) {
    const center = { ...bestPt };
    stepX *= 0.4;
    stepY *= 0.4;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const pt = { x: center.x + dx * stepX, y: center.y + dy * stepY };
        if (!pointInShape(pt, outer, holes)) continue;
        const d = distToShapeBoundary(pt, outer, holes);
        if (d > bestDist) {
          bestDist = d;
          bestPt = pt;
        }
      }
    }
  }

  return bestPt;
}

interface CutEvent {
  point: Vec2;
  t: number;
  kind: 'E' | 'X';
  chainIdx: number;
}

/** Exact half-plane clipping for ANY simple polygon (convex or arbitrarily concave). */
export function clipPolygonHalfPlane(
  rawPoly: Polygon,
  origin: Vec2,
  normal: Vec2
): Polygon[] {
  const poly = ensurePositiveOrientation(rawPoly);
  const n = poly.length;
  if (n < 3) return [];

  const norm = normalize(normal);
  const tangent: Vec2 = { x: norm.y, y: -norm.x };

  const dists: number[] = new Array(n);
  let posCount = 0;
  let negCount = 0;
  for (let i = 0; i < n; i++) {
    let d = dot(sub(poly[i], origin), norm);
    if (Math.abs(d) < EPS) d = EPS;
    dists[i] = d;
    if (d > 0) posCount++;
    else negCount++;
  }

  if (negCount === 0) return [poly];
  if (posCount === 0) return [];

  let startIdx = 0;
  for (let i = 0; i < n; i++) {
    if (dists[i] < 0) {
      startIdx = i;
      break;
    }
  }

  const chains: Vec2[][] = [];
  const events: CutEvent[] = [];
  let inPos = false;
  let currentChain: Vec2[] = [];

  for (let step = 0; step < n; step++) {
    const i = (startIdx + step) % n;
    const j = (i + 1) % n;
    const vi = poly[i];
    const vj = poly[j];
    const di = dists[i];
    const dj = dists[j];

    if (di < 0 && dj > 0) {
      const alpha = di / (di - dj);
      const inter: Vec2 = {
        x: vi.x + alpha * (vj.x - vi.x),
        y: vi.y + alpha * (vj.y - vi.y),
      };
      const chainIdx = chains.length;
      currentChain = [inter, vj];
      events.push({
        point: inter,
        t: dot(sub(inter, origin), tangent),
        kind: 'E',
        chainIdx,
      });
      inPos = true;
    } else if (di > 0 && dj > 0) {
      if (inPos) currentChain.push(vj);
    } else if (di > 0 && dj < 0) {
      const alpha = di / (di - dj);
      const inter: Vec2 = {
        x: vi.x + alpha * (vj.x - vi.x),
        y: vi.y + alpha * (vj.y - vi.y),
      };
      currentChain.push(inter);
      const chainIdx = chains.length;
      chains.push(currentChain);
      events.push({
        point: inter,
        t: dot(sub(inter, origin), tangent),
        kind: 'X',
        chainIdx,
      });
      currentChain = [];
      inPos = false;
    }
  }

  if (chains.length === 0 || events.length !== chains.length * 2) return [];

  events.sort((a, b) => a.t - b.t);

  const nextChain = new Map<number, number>();
  for (let i = 0; i < events.length; i += 2) {
    const exitEv = events[i];
    const entryEv = events[i + 1];
    if (exitEv && entryEv && exitEv.kind === 'X' && entryEv.kind === 'E') {
      nextChain.set(exitEv.chainIdx, entryEv.chainIdx);
    } else {
      const pair = [exitEv, entryEv];
      const xEv = pair.find((e) => e?.kind === 'X');
      const eEv = pair.find((e) => e?.kind === 'E');
      if (xEv && eEv) nextChain.set(xEv.chainIdx, eEv.chainIdx);
    }
  }

  const visited = new Set<number>();
  const results: Polygon[] = [];

  for (let c = 0; c < chains.length; c++) {
    if (visited.has(c)) continue;
    const loop: Vec2[] = [];
    let cur: number | undefined = c;
    let guard = 0;
    while (cur !== undefined && !visited.has(cur) && guard <= chains.length) {
      visited.add(cur);
      for (const pt of chains[cur]) {
        if (loop.length === 0 || dist(loop[loop.length - 1], pt) > 1e-5) {
          loop.push(pt);
        }
      }
      cur = nextChain.get(cur);
      guard++;
    }
    if (loop.length >= 2 && dist(loop[0], loop[loop.length - 1]) < 1e-5) {
      loop.pop();
    }
    if (loop.length >= 3 && polygonArea(loop) > 1e-5) {
      results.push(ensurePositiveOrientation(loop));
    }
  }

  return results;
}

export function segmentCrossesPolygon(line: CutLine, poly: Polygon): boolean {
  const d = sub(line.b, line.a);
  const segLen = len(d);
  if (segLen < 1e-4) return false;
  const dir = scale(d, 1 / segLen);
  const norm: Vec2 = { x: -dir.y, y: dir.x };

  const ts: number[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    const d1 = dot(sub(p1, line.a), norm);
    const d2 = dot(sub(p2, line.a), norm);
    if ((d1 <= 0 && d2 > 0) || (d2 <= 0 && d1 > 0)) {
      const alpha = d1 / (d1 - d2);
      const ix = p1.x + alpha * (p2.x - p1.x);
      const iy = p1.y + alpha * (p2.y - p1.y);
      ts.push(dot(sub({ x: ix, y: iy }, line.a), dir));
    }
  }

  if (ts.length < 2) return false;
  ts.sort((a, b) => a - b);
  const minInside = ts[0];
  const maxInside = ts[ts.length - 1];
  const overlapStart = Math.max(0, minInside);
  const overlapEnd = Math.min(segLen, maxInside);
  return overlapEnd - overlapStart > Math.min(0.08, (maxInside - minInside) * 0.25);
}

let pieceCounter = 0;

export function makePiece(
  outer: Polygon,
  holes: Polygon[] = [],
  tintIndex = 0,
  heavyCores: Polygon[] = []
): Piece {
  const cleanOuter = ensurePositiveOrientation(outer);
  const cleanHoles = holes.map((h) => ensurePositiveOrientation(h));
  const cleanCores = heavyCores.map((c) => ensurePositiveOrientation(c));
  const area = shapeArea(cleanOuter, cleanHoles, cleanCores);
  const labelPoint = findVisualCenter(cleanOuter, cleanHoles);
  pieceCounter++;
  return {
    id: `p_${pieceCounter}`,
    outer: cleanOuter,
    holes: cleanHoles,
    heavyCores: cleanCores,
    area,
    labelPoint,
    offset: { x: 0, y: 0 },
    targetOffset: { x: 0, y: 0 },
    rotation: 0,
    targetRotation: 0,
    tintIndex,
  };
}

export interface SplitPieceResult {
  didSplit: boolean;
  posPieces: Piece[];
  negPieces: Piece[];
  cutSegments: Array<{ a: Vec2; b: Vec2 }>;
}

/** Splits a Piece (outer + holes + 2x heavyCores) by an infinite line. */
export function splitPiece(piece: Piece, cut: CutLine): SplitPieceResult {
  const dir = normalize(sub(cut.b, cut.a));
  const normal: Vec2 = { x: -dir.y, y: dir.x };
  const negNormal: Vec2 = { x: dir.y, y: -dir.x };

  const posOuters = clipPolygonHalfPlane(piece.outer, cut.a, normal);
  const negOuters = clipPolygonHalfPlane(piece.outer, cut.a, negNormal);

  if (posOuters.length === 0 || negOuters.length === 0) {
    return { didSplit: false, posPieces: [], negPieces: [], cutSegments: [] };
  }

  const posHolesAll: Polygon[] = [];
  const negHolesAll: Polygon[] = [];
  for (const h of piece.holes) {
    posHolesAll.push(...clipPolygonHalfPlane(h, cut.a, normal));
    negHolesAll.push(...clipPolygonHalfPlane(h, cut.a, negNormal));
  }

  const posCoresAll: Polygon[] = [];
  const negCoresAll: Polygon[] = [];
  for (const c of piece.heavyCores) {
    posCoresAll.push(...clipPolygonHalfPlane(c, cut.a, normal));
    negCoresAll.push(...clipPolygonHalfPlane(c, cut.a, negNormal));
  }

  const assemblePieces = (
    outers: Polygon[],
    holes: Polygon[],
    cores: Polygon[],
    tintBase: number
  ): Piece[] => {
    const out: Piece[] = [];
    for (let i = 0; i < outers.length; i++) {
      const o = outers[i];
      const assignedHoles: Polygon[] = [];
      for (const h of holes) {
        if (pointInPolygon(findVisualCenter(h), o)) assignedHoles.push(h);
      }
      const assignedCores: Polygon[] = [];
      for (const c of cores) {
        if (pointInPolygon(findVisualCenter(c), o)) assignedCores.push(c);
      }
      const p = makePiece(o, assignedHoles, tintBase + i, assignedCores);
      if (p.area > 1e-5) out.push(p);
    }
    return out;
  };

  const posPieces = assemblePieces(posOuters, posHolesAll, posCoresAll, 0);
  const negPieces = assemblePieces(negOuters, negHolesAll, negCoresAll, 1);

  if (posPieces.length === 0 || negPieces.length === 0) {
    return { didSplit: false, posPieces: [], negPieces: [], cutSegments: [] };
  }

  const cutSegments = computeCutChordSegments(piece.outer, piece.holes, cut.a, dir, normal);
  return { didSplit: true, posPieces, negPieces, cutSegments };
}

function getLinePolygonIntervals(
  poly: Polygon,
  origin: Vec2,
  dir: Vec2,
  normal: Vec2
): Array<[number, number]> {
  const ts: number[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    let d1 = dot(sub(p1, origin), normal);
    let d2 = dot(sub(p2, origin), normal);
    if (Math.abs(d1) < EPS) d1 = EPS;
    if (Math.abs(d2) < EPS) d2 = EPS;
    if ((d1 < 0 && d2 > 0) || (d2 < 0 && d1 > 0)) {
      const alpha = d1 / (d1 - d2);
      const ix = p1.x + alpha * (p2.x - p1.x);
      const iy = p1.y + alpha * (p2.y - p1.y);
      ts.push(dot(sub({ x: ix, y: iy }, origin), dir));
    }
  }
  ts.sort((a, b) => a - b);
  const intervals: Array<[number, number]> = [];
  for (let i = 0; i + 1 < ts.length; i += 2) {
    if (ts[i + 1] - ts[i] > 1e-5) intervals.push([ts[i], ts[i + 1]]);
  }
  return intervals;
}

function subtractIntervals(
  base: Array<[number, number]>,
  cuts: Array<[number, number]>
): Array<[number, number]> {
  let current = base;
  for (const [cs, ce] of cuts) {
    const next: Array<[number, number]> = [];
    for (const [s, e] of current) {
      if (ce <= s || cs >= e) {
        next.push([s, e]);
      } else {
        if (cs > s + 1e-5) next.push([s, cs]);
        if (ce < e - 1e-5) next.push([ce, e]);
      }
    }
    current = next;
  }
  return current;
}

function computeCutChordSegments(
  outer: Polygon,
  holes: Polygon[],
  origin: Vec2,
  dir: Vec2,
  normal: Vec2
): Array<{ a: Vec2; b: Vec2 }> {
  let solid = getLinePolygonIntervals(outer, origin, dir, normal);
  for (const h of holes) {
    solid = subtractIntervals(solid, getLinePolygonIntervals(h, origin, dir, normal));
  }
  return solid.map(([s, e]) => ({
    a: add(origin, scale(dir, s)),
    b: add(origin, scale(dir, e)),
  }));
}

export function getLiveCutSegments(
  pieces: Piece[],
  line: CutLine,
  shapeAngle = 0
): Array<{ a: Vec2; b: Vec2 }> {
  const localLine: CutLine =
    Math.abs(shapeAngle) > 1e-6
      ? { a: rotateVec(line.a, -shapeAngle), b: rotateVec(line.b, -shapeAngle) }
      : line;

  const d = sub(localLine.b, localLine.a);
  if (len(d) < 1e-4) return [];
  const dir = normalize(d);
  const normal: Vec2 = { x: -dir.y, y: dir.x };
  const result: Array<{ a: Vec2; b: Vec2 }> = [];

  for (const piece of pieces) {
    const localOrigin = sub(localLine.a, piece.offset);
    const segs = computeCutChordSegments(piece.outer, piece.holes, localOrigin, dir, normal);
    for (const seg of segs) {
      const wa = add(seg.a, piece.offset);
      const wb = add(seg.b, piece.offset);
      result.push({
        a: Math.abs(shapeAngle) > 1e-6 ? rotateVec(wa, shapeAngle) : wa,
        b: Math.abs(shapeAngle) > 1e-6 ? rotateVec(wb, shapeAngle) : wb,
      });
    }
  }
  return result;
}

/**
 * Binary-searches parallel to the player's cut angle for exact target weight ratio
 * (accounts for holes AND 2x heavyCores!).
 */
export function findParallelIdealCut(
  outer: Polygon,
  holes: Polygon[],
  playerCut: CutLine,
  targets: number[],
  heavyCores: Polygon[] = []
): { a: Vec2; b: Vec2; targetPct: number } | null {
  if (targets.length !== 2) return null;
  const d = sub(playerCut.b, playerCut.a);
  if (len(d) < 1e-4) return null;

  const dir = normalize(d);
  const normal: Vec2 = { x: -dir.y, y: dir.x };
  const total = shapeArea(outer, holes, heavyCores);
  if (total < 1e-6) return null;

  let minS = Infinity;
  let maxS = -Infinity;
  for (const v of outer) {
    const s = dot(v, normal);
    if (s < minS) minS = s;
    if (s > maxS) maxS = s;
  }

  const massOnPosSide = (s: number): number => {
    const origin = scale(normal, s);
    let m = 0;
    for (const o of clipPolygonHalfPlane(outer, origin, normal)) m += polygonArea(o);
    for (const h of holes) {
      for (const ph of clipPolygonHalfPlane(h, origin, normal)) m -= polygonArea(ph);
    }
    for (const c of heavyCores) {
      for (const pc of clipPolygonHalfPlane(c, origin, normal)) m += polygonArea(pc);
    }
    return Math.max(0, m);
  };

  const playerS = dot(playerCut.a, normal);
  const playerPosPct = (massOnPosSide(playerS) / total) * 100;
  const tA = targets[0];
  const tB = targets[1];
  const chosenTarget =
    Math.abs(playerPosPct - tA) <= Math.abs(playerPosPct - tB) ? tA : tB;
  const targetMass = (chosenTarget / 100) * total;

  let lo = minS;
  let hi = maxS;
  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) * 0.5;
    if (massOnPosSide(mid) > targetMass) lo = mid;
    else hi = mid;
  }

  const bestOrigin = scale(normal, (lo + hi) * 0.5);
  let minT = Infinity;
  let maxT = -Infinity;
  for (const v of outer) {
    const t = dot(v, dir);
    if (t < minT) minT = t;
    if (t > maxT) maxT = t;
  }
  const pad = 0.14;
  return {
    a: add(bestOrigin, scale(dir, minT - pad)),
    b: add(bestOrigin, scale(dir, maxT + pad)),
    targetPct: chosenTarget,
  };
}

/**
 * Finds the exact ideal balancing cut angle passing through an Anchor Pin.
 */
export function findPivotedIdealCut(
  outer: Polygon,
  holes: Polygon[],
  pin: Vec2,
  targets: number[],
  heavyCores: Polygon[] = []
): { a: Vec2; b: Vec2; targetPct: number } | null {
  if (targets.length !== 2) return null;
  const total = shapeArea(outer, holes, heavyCores);
  if (total < 1e-6) return null;

  const targetFrac = targets[0] / 100;

  const posFracAtAngle = (theta: number): number => {
    const dir = { x: Math.cos(theta), y: Math.sin(theta) };
    const normal = { x: -dir.y, y: dir.x };
    let m = 0;
    for (const o of clipPolygonHalfPlane(outer, pin, normal)) m += polygonArea(o);
    for (const h of holes) {
      for (const ph of clipPolygonHalfPlane(h, pin, normal)) m -= polygonArea(ph);
    }
    for (const c of heavyCores) {
      for (const pc of clipPolygonHalfPlane(c, pin, normal)) m += polygonArea(pc);
    }
    return Math.max(0, m) / total;
  };

  // Sample 36 angles over [0, PI] to find a root bracket where f(theta) = posFrac - targetFrac crosses 0
  const steps = 36;
  let bracketLo: number | null = null;
  let bracketHi: number | null = null;
  let prevTheta = 0;
  let prevVal = posFracAtAngle(0) - targetFrac;

  for (let i = 1; i <= steps; i++) {
    const theta = (i / steps) * Math.PI;
    const val = posFracAtAngle(theta) - targetFrac;
    if (prevVal === 0 || (prevVal < 0 && val >= 0) || (prevVal > 0 && val <= 0)) {
      bracketLo = prevTheta;
      bracketHi = theta;
      break;
    }
    prevTheta = theta;
    prevVal = val;
  }

  if (bracketLo === null || bracketHi === null) return null;

  let lo = bracketLo;
  let hi = bracketHi;
  const loVal = posFracAtAngle(lo) - targetFrac;
  for (let iter = 0; iter < 22; iter++) {
    const mid = (lo + hi) * 0.5;
    const mv = posFracAtAngle(mid) - targetFrac;
    if ((loVal <= 0 && mv <= 0) || (loVal >= 0 && mv >= 0)) lo = mid;
    else hi = mid;
  }

  const bestTheta = (lo + hi) * 0.5;
  const dir = { x: Math.cos(bestTheta), y: Math.sin(bestTheta) };
  let minT = Infinity;
  let maxT = -Infinity;
  for (const v of outer) {
    const t = dot(sub(v, pin), dir);
    if (t < minT) minT = t;
    if (t > maxT) maxT = t;
  }
  const pad = 0.14;
  return {
    a: add(pin, scale(dir, minT - pad)),
    b: add(pin, scale(dir, maxT + pad)),
    targetPct: targets[0],
  };
}

/** Computes outline segments for a Piece, removing phantom strokes where a hole touches outer boundary. */
export function getVisibleBorderSegments(piece: Piece): Array<{ a: Vec2; b: Vec2 }> {
  const segments: Array<{ a: Vec2; b: Vec2 }> = [];
  const addPolySegments = (poly: Polygon) => {
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      segments.push({ a: poly[i], b: poly[(i + 1) % n] });
    }
  };

  if (piece.holes.length === 0) {
    addPolySegments(piece.outer);
    return segments;
  }

  const outerSegs: Array<{ a: Vec2; b: Vec2 }> = [];
  for (let i = 0; i < piece.outer.length; i++) {
    outerSegs.push({ a: piece.outer[i], b: piece.outer[(i + 1) % piece.outer.length] });
  }
  const holeSegs: Array<{ a: Vec2; b: Vec2 }> = [];
  for (const h of piece.holes) {
    for (let i = 0; i < h.length; i++) {
      holeSegs.push({ a: h[i], b: h[(i + 1) % h.length] });
    }
  }

  const subtractOverlaps = (
    source: Array<{ a: Vec2; b: Vec2 }>,
    blockers: Array<{ a: Vec2; b: Vec2 }>
  ): Array<{ a: Vec2; b: Vec2 }> => {
    const result: Array<{ a: Vec2; b: Vec2 }> = [];
    for (const seg of source) {
      const segVec = sub(seg.b, seg.a);
      const segLen = len(segVec);
      if (segLen < 1e-5) continue;
      const dir = scale(segVec, 1 / segLen);
      const norm: Vec2 = { x: -dir.y, y: dir.x };

      const overlaps: Array<[number, number]> = [];
      for (const blk of blockers) {
        const dA = Math.abs(dot(sub(blk.a, seg.a), norm));
        const dB = Math.abs(dot(sub(blk.b, seg.a), norm));
        if (dA < 1e-4 && dB < 1e-4) {
          const t1 = dot(sub(blk.a, seg.a), dir);
          const t2 = dot(sub(blk.b, seg.a), dir);
          const lo = Math.max(0, Math.min(t1, t2));
          const hi = Math.min(segLen, Math.max(t1, t2));
          if (hi - lo > 1e-4) overlaps.push([lo, hi]);
        }
      }

      for (const [s, e] of subtractIntervals([[0, segLen]], overlaps)) {
        result.push({
          a: add(seg.a, scale(dir, s)),
          b: add(seg.a, scale(dir, e)),
        });
      }
    }
    return result;
  };

  return [
    ...subtractOverlaps(outerSegs, holeSegs),
    ...subtractOverlaps(holeSegs, outerSegs),
  ];
}
