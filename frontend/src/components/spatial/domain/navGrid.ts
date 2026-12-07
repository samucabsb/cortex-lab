import type { Vec2 } from "./contracts";
import { NAV_GRID_STEP, isPointWalkable } from "./worldLayout";

export type WalkablePredicate = (x: number, z: number) => boolean;

export function isLineClear(
  a: Vec2,
  b: Vec2,
  free: WalkablePredicate = isPointWalkable,
  step = 0.35
): boolean {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const segments = Math.max(1, Math.ceil(len / step));
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    if (!free(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) {
      return false;
    }
  }
  return true;
}

export function findNearestWalkable(
  target: Vec2,
  free: WalkablePredicate = isPointWalkable,
  maxRadius = 4.0,
  step = 0.35
): Vec2 | null {
  if (free(target.x, target.z)) return { x: target.x, z: target.z };

  for (let r = step; r <= maxRadius; r += step) {
    const samples = Math.max(8, Math.round((2 * Math.PI * r) / step));
    for (let i = 0; i < samples; i++) {
      const angle = (i / samples) * Math.PI * 2;
      const px = target.x + Math.cos(angle) * r;
      const pz = target.z + Math.sin(angle) * r;
      if (free(px, pz)) {
        return { x: px, z: pz };
      }
    }
  }
  return null;
}

function simplifyCorners(path: Vec2[]): Vec2[] {
  if (path.length < 3) return path.slice();
  const out: Vec2[] = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const a = out[out.length - 1];
    const b = path[i];
    const c = path[i + 1];
    const cross = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x);
    if (Math.abs(cross) > 1e-5) {
      out.push(b);
    }
  }
  out.push(path[path.length - 1]);
  return out;
}

export function smoothPath(
  path: Vec2[],
  free: WalkablePredicate = isPointWalkable
): Vec2[] {
  const pts = simplifyCorners(path);
  if (pts.length < 3) return pts;

  const out: Vec2[] = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !isLineClear(pts[i], pts[j], free)) {
      j--;
    }
    out.push(pts[j]);
    i = j;
  }
  return out;
}

interface OpenNode {
  x: number;
  z: number;
  f: number;
}

export function computeNavPath(
  start: Vec2,
  rawGoal: Vec2,
  free: WalkablePredicate = isPointWalkable,
  options: { step?: number; maxNodes?: number } = {}
): Vec2[] | null {
  const step = options.step ?? NAV_GRID_STEP;
  const maxNodes = options.maxNodes ?? 4500;

  const goal = findNearestWalkable(rawGoal, free);
  if (!goal) return null;

  if (isLineClear(start, goal, free)) {
    return [goal];
  }

  const sx = Math.round(start.x / step);
  const sz = Math.round(start.z / step);
  const gx = Math.round(goal.x / step);
  const gz = Math.round(goal.z / step);

  if (sx === gx && sz === gz) {
    return [goal];
  }

  const key = (ix: number, iz: number) => `${ix},${iz}`;
  const walkableCache = new Map<string, boolean>();
  const isCellOk = (ix: number, iz: number): boolean => {
    const k = key(ix, iz);
    if (!walkableCache.has(k)) {
      const ok = (ix === sx && iz === sz) || free(ix * step, iz * step);
      walkableCache.set(k, ok);
    }
    return walkableCache.get(k)!;
  };

  if (!isCellOk(gx, gz)) {
    // Fallback: goal snapped to nearest grid cell if exact rounded center hits obstacle margin
    const neighbors = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ];
    let foundAdj = false;
    for (const [dx, dz] of neighbors) {
      if (isCellOk(gx + dx, gz + dz)) {
        foundAdj = true;
        break;
      }
    }
    if (!foundAdj) return null;
  }

  const heuristic = (ix: number, iz: number) => {
    const dx = Math.abs(ix - gx);
    const dz = Math.abs(iz - gz);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };

  const gScore = new Map<string, number>([[key(sx, sz), 0]]);
  const parent = new Map<string, string>();
  const open: OpenNode[] = [{ x: sx, z: sz, f: heuristic(sx, sz) }];
  const closed = new Set<string>();

  const push = (node: OpenNode) => {
    open.push(node);
    for (let i = open.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (open[p].f <= open[i].f) break;
      [open[p], open[i]] = [open[i], open[p]];
      i = p;
    }
  };

  const pop = (): OpenNode => {
    const top = open[0];
    const last = open.pop()!;
    if (open.length > 0) {
      open[0] = last;
      for (let i = 0; ; ) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < open.length && open[l].f < open[m].f) m = l;
        if (r < open.length && open[r].f < open[m].f) m = r;
        if (m === i) break;
        [open[m], open[i]] = [open[i], open[m]];
        i = m;
      }
    }
    return top;
  };

  while (open.length > 0 && closed.size < maxNodes) {
    const cur = pop();
    const ck = key(cur.x, cur.z);
    if (closed.has(ck)) continue;
    closed.add(ck);

    const distToGoalCell = Math.max(Math.abs(cur.x - gx), Math.abs(cur.z - gz));
    if (cur.x === gx && cur.z === gz || (distToGoalCell <= 1 && !isCellOk(gx, gz))) {
      const waypoints: Vec2[] = [];
      for (let k = ck; parent.has(k); k = parent.get(k)!) {
        const [ix, iz] = k.split(",").map(Number);
        waypoints.push({ x: ix * step, z: iz * step });
      }
      waypoints.reverse();
      waypoints.push(goal);
      const smoothed = smoothPath([start, ...waypoints], free);
      // Drop start itself
      return smoothed.slice(1);
    }

    const gc = gScore.get(ck) ?? 0;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue;
        const nx = cur.x + dx;
        const nz = cur.z + dz;
        if (!isCellOk(nx, nz)) continue;
        if (dx !== 0 && dz !== 0 && (!isCellOk(cur.x + dx, cur.z) || !isCellOk(cur.x, cur.z + dz))) {
          continue;
        }
        const nk = key(nx, nz);
        if (closed.has(nk)) continue;
        const nextG = gc + (dx !== 0 && dz !== 0 ? Math.SQRT2 : 1);
        if (nextG >= (gScore.get(nk) ?? Infinity)) continue;
        gScore.set(nk, nextG);
        parent.set(nk, ck);
        push({ x: nx, z: nz, f: nextG + heuristic(nx, nz) });
      }
    }
  }

  return null;
}
