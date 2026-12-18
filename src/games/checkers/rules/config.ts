import type { GameConfigField } from '@/core/game/types';
import type { CheckersConfig, CheckersPlayerCount } from '../types';

export const DEFAULT_CHECKERS_CONFIG: CheckersConfig = {
  playerCount: 3,
  aiLevel: 'medium',
  superJump: false,
  allowUndo: true
};

export const CHECKERS_CONFIG_SCHEMA: GameConfigField[] = [
  {
    key: 'playerCount',
    label: '对局人数',
    type: 'select',
    options: [
      { label: '2 人对角', value: 2 },
      { label: '3 人三角', value: 3 },
      { label: '6 人满星', value: 6 }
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
    key: 'superJump',
    label: '对称长跳',
    description: '允许隔空沿轴线等距跨过单颗棋子连跳',
    type: 'boolean'
  },
  {
    key: 'allowUndo',
    label: '允许悔棋',
    description: '允许撤回最近一步跳跃并重新走子',
    type: 'boolean'
  }
];

export interface CornerMeta {
  name: string;
  pos: string;
  color: string;
  light: string;
  dark: string;
  soft: string;
}

export const CORNER_META: readonly CornerMeta[] = [
  { name: '红方', pos: '南角', color: '#e11d48', light: '#ff8da1', dark: '#881337', soft: 'rgba(225,29,72,0.16)' },
  { name: '紫方', pos: '左下', color: '#9333ea', light: '#d8b4fe', dark: '#581c87', soft: 'rgba(147,51,234,0.16)' },
  { name: '蓝方', pos: '左上', color: '#2563eb', light: '#93c5fd', dark: '#1e3a8a', soft: 'rgba(37,99,235,0.16)' },
  { name: '绿方', pos: '北角', color: '#059669', light: '#6ee7b7', dark: '#064e3b', soft: 'rgba(5,150,105,0.16)' },
  { name: '黄方', pos: '右上', color: '#d97706', light: '#fde047', dark: '#92400e', soft: 'rgba(217,119,6,0.16)' },
  { name: '青方', pos: '右下', color: '#0891b2', light: '#67e8f9', dark: '#164e63', soft: 'rgba(8,145,178,0.16)' }
];

export function getSeatCorners(playerCount: CheckersPlayerCount): number[] {
  if (playerCount === 2) return [0, 3];
  if (playerCount === 6) return [0, 1, 2, 3, 4, 5];
  return [0, 2, 4];
}

export function normalizeCheckersConfig(config?: Partial<CheckersConfig> | Record<string, unknown>): CheckersConfig {
  const rawCount = Number(config?.playerCount);
  const playerCount: CheckersPlayerCount = rawCount === 2 || rawCount === 6 ? rawCount : 3;
  const rawAi = config?.aiLevel;
  const aiLevel = rawAi === 'easy' || rawAi === 'hard' ? rawAi : 'medium';
  return {
    playerCount,
    aiLevel,
    superJump: config?.superJump !== undefined ? Boolean(config.superJump) : DEFAULT_CHECKERS_CONFIG.superJump,
    allowUndo: config?.allowUndo !== undefined ? Boolean(config.allowUndo) : DEFAULT_CHECKERS_CONFIG.allowUndo
  };
}
