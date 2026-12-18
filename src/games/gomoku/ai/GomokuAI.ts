import { normalizeGomokuConfig } from '../rules/config';
import type { GomokuAction, GomokuConfig, GomokuState, Point, Stone } from '../types';
import { DIRECTIONS, findWinningLine, idxOf, inBounds, seatToStone } from '../engine/board';
import { checkBlackForbidden } from '../engine/forbidden';
import { isGomokuGameOver } from '../engine/stateMachine';

interface ScoredCandidate {
  row: number;
  col: number;
  myScore: number;
  oppScore: number;
  combined: number;
}

const SCORE_FIVE = 100_000;
const SCORE_LIVE_FOUR = 22_000;
const SCORE_COMBO_FOUR = 18_000;
const SCORE_DOUBLE_THREE = 9_000;
const SCORE_RUSH_FOUR = 4_200;
const SCORE_LIVE_THREE = 3_600;
const SCORE_SLEEP_THREE = 550;
const SCORE_LIVE_TWO = 420;
const SCORE_SLEEP_TWO = 70;

function countDir(
  board: readonly Stone[],
  size: number,
  row: number,
  col: number,
  dr: number,
  dc: number,
  stone: 1 | 2
): {
  len: number;
  open: boolean;
  jumpLen: number;
  jumpOpen: boolean;
} {
  let len = 0;
  let r = row + dr;
  let c = col + dc;
  while (inBounds(r, c, size) && board[idxOf(r, c, size)] === stone) {
    len++;
    r += dr;
    c += dc;
  }
  const open = inBounds(r, c, size) && board[idxOf(r, c, size)] === 0;
  let jumpLen = 0;
  let jumpOpen = false;
  if (open) {
    r += dr;
    c += dc;
    while (inBounds(r, c, size) && board[idxOf(r, c, size)] === stone) {
      jumpLen++;
      r += dr;
      c += dc;
    }
    jumpOpen = inBounds(r, c, size) && board[idxOf(r, c, size)] === 0;
  }
  return { len, open, jumpLen, jumpOpen };
}

export function evaluatePointForStone(
  board: Stone[],
  size: number,
  row: number,
  col: number,
  stone: 1 | 2,
  exactFiveOnly: boolean
): number {
  const idx = idxOf(row, col, size);
  if (board[idx] !== 0) return -1;

  board[idx] = stone;
  let total = 0;
  let rushFours = 0;
  let liveThrees = 0;
  let hasFive = false;

  for (const [dr, dc] of DIRECTIONS) {
    const fwd = countDir(board, size, row, col, dr, dc, stone);
    const bwd = countDir(board, size, row, col, -dr, -dc, stone);
    const len = 1 + fwd.len + bwd.len;

    if (exactFiveOnly ? len === 5 : len >= 5) {
      hasFive = true;
      break;
    }
    if (exactFiveOnly && len >= 6) {
      total -= 50_000;
      continue;
    }

    const openEnds = (fwd.open ? 1 : 0) + (bwd.open ? 1 : 0);

    if (len === 4) {
      if (openEnds === 2) {
        total += SCORE_LIVE_FOUR;
        rushFours += 2;
      } else if (openEnds === 1) {
        total += SCORE_RUSH_FOUR;
        rushFours += 1;
      }
    } else {
      let dirScored = false;
      // Check jump-four patterns like XX_XX or XXX_X
      if (fwd.open && len + fwd.jumpLen === 4) {
        total += SCORE_RUSH_FOUR - 200;
        rushFours += 1;
        dirScored = true;
      }
      if (bwd.open && len + bwd.jumpLen === 4) {
        total += SCORE_RUSH_FOUR - 200;
        rushFours += 1;
        dirScored = true;
      }

      if (!dirScored) {
        if (len === 3) {
          if (openEnds === 2) {
            total += SCORE_LIVE_THREE;
            liveThrees += 1;
          } else if (openEnds === 1) {
            total += SCORE_SLEEP_THREE;
          }
        } else if (fwd.open && len + fwd.jumpLen === 3 && bwd.open && fwd.jumpOpen) {
          total += SCORE_LIVE_THREE - 400;
          liveThrees += 1;
        } else if (bwd.open && len + bwd.jumpLen === 3 && fwd.open && bwd.jumpOpen) {
          total += SCORE_LIVE_THREE - 400;
          liveThrees += 1;
        } else if (len === 2) {
          if (openEnds === 2) {
            total += SCORE_LIVE_TWO;
          } else if (openEnds === 1) {
            total += SCORE_SLEEP_TWO;
          }
        } else if (
          (fwd.open && len + fwd.jumpLen === 2 && bwd.open && fwd.jumpOpen) ||
          (bwd.open && len + bwd.jumpLen === 2 && fwd.open && bwd.jumpOpen)
        ) {
          total += SCORE_LIVE_TWO - 100;
        } else if (len === 1 && openEnds === 2) {
          total += 18;
        }
      }
    }
  }

  board[idx] = 0;

  if (hasFive) return SCORE_FIVE;
  if (rushFours >= 2 || (rushFours >= 1 && liveThrees >= 1)) {
    total += SCORE_COMBO_FOUR;
  } else if (liveThrees >= 2) {
    total += SCORE_DOUBLE_THREE;
  }

  const center = (size - 1) / 2;
  const distCenter = Math.abs(row - center) + Math.abs(col - center);
  return total + Math.max(0, size - distCenter) * 2;
}

