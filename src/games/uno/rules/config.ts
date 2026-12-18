import type { GameConfigField } from '@/core/game/types';
import type { UnoAiLevel, UnoColor, UnoConfig, UnoInitialHandSize, UnoPlayerCount } from '../types';

export const DEFAULT_UNO_CONFIG: UnoConfig = {
  playerCount: 4,
  initialHandSize: 7,
  stackDrawCards: true,
  drawUntilPlayable: false,
  strictUnoPenalty: true,
  aiLevel: 'medium'
};

export const UNO_CONFIG_SCHEMA: GameConfigField[] = [
  {
    key: 'playerCount',
    label: '对局人数',
    type: 'select',
    options: [
      { label: '2 人对决', value: 2 },
      { label: '3 人混战', value: 3 },
      { label: '4 人经典', value: 4 }
    ]
  },
  {
    key: 'initialHandSize',
    label: '起始手牌',
    type: 'select',
    options: [
      { label: '5 张快局', value: 5 },
      { label: '7 张经典', value: 7 },
      { label: '10 张长局', value: 10 }
    ]
  },
  {
    key: 'aiLevel',
    label: 'AI 难度',
    type: 'select',
    options: [
      { label: '入门', value: 'easy' },
      { label: '牌手', value: 'medium' },
      { label: '大师', value: 'hard' }
    ]
  },
  {
    key: 'stackDrawCards',
    label: '叠加抽牌 (+2 / +4)',
    description: '允许用 +2 或 +4 叠加转移抽牌惩罚（+4 上仅可叠 +4）',
    type: 'boolean'
  },
  {
    key: 'drawUntilPlayable',
    label: '摸到可出为止',
    description: '无牌可出时连续摸牌，直到摸到可出的牌',
    type: 'boolean'
  },
  {
    key: 'strictUnoPenalty',
    label: '忘喊 UNO 举报罚摸 2 张',
    description: '剩 1 张牌未喊 UNO 时，其他玩家可立即举报使其罚摸 2 张',
    type: 'boolean'
  }
];

export interface UnoColorMeta {
  label: string;
  shortLabel: string;
  hex: string;
  light: string;
  dark: string;
  glow: string;
  ring: string;
}

export const UNO_COLOR_META: Record<UnoColor, UnoColorMeta> = {
  red: {
    label: '绯红',
    shortLabel: '红',
    hex: '#ef4444',
    light: '#ff7a8a',
    dark: '#991b1b',
    glow: 'rgba(239, 68, 68, 0.42)',
    ring: '#fca5a5'
  },
  yellow: {
    label: '流金',
    shortLabel: '黄',
    hex: '#f59e0b',
    light: '#fde047',
    dark: '#b45309',
    glow: 'rgba(245, 158, 11, 0.42)',
    ring: '#fde68a'
  },
  green: {
    label: '翡翠',
    shortLabel: '绿',
    hex: '#10b981',
    light: '#6ee7b7',
    dark: '#065f46',
    glow: 'rgba(16, 185, 129, 0.42)',
    ring: '#6ee7b7'
  },
  blue: {
    label: '钴蓝',
    shortLabel: '蓝',
    hex: '#3b82f6',
    light: '#93c5fd',
    dark: '#1e3a8a',
    glow: 'rgba(59, 130, 246, 0.42)',
    ring: '#93c5fd'
  }
};

export function normalizeUnoConfig(config?: Partial<UnoConfig> | Record<string, unknown>): UnoConfig {
  const rawCount = Number(config?.playerCount);
  const playerCount: UnoPlayerCount = rawCount === 2 || rawCount === 3 ? rawCount : 4;

  const rawHand = Number(config?.initialHandSize);
  const initialHandSize: UnoInitialHandSize = rawHand === 5 || rawHand === 10 ? rawHand : 7;

  const rawAi = config?.aiLevel;
  const aiLevel: UnoAiLevel = rawAi === 'easy' || rawAi === 'hard' ? rawAi : 'medium';

  return {
    playerCount,
    initialHandSize,
    stackDrawCards:
      config?.stackDrawCards !== undefined ? Boolean(config.stackDrawCards) : DEFAULT_UNO_CONFIG.stackDrawCards,
    drawUntilPlayable:
      config?.drawUntilPlayable !== undefined
        ? Boolean(config.drawUntilPlayable)
        : DEFAULT_UNO_CONFIG.drawUntilPlayable,
    strictUnoPenalty:
      config?.strictUnoPenalty !== undefined ? Boolean(config.strictUnoPenalty) : DEFAULT_UNO_CONFIG.strictUnoPenalty,
    aiLevel
  };
}
