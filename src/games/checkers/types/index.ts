export type CheckersPlayerCount = 2 | 3 | 6;

export type CheckersAiLevel = 'easy' | 'medium' | 'hard';

export type CheckersTheme = 'rosewood' | 'midnight' | 'jade';

export interface CheckersConfig extends Record<string, unknown> {
  playerCount: CheckersPlayerCount;
  aiLevel: CheckersAiLevel;
  superJump: boolean;
  allowUndo: boolean;
}

export interface HoleNode {
  id: number;
  q: number;
  r: number;
  s: number;
  x: number;
  y: number;
  corner: number | null;
}

export interface CheckersMoveRecord {
  seat: number;
  corner: number;
  from: number;
  to: number;
  path: number[];
  moveNumber: number;
}

export type CheckersAction =
  | { type: 'MOVE'; from: number; to: number }
  | { type: 'UNDO' }
  | { type: 'RESIGN' };

export interface CheckersState {
  playerCount: CheckersPlayerCount;
  seatCorners: number[];
  board: number[]; // length 121, -1 = empty, 0..5 = seatIndex
  turn: number;
  moves: CheckersMoveRecord[];
  lastMove: CheckersMoveRecord | null;
  winner: number | null;
  winReason: 'goal' | 'resign' | null;
  serial: number;
  message: string;
  undoCount: number[];
}
