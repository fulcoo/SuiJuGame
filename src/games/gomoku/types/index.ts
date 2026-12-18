export type Stone = 0 | 1 | 2; // 0: empty, 1: black (seat 0), 2: white (seat 1)

export type GomokuBoardSize = 13 | 15 | 19;

export type GomokuAiLevel = 'easy' | 'medium' | 'hard';

export type BoardTheme = 'kaya' | 'walnut' | 'celadon';

export type ForbiddenReason = 'overline' | 'double_four' | 'double_three';

export interface GomokuConfig extends Record<string, unknown> {
  boardSize: GomokuBoardSize;
  aiLevel: GomokuAiLevel;
  allowUndo: boolean;
  forbiddenMoves: boolean;
}

export interface Point {
  row: number;
  col: number;
}

export interface GomokuMove {
  row: number;
  col: number;
  seat: 0 | 1;
  stone: 1 | 2;
  moveNumber: number;
}

export type GomokuAction =
  | { type: 'PLACE'; row: number; col: number }
  | { type: 'UNDO' }
  | { type: 'RESIGN' };

export type WinReason = 'five' | 'resign' | 'draw' | null;

export interface ForbiddenPoint {
  row: number;
  col: number;
  reason: ForbiddenReason;
}

export interface GomokuState {
  boardSize: number;
  board: Stone[];
  turn: 0 | 1;
  moves: GomokuMove[];
  lastMove: GomokuMove | null;
  winner: 0 | 1 | null;
  isDraw: boolean;
  winReason: WinReason;
  winningLine: Point[];
  serial: number;
  message: string;
  undoCount: [number, number];
  forbiddenPoints: ForbiddenPoint[];
}
