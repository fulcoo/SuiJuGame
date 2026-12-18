import type { HoleNode } from '../types';

export const HEX_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1]
];

const CENTER = 320;
export const HOLE_UNIT = 38.5;
const ROW_HEIGHT = (HOLE_UNIT * Math.sqrt(3)) / 2;

function resolveCorner(q: number, r: number, s: number): number | null {
  if (r > 4) return 0; // South
  if (q < -4) return 1; // Bottom-left
  if (s > 4) return 2; // Top-left
  if (r < -4) return 3; // North
  if (q > 4) return 4; // Top-right
  if (s < -4) return 5; // Bottom-right
  return null;
}

const holesList: HoleNode[] = [];
const holeByQr = new Map<string, number>();

for (let r = -8; r <= 8; r++) {
  for (let q = -8; q <= 8; q++) {
    const s = -q - r;
    const valid = (q >= -4 && r >= -4 && s >= -4) || (q <= 4 && r <= 4 && s <= 4);
    if (!valid) continue;

    const id = holesList.length;
    const x = Number((CENTER + (q + r / 2) * HOLE_UNIT).toFixed(2));
    const y = Number((CENTER + r * ROW_HEIGHT).toFixed(2));
    const corner = resolveCorner(q, r, s);
    holesList.push({ id, q, r, s, x, y, corner });
    holeByQr.set(`${q},${r}`, id);
  }
}

export const HOLES: readonly HoleNode[] = holesList;
export const TOTAL_HOLES = HOLES.length; // 121

export function holeAt(q: number, r: number): number | undefined {
  return holeByQr.get(`${q},${r}`);
}

export const CORNER_HOLES: readonly number[][] = Array.from({ length: 6 }, (_, c) =>
  HOLES.filter((h) => h.corner === c).map((h) => h.id)
);

const TIP_QR: ReadonlyArray<readonly [number, number]> = [
  [-4, 8],  // 0 South
  [-8, 4],  // 1 Bottom-left
  [-4, -4], // 2 Top-left
  [4, -8],  // 3 North
  [8, -4],  // 4 Top-right
  [4, 4]    // 5 Bottom-right
];

export const CORNER_TIP: readonly number[] = TIP_QR.map(([q, r]) => holeAt(q, r)!);

export const NEIGHBORS: readonly number[][] = HOLES.map((hole) => {
  const adj: number[] = [];
  for (const [dq, dr] of HEX_DIRS) {
    const nid = holeAt(hole.q + dq, hole.r + dr);
    if (nid !== undefined) adj.push(nid);
  }
  return adj;
});

export function getGoalCorner(homeCorner: number): number {
  return (homeCorner + 3) % 6;
}

export function cubeDistance(aId: number, bId: number): number {
  const a = HOLES[aId];
  const b = HOLES[bId];
  return (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.s - b.s)) / 2;
}

export function countInGoal(board: readonly number[], seat: number, homeCorner: number): number {
  const goalCorner = getGoalCorner(homeCorner);
  let count = 0;
  for (const hid of CORNER_HOLES[goalCorner]) {
    if (board[hid] === seat) count++;
  }
  return count;
}

/**
 * Computes all legal destination holes for a marble at `from`, mapped to its hop path `[from, ..., to]`.
 * Supports both classic adjacent-step + hop-over-neighbor chains and optional symmetric super-jump chains.
 */
export function getLegalTargets(board: readonly number[], from: number, superJump: boolean): Map<number, number[]> {
  const targets = new Map<number, number[]>();
  if (from < 0 || from >= TOTAL_HOLES || board[from] < 0) return targets;
  // Treat the moving marble's origin as vacated during multi-hop searches
  const isOccupied = (id: number) => id !== from && board[id] !== -1;

  // 1. Single-step move to adjacent empty holes
  for (const nid of NEIGHBORS[from]) {
    if (board[nid] === -1) {
      targets.set(nid, [from, nid]);
    }
  }

  // 2. Multi-hop BFS
  const visitedJumps = new Set<number>([from]);
  const queue: number[][] = [[from]];

  while (queue.length > 0) {
    const path = queue.shift()!;
    const currId = path[path.length - 1];
    const curr = HOLES[currId];

    for (const [dq, dr] of HEX_DIRS) {
      if (!superJump) {
        const midId = holeAt(curr.q + dq, curr.r + dr);
        if (midId === undefined || !isOccupied(midId)) continue;
        const landId = holeAt(curr.q + dq * 2, curr.r + dr * 2);
        if (landId === undefined || isOccupied(landId) || visitedJumps.has(landId)) continue;

        visitedJumps.add(landId);
        const nextPath = [...path, landId];
        targets.set(landId, nextPath);
        queue.push(nextPath);
      } else {
        // Scan along direction to find first occupied pivot at step d
        let d = 1;
        let pivotStep = -1;
        while (true) {
          const checkId = holeAt(curr.q + dq * d, curr.r + dr * d);
          if (checkId === undefined) break;
          if (isOccupied(checkId)) {
            pivotStep = d;
            break;
          }
          d++;
        }
        if (pivotStep <= 0) continue;

        const landStep = pivotStep * 2;
        const landId = holeAt(curr.q + dq * landStep, curr.r + dr * landStep);
        if (landId === undefined || isOccupied(landId) || visitedJumps.has(landId)) continue;

        // Every hole strictly between pivotStep and landStep must be empty
        let clear = true;
        for (let k = pivotStep + 1; k < landStep; k++) {
          const midCheck = holeAt(curr.q + dq * k, curr.r + dr * k);
          if (midCheck === undefined || isOccupied(midCheck)) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;

        visitedJumps.add(landId);
        const nextPath = [...path, landId];
        targets.set(landId, nextPath);
        queue.push(nextPath);
      }
    }
  }

  return targets;
}
