import type { GameModule, GameSettlement } from '@/core/game/types';
import { computeGomokuAiAction } from './ai/GomokuAI';
import {
  applyGomokuAction,
  createInitialGomokuState,
  getGomokuSettlement,
  isGomokuGameOver,
  validateGomokuAction
} from './engine/stateMachine';
import { DEFAULT_GOMOKU_CONFIG, GOMOKU_CONFIG_SCHEMA } from './rules/config';
import type { GomokuAction, GomokuConfig, GomokuState } from './types';

export const gomokuModule: GameModule<GomokuState, GomokuConfig, GomokuAction, GomokuState, GameSettlement> = {
  id: 'gomoku',
  name: '五子棋',
  subtitle: '黑白对弈 · 纵横连珠、攻防博弈',
  description: '执黑先行，率先在横、竖、斜任意方向连成五子即可获胜，支持自由与禁手规则。',
  minPlayers: 2,
  maxPlayers: 2,
  supportsAiFill: true,
  coverGradient: 'from-amber-800 via-stone-800 to-zinc-900',
  badgeText: '双人对弈',
  defaultConfig: DEFAULT_GOMOKU_CONFIG,
  configSchema: GOMOKU_CONFIG_SCHEMA,

  initState(config) {
    return createInitialGomokuState(config);
  },

  validateAction(state, seatIndex, action, config) {
    return validateGomokuAction(state, seatIndex, action, config);
  },

  applyAction(state, seatIndex, action, config) {
    return applyGomokuAction(state, seatIndex, action, config);
  },

  getPlayerView(state) {
    return state;
  },

  isGameOver(state) {
    return isGomokuGameOver(state);
  },

  getSettlement(state) {
    return getGomokuSettlement(state);
  },

  computeAiAction(playerView, seatIndex, config) {
    return computeGomokuAiAction(playerView, seatIndex, config);
  },

  tableComponent: () => import('./views/GomokuTableView.vue'),
  rulesComponent: () => import('./components/GomokuRulesForm.vue')
};

export * from './types';
export * from './rules/config';
