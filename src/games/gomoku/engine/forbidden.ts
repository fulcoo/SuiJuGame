import type { ForbiddenPoint, ForbiddenReason, Stone } from '../types';
import { DIRECTIONS, collectLine, idxOf, inBounds } from './board';

/**
 * Checks whether placing a black stone at (row, col) triggers a Renju forbidden move
 * (overline, double-four, or double-three). Five-in-a-row always takes precedence and is legal.
 */
export function checkBlackForbidden(
  board: Stone[],
  size: number,
  row: number,
  col: number,
  depth = 0
): ForbiddenReason | null {
  if (!inBounds(row, col, size)) return null;
  const centerIdx = idxOf(row, col, size);
  if (board[centerIdx] !== 0) return null;

  board[centerIdx] = 1;
  try {
    // 1. Exact five wins immediately and overrides any forbidden pattern.
    for (const [dr, dc] of DIRECTIONS) {
      if (collectLine(board, size, row, col, dr, dc, 1).length === 5) {
        return null;
      }
    }

    // 2. Overline (6 or more in a row) is forbidden for black.
    for (const [dr, dc] of DIRECTIONS) {
      if (collectLine(board, size, row, col, dr, dc, 1).length >= 6) {
        return 'overline';
      }
    }

    // 3. Double-four check across all four directions.
    let fourCount = 0;
    for (const [dr, dc] of DIRECTIONS) {
      const baseLine = collectLine(board, size, row, col, dr, dc, 1);
      if (baseLine.length === 4) {
        // A contiguous 4-stone run can have 1 or 2 open ends, but represents a single four.
        let canMakeFive = false;
        for (const k of [-4, -3, -2, -1, 1, 2, 3, 4]) {
          const er = row + dr * k;
          const ec = col + dc * k;
          if (!inBounds(er, ec, size)) continue;
          const eIdx = idxOf(er, ec, size);
          if (board[eIdx] !== 0) continue;
          board[eIdx] = 1;
          const len = collectLine(board, size, row, col, dr, dc, 1).length;
          board[eIdx] = 0;
          if (len === 5) {
            canMakeFive = true;
            break;
          }
        }
        if (canMakeFive) fourCount++;
      } else {
        for (let k = -4; k <= 4; k++) {
          if (k === 0) continue;
          const er = row + dr * k;
          const ec = col + dc * k;
          if (!inBounds(er, ec, size)) continue;
          const eIdx = idxOf(er, ec, size);
          if (board[eIdx] !== 0) continue;
          board[eIdx] = 1;
          const len = collectLine(board, size, row, col, dr, dc, 1).length;
          board[eIdx] = 0;
          if (len === 5) {
            fourCount++;
          }
        }
      }

      if (fourCount >= 2) {
        return 'double_four';
      }
    }

    // 4. Double-three check (bounded recursion depth to avoid cycles).
    if (depth < 2) {
      let openThreeCount = 0;
      for (const [dr, dc] of DIRECTIONS) {
        let foundOpenThreeInDir = false;
        for (let k = -4; k <= 4; k++) {
          if (k === 0) continue;
          const er = row + dr * k;
          const ec = col + dc * k;
          if (!inBounds(er, ec, size)) continue;
          const eIdx = idxOf(er, ec, size);
          if (board[eIdx] !== 0) continue;

          board[eIdx] = 1;
          const line = collectLine(board, size, row, col, dr, dc, 1);
          const includesExtension = line.some((p) => p.row === er && p.col === ec);
          let isStraightOpenFour = false;

          if (line.length === 4 && includesExtension) {
            const head = line[0];
            const tail = line[3];
            const beforeR = head.row - dr;
            const beforeC = head.col - dc;
            const afterR = tail.row + dr;
            const afterC = tail.col + dc;

            const beforeEmpty = inBounds(beforeR, beforeC, size) && board[idxOf(beforeR, beforeC, size)] === 0;
            const afterEmpty = inBounds(afterR, afterC, size) && board[idxOf(afterR, afterC, size)] === 0;

            if (beforeEmpty && afterEmpty) {
              // Ensure neither end creates an overline when extended to 5.
              const beyondBeforeR = beforeR - dr;
              const beyondBeforeC = beforeC - dc;
              const beyondAfterR = afterR + dr;
              const beyondAfterC = afterC + dc;
              const beforeSafe =
                !inBounds(beyondBeforeR, beyondBeforeC, size) ||
                board[idxOf(beyondBeforeR, beyondBeforeC, size)] !== 1;
              const afterSafe =
                !inBounds(beyondAfterR, beyondAfterC, size) ||
                board[idxOf(beyondAfterR, beyondAfterC, size)] !== 1;
              isStraightOpenFour = beforeSafe && afterSafe;
            }
          }
          board[eIdx] = 0;

          if (isStraightOpenFour && checkBlackForbidden(board, size, er, ec, depth + 1) === null) {
            foundOpenThreeInDir = true;
            break;
          }
        }

        if (foundOpenThreeInDir) {
          openThreeCount++;
          if (openThreeCount >= 2) {
            return 'double_three';
          }
        }
      }
    }

    return null;
  } finally {
    board[centerIdx] = 0;
  }
}

/**
 * Computes all current forbidden points for black within Chebyshev distance 2 of existing stones.
 */
export function computeForbiddenPoints(board: readonly Stone[], size: number): ForbiddenPoint[] {
  const work = board.slice();
  const candidates = new Set<number>();

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (work[idxOf(r, c, size)] === 0) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (inBounds(nr, nc, size)) {
            const nIdx = idxOf(nr, nc, size);
            if (work[nIdx] === 0) {
              candidates.add(nIdx);
            }
          }
        }
      }
    }
  }

  const result: ForbiddenPoint[] = [];
  for (const idx of candidates) {
    const row = Math.floor(idx / size);
    const col = idx % size;
    const reason = checkBlackForbidden(work, size, row, col);
    if (reason) {
      result.push({ row, col, reason });
    }
  }
  return result;
}
