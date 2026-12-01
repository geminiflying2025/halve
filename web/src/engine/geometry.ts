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

/** Algebraic signed area (positive = CCW in Cartesian, CW on screen). */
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

export function shapeArea(outer: Polygon, holes: Polygon[] = []): number {
  let a = polygonArea(outer);
  for (const h of holes) {
    a -= polygonArea(h);
  }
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

/** Ray-casting point-in-polygon test. */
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

/**
 * Finds the best visual interior point (Pole of Inaccessibility approximation)
 * so percentage labels never overlap holes or fall outside concave pieces.
 */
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

  // Two local refinement passes around bestPt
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

/**
 * Exact half-plane clipping for ANY simple polygon (convex or arbitrarily concave).
 * Returns all disjoint simple positively-oriented polygons on the half-plane
 * { p : dot(p - origin, normal) >= 0 }.
 */
export function clipPolygonHalfPlane(
  rawPoly: Polygon,
  origin: Vec2,
  normal: Vec2
): Polygon[] {
  const poly = ensurePositiveOrientation(rawPoly);
  const n = poly.length;
  if (n < 3) return [];

  const norm = normalize(normal);
  // Tangent T such that cross(T, norm) = +1 (positive half-plane is to the left of +T)
  const tangent: Vec2 = { x: norm.y, y: -norm.x };

  // Compute signed distances with deterministic tiny perturbation to eliminate exact-0 degeneracies
  const dists: number[] = new Array(n);
  let posCount = 0;
  let negCount = 0;
  for (let i = 0; i < n; i++) {
    let d = dot(sub(poly[i], origin), norm);
    if (Math.abs(d) < EPS) {
      d = EPS;
    }
    dists[i] = d;
    if (d > 0) posCount++;
    else negCount++;
  }

  if (negCount === 0) return [poly];
  if (posCount === 0) return [];

  // Find a vertex strictly in the negative half-plane so chains never wrap around index 0
  let startIdx = 0;
  for (let i = 0; i < n; i++) {
    if (dists[i] < 0) {
      startIdx = i;
      break;
    }
  }

  // Extract maximal open chains inside the positive half-plane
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
      // Entering positive half-plane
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
      if (inPos) {
        currentChain.push(vj);
      }
    } else if (di > 0 && dj < 0) {
      // Exiting positive half-plane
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

  if (chains.length === 0 || events.length !== chains.length * 2) {
    return [];
  }

  // Sort all cut intersections along +T ascending.
  // For any simple polygon, events strictly alternate X, E, X, E, ...
  events.sort((a, b) => a.t - b.t);

  // Map each chain's exit X to the next chain's entry E along +T
  const nextChain = new Map<number, number>();
  for (let i = 0; i < events.length; i += 2) {
    const exitEv = events[i];
    const entryEv = events[i + 1];
    if (exitEv && entryEv && exitEv.kind === 'X' && entryEv.kind === 'E') {
      nextChain.set(exitEv.chainIdx, entryEv.chainIdx);
    } else {
      // Fallback: find matching pair robustly if numeric precision flipped near-identical t
      const pair = [exitEv, entryEv];
      const xEv = pair.find((e) => e?.kind === 'X');
      const eEv = pair.find((e) => e?.kind === 'E');
      if (xEv && eEv) {
        nextChain.set(xEv.chainIdx, eEv.chainIdx);
      }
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
      const chain = chains[cur];
      for (const pt of chain) {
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

/** Checks whether the finite segment (a, b) actually crosses the polygon's interior. */
export function segmentCrossesPolygon(line: CutLine, poly: Polygon): boolean {
  const d = sub(line.b, line.a);
  const segLen = len(d);
  if (segLen < 1e-4) return false;
  const dir = scale(d, 1 / segLen);
  const norm: Vec2 = { x: -dir.y, y: dir.x };

  // Find all intersections of infinite line with polygon edges and check if at least
  // one interior chord overlaps the user's drawn segment [0, segLen] (with generous slack)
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
      const t = dot(sub({ x: ix, y: iy }, line.a), dir);
      ts.push(t);
    }
  }

  if (ts.length < 2) return false;
  ts.sort((a, b) => a - b);
  // Check if any inside interval [ts[2k], ts[2k+1]] overlaps [0, segLen]
  const minInside = ts[0];
  const maxInside = ts[ts.length - 1];
  // Require the user's stroke to span at least 35% of the chord or overlap meaningfully
  const overlapStart = Math.max(0, minInside);
  const overlapEnd = Math.min(segLen, maxInside);
  return overlapEnd - overlapStart > Math.min(0.08, (maxInside - minInside) * 0.25);
}

let pieceCounter = 0;

export function makePiece(
  outer: Polygon,
  holes: Polygon[] = [],
  tintIndex = 0
): Piece {
  const cleanOuter = ensurePositiveOrientation(outer);
  const cleanHoles = holes.map((h) => ensurePositiveOrientation(h));
  const area = shapeArea(cleanOuter, cleanHoles);
  const labelPoint = findVisualCenter(cleanOuter, cleanHoles);
  pieceCounter++;
  return {
    id: `p_${pieceCounter}`,
    outer: cleanOuter,
    holes: cleanHoles,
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

/**
 * Splits a Piece (outer + holes) by an infinite line passing through cut.a -> cut.b.
 * Returns separated positive-side and negative-side pieces plus the visible cut segments.
 */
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

  const assignHoles = (outers: Polygon[], holes: Polygon[], tintBase: number): Piece[] => {
    const out: Piece[] = [];
    for (let i = 0; i < outers.length; i++) {
      const o = outers[i];
      const assigned: Polygon[] = [];
      for (const h of holes) {
        const sample = findVisualCenter(h);
        if (pointInPolygon(sample, o)) {
          assigned.push(h);
        }
      }
      const p = makePiece(o, assigned, tintBase + i);
      if (p.area > 1e-5) {
        out.push(p);
      }
    }
    return out;
  };

  const posPieces = assignHoles(posOuters, posHolesAll, 0);
  const negPieces = assignHoles(negOuters, negHolesAll, 1);

  if (posPieces.length === 0 || negPieces.length === 0) {
    return { didSplit: false, posPieces: [], negPieces: [], cutSegments: [] };
  }

  // Compute exact visible cut segments across solid material (outer minus holes)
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
    if (ts[i + 1] - ts[i] > 1e-5) {
      intervals.push([ts[i], ts[i + 1]]);
    }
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
    const holeInts = getLinePolygonIntervals(h, origin, dir, normal);
    solid = subtractIntervals(solid, holeInts);
  }
  return solid.map(([s, e]) => ({
    a: add(origin, scale(dir, s)),
    b: add(origin, scale(dir, e)),
  }));
}

/**
 * Returns the exact solid chord segments where a drag line pierces the given pieces.
 * Used for real-time edge-piercing markers & internal tension wire rendering while dragging.
 */
export function getLiveCutSegments(
  pieces: Piece[],
  line: CutLine
): Array<{ a: Vec2; b: Vec2 }> {
  const d = sub(line.b, line.a);
  if (len(d) < 1e-4) return [];
  const dir = normalize(d);
  const normal: Vec2 = { x: -dir.y, y: dir.x };
  const result: Array<{ a: Vec2; b: Vec2 }> = [];

  for (const piece of pieces) {
    const localOrigin = sub(line.a, piece.offset);
    const segs = computeCutChordSegments(piece.outer, piece.holes, localOrigin, dir, normal);
    for (const seg of segs) {
      result.push({
        a: add(seg.a, piece.offset),
        b: add(seg.b, piece.offset),
      });
    }
  }
  return result;
}

/**
 * Binary-searches along the normal of the player's cut angle to find the exact
 * parallel line that achieves the target area ratio (e.g. 50% or 33.3%/66.7%).
 */
export function findParallelIdealCut(
  outer: Polygon,
  holes: Polygon[],
  playerCut: CutLine,
  targets: number[]
): { a: Vec2; b: Vec2; targetPct: number } | null {
  if (targets.length !== 2) return null;
  const d = sub(playerCut.b, playerCut.a);
  if (len(d) < 1e-4) return null;

  const dir = normalize(d);
  const normal: Vec2 = { x: -dir.y, y: dir.x };
  const total = shapeArea(outer, holes);
  if (total < 1e-6) return null;

  // Project all outer vertices onto normal to bound binary search range [minS, maxS]
  let minS = Infinity;
  let maxS = -Infinity;
  for (const v of outer) {
    const s = dot(v, normal);
    if (s < minS) minS = s;
    if (s > maxS) maxS = s;
  }

  const areaOnPosSide = (s: number): number => {
    const origin = scale(normal, s);
    const posOuters = clipPolygonHalfPlane(outer, origin, normal);
    let area = 0;
    for (const o of posOuters) area += polygonArea(o);
    for (const h of holes) {
      const posHoles = clipPolygonHalfPlane(h, origin, normal);
      for (const ph of posHoles) area -= polygonArea(ph);
    }
    return Math.max(0, area);
  };

  // Pick whichever target fraction (t0 or t1) matches the player's positive-side cut closer
  const playerS = dot(playerCut.a, normal);
  const playerPosPct = (areaOnPosSide(playerS) / total) * 100;
  const tA = targets[0];
  const tB = targets[1];
  const chosenTarget =
    Math.abs(playerPosPct - tA) <= Math.abs(playerPosPct - tB) ? tA : tB;
  const targetArea = (chosenTarget / 100) * total;

  // areaOnPosSide(s) is monotonically decreasing with s
  let lo = minS;
  let hi = maxS;
  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) * 0.5;
    if (areaOnPosSide(mid) > targetArea) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const bestS = (lo + hi) * 0.5;
  const bestOrigin = scale(normal, bestS);
  // Span slightly past the outer polygon along dir for clean drafting presentation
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
 * Computes outline segments for a Piece, removing phantom edge segments where a hole
 * touches the outer polygon boundary (which happens when a cut slices right through a hole).
 */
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

  // Gather all hole segments to subtract overlapping collinear boundary portions from outer (and vice versa)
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
          if (hi - lo > 1e-4) {
            overlaps.push([lo, hi]);
          }
        }
      }

      const remaining = subtractIntervals([[0, segLen]], overlaps);
      for (const [s, e] of remaining) {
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