function getCandidatePoints(
  board: Stone[],
  size: number,
  isBlack: boolean,
  forbiddenMoves: boolean
): Point[] {
  const nearSet = new Set<number>();
  let stoneCount = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[idxOf(r, c, size)] === 0) continue;
      stoneCount++;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (inBounds(nr, nc, size) && board[idxOf(nr, nc, size)] === 0) {
            nearSet.add(idxOf(nr, nc, size));
          }
        }
      }
    }
  }

  if (stoneCount === 0) {
    const mid = Math.floor(size / 2);
    return [{ row: mid, col: mid }];
  }

  const points: Point[] = [];
  for (const idx of nearSet) {
    const row = Math.floor(idx / size);
    const col = idx % size;
    if (isBlack && forbiddenMoves && checkBlackForbidden(board, size, row, col) !== null) {
      continue;
    }
    points.push({ row, col });
  }

  if (points.length > 0) return points;

  // Fallback: scan whole board for any legal empty cell
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[idxOf(r, c, size)] !== 0) continue;
      if (isBlack && forbiddenMoves && checkBlackForbidden(board, size, r, c) !== null) {
        continue;
      }
      points.push({ row: r, col: c });
    }
  }
  return points;
}

function rankCandidates(
  board: Stone[],
  size: number,
  myStone: 1 | 2,
  forbiddenMoves: boolean
): ScoredCandidate[] {
  const oppStone: 1 | 2 = myStone === 1 ? 2 : 1;
  const myIsBlack = myStone === 1;
  const oppIsBlack = oppStone === 1;
  const points = getCandidatePoints(board, size, myIsBlack, forbiddenMoves);

  const list: ScoredCandidate[] = points.map((p) => {
    const myScore = evaluatePointForStone(board, size, p.row, p.col, myStone, myIsBlack && forbiddenMoves);
    const oppForbidden = oppIsBlack && forbiddenMoves && checkBlackForbidden(board, size, p.row, p.col) !== null;
    const oppScore = oppForbidden
      ? 0
      : evaluatePointForStone(board, size, p.row, p.col, oppStone, oppIsBlack && forbiddenMoves);

    return {
      row: p.row,
      col: p.col,
      myScore,
      oppScore,
      combined: myScore * 1.05 + oppScore
    };
  });

  list.sort((a, b) => b.combined - a.combined);
  return list;
}

function evaluateBoardStatic(
  board: Stone[],
  size: number,
  aiStone: 1 | 2,
  forbiddenMoves: boolean
): number {
  const oppStone: 1 | 2 = aiStone === 1 ? 2 : 1;
  const candidates = getCandidatePoints(board, size, false, false);
  let myBest = 0;
  let oppBest = 0;
  let mySum = 0;
  let oppSum = 0;

  for (let i = 0; i < candidates.length; i++) {
    const { row, col } = candidates[i];
    const aiForbidden = aiStone === 1 && forbiddenMoves && checkBlackForbidden(board, size, row, col) !== null;
    const oppForbidden = oppStone === 1 && forbiddenMoves && checkBlackForbidden(board, size, row, col) !== null;
    const m = aiForbidden ? 0 : evaluatePointForStone(board, size, row, col, aiStone, aiStone === 1 && forbiddenMoves);
    const o = oppForbidden ? 0 : evaluatePointForStone(board, size, row, col, oppStone, oppStone === 1 && forbiddenMoves);
    if (m > myBest) myBest = m;
    if (o > oppBest) oppBest = o;
    mySum += m * 0.15;
    oppSum += o * 0.15;
  }

  return myBest + mySum - (oppBest * 1.08 + oppSum);
}

