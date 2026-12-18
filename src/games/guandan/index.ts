import type { GameModule } from '@/core/game/types';
import { computeGuandanAiAction } from './ai/GuandanAI';
import {
  applyGuandanAction,
  buildGuandanPlayerView,
  createInitialGuandanState,
  validateGuandanAction
} from './engine/stateMachine';
import { DEFAULT_GUANDAN_CONFIG, GUANDAN_CONFIG_SCHEMA } from './rules/config';
import type {
  GuandanAction,
  GuandanConfig,
  GuandanPlayerView,
  GuandanSettlement,
  GuandanState
} from './types';

export const guandanModule: GameModule<
  GuandanState,
  GuandanConfig,
  GuandanAction,
  GuandanPlayerView,
  GuandanSettlement
> = {
  id: 'guandan',
  name: '掼蛋',
  subtitle: '四人两副牌 · 经典组队竞技',
  description: '支持癞子、同花顺、进贡还贡、抗贡、接风与多地区可配置规则，支持 1~4 人配合本地 AI 开局。',
  minPlayers: 4,
  maxPlayers: 4,
  supportsAiFill: true,
  coverGradient: 'from-emerald-800 via-teal-900 to-emerald-950',
  badgeText: '四人扑克',
  defaultConfig: DEFAULT_GUANDAN_CONFIG,
  configSchema: GUANDAN_CONFIG_SCHEMA,

  initState(config, seed) {
    return createInitialGuandanState({ ...DEFAULT_GUANDAN_CONFIG, ...config }, seed);
  },

  validateAction(state, seatIndex, action, config) {
    return validateGuandanAction(state, seatIndex, action, { ...DEFAULT_GUANDAN_CONFIG, ...config });
  },

  applyAction(state, seatIndex, action, config) {
    return applyGuandanAction(state, seatIndex, action, { ...DEFAULT_GUANDAN_CONFIG, ...config });
  },

  getPlayerView(state, seatIndex) {
    return buildGuandanPlayerView(state, seatIndex);
  },

  isGameOver(state) {
    return state.phase === 'MATCH_END';
  },

  getSettlement(state) {
    if (state.lastRoundSettlement) return state.lastRoundSettlement;
    return {
      roundNumber: state.roundNumber,
      summary: '对局进行中',
      winners: [],
      rankings: [],
      winningTeam: 0,
      upgradeDelta: 0,
      teamLevels: state.teamLevels,
      teamATries: state.teamATries,
      passedA: false,
      resetToTwo: false,
      durationMs: 0,
      nextRoundPreview: ''
    };
  },

  computeAiAction(playerView, seatIndex, config) {
    return computeGuandanAiAction(playerView, seatIndex, { ...DEFAULT_GUANDAN_CONFIG, ...config });
  },

  tableComponent: () => import('./views/GuandanTableView.vue'),
  rulesComponent: () => import('./components/GuandanRulesForm.vue')
};

export * from './types';
export * from './rules/config';
export * from './engine/deck';
export * from './engine/evaluator';
export * from './engine/comparator';
export * from './engine/sorter';
export * from './engine/hints';
export * from './engine/stateMachine';
export * from './ai/GuandanAI';
