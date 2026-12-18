import type { Point, Stone } from '../types';

export const DIRECTIONS: readonly [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1]
];

export function inBounds(row: number, col: number, size: number): boolean {
  return row >= 0 && row < size && col >= 0 && col < size;
}

export function idxOf(row: number, col: number, size: number): number {
  return row * size + col;
}

export function seatToStone(seat: number): 1 | 2 {
  return seat === 0 ? 1 : 2;
}

export function collectLine(
  board: readonly Stone[],
  size: number,
  row: number,
  col: number,
  dr: number,
  dc: number,
  stone: 1 | 2
): Point[] {
  const backward: Point[] = [];
  let r = row - dr;
  let c = col - dc;
  while (inBounds(r, c, size) && board[idxOf(r, c, size)] === stone) {
    backward.push({ row: r, col: c });
    r -= dr;
    c -= dc;
  }
  backward.reverse();

  const forward: Point[] = [];
  r = row + dr;
  c = col + dc;
  while (inBounds(r, c, size) && board[idxOf(r, c, size)] === stone) {
    forward.push({ row: r, col: c });
    r += dr;
    c += dc;
  }

  return [...backward, { row, col }, ...forward];
}

export function findWinningLine(
  board: readonly Stone[],
  size: number,
  row: number,
  col: number,
  stone: 1 | 2,
  exactFiveOnly: boolean
): Point[] {
  for (const [dr, dc] of DIRECTIONS) {
    const line = collectLine(board, size, row, col, dr, dc, stone);
    if (exactFiveOnly ? line.length === 5 : line.length >= 5) {
      return line;
    }
  }
  return [];
}

export function isBoardFull(board: readonly Stone[]): boolean {
  return board.every((cell) => cell !== 0);
}
