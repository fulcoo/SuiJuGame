import type { GameModule, GameSettlement } from '@/core/game/types';
import { computeCheckersAiAction } from './ai/CheckersAI';
import {
  applyCheckersAction,
  createInitialCheckersState,
  getCheckersSettlement,
  isCheckersGameOver,
  validateCheckersAction
} from './engine/stateMachine';
import { CHECKERS_CONFIG_SCHEMA, DEFAULT_CHECKERS_CONFIG } from './rules/config';
import type { CheckersAction, CheckersConfig, CheckersState } from './types';

export const checkersModule: GameModule<
  CheckersState,
  CheckersConfig,
  CheckersAction,
  CheckersState,
  GameSettlement
> = {
  id: 'checkers',
  name: '跳棋',
  subtitle: '六角星盘 · 巧搭桥路、步步连跳',
  description: '2/3/6 人六角星盘对弈，巧用己方与对手棋子连跳越过星盘，率先十子入营获胜。',
  minPlayers: 2,
  maxPlayers: 6,
  supportsAiFill: true,
  coverGradient: 'from-rose-700 via-fuchsia-800 to-indigo-900',
  badgeText: '星盘跳棋',
  defaultConfig: DEFAULT_CHECKERS_CONFIG,
  configSchema: CHECKERS_CONFIG_SCHEMA,

  initState(config) {
    return createInitialCheckersState(config);
  },

  validateAction(state, seatIndex, action, config) {
    return validateCheckersAction(state, seatIndex, action, config);
  },

  applyAction(state, seatIndex, action, config) {
    return applyCheckersAction(state, seatIndex, action, config);
  },

  getPlayerView(state) {
    return state;
  },

  isGameOver(state) {
    return isCheckersGameOver(state);
  },

  getSettlement(state) {
    return getCheckersSettlement(state);
  },

  computeAiAction(playerView, seatIndex, config) {
    return computeCheckersAiAction(playerView, seatIndex, config);
  },

  tableComponent: () => import('./views/CheckersTableView.vue'),
  rulesComponent: () => import('./components/CheckersRulesForm.vue')
};

export * from './types';
export * from './rules/config';
