import type { GameConfigField } from '@/core/game/types';
import type { GomokuBoardSize, GomokuConfig } from '../types';

export const DEFAULT_GOMOKU_CONFIG: GomokuConfig = {
  boardSize: 15,
  aiLevel: 'medium',
  allowUndo: true,
  forbiddenMoves: false
};

export const GOMOKU_CONFIG_SCHEMA: GameConfigField[] = [
  {
    key: 'boardSize',
    label: '棋盘规格',
    type: 'select',
    options: [
      { label: '15 路标准', value: 15 },
      { label: '13 路快棋', value: 13 },
      { label: '19 路大局', value: 19 }
    ]
  },
  {
    key: 'aiLevel',
    label: 'AI 棋力',
    type: 'select',
    options: [
      { label: '入门', value: 'easy' },
      { label: '棋手', value: 'medium' },
      { label: '大师', value: 'hard' }
    ]
  },
  {
    key: 'allowUndo',
    label: '允许悔棋',
    description: '允许对局过程中撤回已落棋步',
    type: 'boolean'
  },
  {
    key: 'forbiddenMoves',
    label: '黑棋禁手',
    description: '开启长连、双四、双三禁手限制',
    type: 'boolean'
  }
];

export const STAR_POINTS: Record<GomokuBoardSize, ReadonlyArray<readonly [number, number]>> = {
  13: [
    [3, 3],
    [3, 9],
    [9, 3],
    [9, 9],
    [6, 6]
  ],
  15: [
    [3, 3],
    [3, 11],
    [11, 3],
    [11, 11],
    [7, 7]
  ],
  19: [
    [3, 3],
    [3, 9],
    [3, 15],
    [9, 3],
    [9, 9],
    [9, 15],
    [15, 3],
    [15, 9],
    [15, 15]
  ]
};

export const COLUMN_LABELS = 'ABCDEFGHIJKLMNOPQRS';

export const SEAT_LABELS = ['黑方', '白方'] as const;

export function formatCoord(row: number, col: number, boardSize: number): string {
  const colChar = COLUMN_LABELS[col] ?? String(col + 1);
  return `${colChar}${boardSize - row}`;
}

export function normalizeGomokuConfig(config?: Partial<GomokuConfig> | Record<string, unknown>): GomokuConfig {
  const rawSize = Number(config?.boardSize);
  const boardSize: GomokuBoardSize = rawSize === 13 || rawSize === 19 ? rawSize : 15;
  const rawAi = config?.aiLevel;
  const aiLevel = rawAi === 'easy' || rawAi === 'hard' ? rawAi : 'medium';
  return {
    boardSize,
    aiLevel,
    allowUndo: config?.allowUndo !== undefined ? Boolean(config.allowUndo) : DEFAULT_GOMOKU_CONFIG.allowUndo,
    forbiddenMoves:
      config?.forbiddenMoves !== undefined ? Boolean(config.forbiddenMoves) : DEFAULT_GOMOKU_CONFIG.forbiddenMoves
  };
}