function alphabeta(
  board: Stone[],
  size: number,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  aiStone: 1 | 2,
  forbiddenMoves: boolean,
  branchLimit: number
): number {
  const currentStone: 1 | 2 = maximizing ? aiStone : aiStone === 1 ? 2 : 1;
  const ranked = rankCandidates(board, size, currentStone, forbiddenMoves);
  if (ranked.length === 0) return 0;

  // Immediate win check at this node
  if (ranked.some((c) => c.myScore >= SCORE_FIVE)) {
    return maximizing ? SCORE_FIVE + depth * 100 : -(SCORE_FIVE + depth * 100);
  }
  if (depth <= 0) {
    return evaluateBoardStatic(board, size, aiStone, forbiddenMoves);
  }

  const limit = Math.min(branchLimit, ranked.length);
  if (maximizing) {
    let best = -Infinity;
    for (let i = 0; i < limit; i++) {
      const cand = ranked[i];
      const idx = idxOf(cand.row, cand.col, size);
      board[idx] = currentStone;
      let val: number;
      if (
        findWinningLine(board, size, cand.row, cand.col, currentStone, currentStone === 1 && forbiddenMoves).length > 0
      ) {
        val = SCORE_FIVE + depth * 100;
      } else {
        val = alphabeta(board, size, depth - 1, alpha, beta, false, aiStone, forbiddenMoves, Math.max(6, branchLimit - 2));
      }
      board[idx] = 0;
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < limit; i++) {
      const cand = ranked[i];
      const idx = idxOf(cand.row, cand.col, size);
      board[idx] = currentStone;
      let val: number;
      if (
        findWinningLine(board, size, cand.row, cand.col, currentStone, currentStone === 1 && forbiddenMoves).length > 0
      ) {
        val = -(SCORE_FIVE + depth * 100);
      } else {
        val = alphabeta(board, size, depth - 1, alpha, beta, true, aiStone, forbiddenMoves, Math.max(6, branchLimit - 2));
      }
      board[idx] = 0;
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (alpha >= beta) break;
    }
    return best;
  }
}

export function computeGomokuAiAction(
  state: GomokuState,
  seatIndex: number,
  rawConfig: GomokuConfig
): GomokuAction | null {
  if (seatIndex !== state.turn || isGomokuGameOver(state)) {
    return null;
  }

  const config = normalizeGomokuConfig(rawConfig);
  const size = state.boardSize;

  if (state.moves.length === 0) {
    const mid = Math.floor(size / 2);
    return { type: 'PLACE', row: mid, col: mid };
  }

  const work = state.board.slice();
  const myStone = seatToStone(seatIndex);
  const ranked = rankCandidates(work, size, myStone, config.forbiddenMoves);

  if (ranked.length === 0) {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (work[idxOf(r, c, size)] !== 0) continue;
        if (myStone === 1 && config.forbiddenMoves && checkBlackForbidden(work, size, r, c) !== null) {
          continue;
        }
        return { type: 'PLACE', row: r, col: c };
      }
    }
    return { type: 'RESIGN' };
  }

  // 1. Immediate win
  const bestAttack = ranked.reduce((a, b) => (b.myScore > a.myScore ? b : a));
  if (bestAttack.myScore >= SCORE_FIVE) {
    return { type: 'PLACE', row: bestAttack.row, col: bestAttack.col };
  }

  // 2. Easy level: basic offense/defense with slight randomness
  if (config.aiLevel === 'easy') {
    const bestDefense = ranked.reduce((a, b) => (b.oppScore > a.oppScore ? b : a));
    if (bestDefense.oppScore >= SCORE_FIVE && Math.random() < 0.85) {
      return { type: 'PLACE', row: bestDefense.row, col: bestDefense.col };
    }
    const pool = ranked.slice(0, Math.min(4, ranked.length));
    const idx = Math.floor(Math.random() * Math.min(pool.length, 3));
    return { type: 'PLACE', row: pool[idx].row, col: pool[idx].col };
  }

  // 3. Urgent tactical defense & forcing threats (medium & hard)
  const bestDefense = ranked.reduce((a, b) => (b.oppScore > a.oppScore ? b : a));
  if (bestDefense.oppScore >= SCORE_FIVE) {
    return { type: 'PLACE', row: bestDefense.row, col: bestDefense.col };
  }
  if (bestAttack.myScore >= SCORE_LIVE_FOUR) {
    return { type: 'PLACE', row: bestAttack.row, col: bestAttack.col };
  }
  if (bestDefense.oppScore >= SCORE_LIVE_FOUR) {
    return { type: 'PLACE', row: bestDefense.row, col: bestDefense.col };
  }

  // 4. Minimax search with Alpha-Beta pruning
  const depth = config.aiLevel === 'hard' ? 2 : 1;
  const branchLimit = config.aiLevel === 'hard' ? 12 : 10;
  const top = ranked.slice(0, Math.min(branchLimit, ranked.length));

  let chosen = top[0];
  let bestVal = -Infinity;

  for (const cand of top) {
    const idx = idxOf(cand.row, cand.col, size);
    work[idx] = myStone;
    const val = alphabeta(
      work,
      size,
      depth,
      -Infinity,
      Infinity,
      false,
      myStone,
      config.forbiddenMoves,
      branchLimit - 2
    );
    work[idx] = 0;

    // Slight tie-breaker from heuristic score
    const adjusted = val + cand.combined * 0.01;
    if (adjusted > bestVal) {
      bestVal = adjusted;
      chosen = cand;
    }
  }

  return { type: 'PLACE', row: chosen.row, col: chosen.col };
}
