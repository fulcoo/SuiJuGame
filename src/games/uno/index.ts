import type { GameModule } from '@/core/game/types';
import { computeUnoAiAction } from './ai/UnoAI';
import {
  applyUnoAction,
  buildUnoPlayerView,
  buildUnoSettlement,
  createInitialUnoState,
  isUnoGameOver,
  validateUnoAction
} from './engine/stateMachine';
import { DEFAULT_UNO_CONFIG, UNO_CONFIG_SCHEMA } from './rules/config';
import type { UnoAction, UnoConfig, UnoPlayerView, UnoSettlement, UnoState } from './types';

export const unoModule: GameModule<UnoState, UnoConfig, UnoAction, UnoPlayerView, UnoSettlement> = {
  id: 'uno',
  name: 'UNO',
  subtitle: '缤纷纸牌 · 反转叠加、喊出 UNO',
  description: '2~4 人欢乐派对纸牌，支持 +2/+4 叠加、摸到可出为止、2 人反转跳过与忘喊 UNO 举报罚摸。',
  minPlayers: 2,
  maxPlayers: 4,
  supportsAiFill: true,
  coverGradient: 'from-red-600 via-orange-600 to-amber-500',
  badgeText: '欢乐纸牌',
  defaultConfig: DEFAULT_UNO_CONFIG,
  configSchema: UNO_CONFIG_SCHEMA,

  initState(config, seed) {
    return createInitialUnoState({ ...DEFAULT_UNO_CONFIG, ...config }, seed);
  },

  validateAction(state, seatIndex, action, config) {
    return validateUnoAction(state, seatIndex, action, { ...DEFAULT_UNO_CONFIG, ...config });
  },

  applyAction(state, seatIndex, action, config) {
    return applyUnoAction(state, seatIndex, action, { ...DEFAULT_UNO_CONFIG, ...config });
  },

  getPlayerView(state, seatIndex, config) {
    return buildUnoPlayerView(state, seatIndex, { ...DEFAULT_UNO_CONFIG, ...config });
  },

  isGameOver(state) {
    return isUnoGameOver(state);
  },

  getSettlement(state) {
    return buildUnoSettlement(state);
  },

  aiDelayMs(state) {
    return state.unoVulnerableSeat !== null ? 1400 : 0;
  },

  computeAiAction(playerView, seatIndex, config) {
    return computeUnoAiAction(playerView, seatIndex, { ...DEFAULT_UNO_CONFIG, ...config });
  },

  tableComponent: () => import('./views/UnoTableView.vue'),
  rulesComponent: () => import('./components/UnoRulesForm.vue')
};

export * from './types';
export * from './rules/config';
export * from './engine/deck';
export * from './engine/stateMachine';
export * from './ai/UnoAI';
