import type { GameModule } from '@/core/game/types';
import { computeMahjongAiAction } from './ai/MahjongAI';
import {
  applyMahjongAction,
  buildMahjongPlayerView,
  buildMahjongSettlement,
  createInitialMahjongState,
  validateMahjongAction
} from './engine/stateMachine';
import { DEFAULT_MAHJONG_CONFIG, MAHJONG_CONFIG_SCHEMA } from './rules/config';
import type {
  MahjongAction,
  MahjongConfig,
  MahjongPlayerView,
  MahjongSettlement,
  MahjongState
} from './types';

export const mahjongModule: GameModule<
  MahjongState,
  MahjongConfig,
  MahjongAction,
  MahjongPlayerView,
  MahjongSettlement
> = {
  id: 'mahjong',
  name: '红中麻将',
  subtitle: '红中万能癞子 · 抓鸟爆番',
  description:
    '112张四人红中癞子麻将，支持红中万能替代、四红中胡牌、七对/碰碰胡/清一色/天胡地胡、抢杠胡与抓鸟加分，18项规则全可配置。',
  minPlayers: 4,
  maxPlayers: 4,
  supportsAiFill: true,
  coverGradient: 'from-rose-700 via-red-800 to-emerald-950',
  badgeText: '四人国粹',
  defaultConfig: DEFAULT_MAHJONG_CONFIG,
  configSchema: MAHJONG_CONFIG_SCHEMA,

  initState(config, seed) {
    return createInitialMahjongState({ ...DEFAULT_MAHJONG_CONFIG, ...config }, seed);
  },

  validateAction(state, seatIndex, action, config) {
    return validateMahjongAction(state, seatIndex, action, { ...DEFAULT_MAHJONG_CONFIG, ...config });
  },

  applyAction(state, seatIndex, action, config) {
    return applyMahjongAction(state, seatIndex, action, { ...DEFAULT_MAHJONG_CONFIG, ...config });
  },

  getPlayerView(state, seatIndex, config) {
    return buildMahjongPlayerView(state, seatIndex, { ...DEFAULT_MAHJONG_CONFIG, ...config });
  },

  isGameOver(state) {
    return state.phase === 'MATCH_END';
  },

  getSettlement(state, config) {
    return buildMahjongSettlement(state, { ...DEFAULT_MAHJONG_CONFIG, ...config });
  },

  aiDelayMs(state) {
    if (state.phase === 'CLAIM_WINDOW' || state.phase === 'QIANG_GANG_WINDOW') return 350;
    return 420;
  },

  computeAiAction(playerView, seatIndex, config) {
    return computeMahjongAiAction(playerView, seatIndex, { ...DEFAULT_MAHJONG_CONFIG, ...config });
  },

  tableComponent: () => import('./views/MahjongTableView.vue'),
  rulesComponent: () => import('./components/MahjongRulesForm.vue')
};

export * from './types';
export * from './rules/config';
export * from './engine/deck';
export * from './engine/evaluator';
export * from './engine/stateMachine';
export * from './ai/MahjongAI';
