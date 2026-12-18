import type { Component } from 'vue';

export type GameConfigFieldType = 'boolean' | 'select' | 'number';

export interface GameConfigFieldOption {
  label: string;
  value: string | number | boolean;
  description?: string;
}

export interface GameConfigField {
  key: string;
  label: string;
  description?: string;
  type: GameConfigFieldType;
  options?: GameConfigFieldOption[];
  min?: number;
  max?: number;
}

export interface ActionValidationResult {
  valid: boolean;
  reason?: string;
  code?: string;
}

export interface GameSettlement {
  summary: string;
  winners: number[];
  rankings: Array<{
    seatIndex: number;
    rank: number;
    label: string;
  }>;
  roundOverOnly?: boolean;
  details?: Record<string, unknown>;
}

/**
 * Unified GameModule contract decoupling the party-game lobby from individual game rules & UI.
 * Any new game only needs to implement this interface and register in src/games/registry.ts.
 */
export interface GameModule<
  TState = unknown,
  TConfig extends Record<string, unknown> = Record<string, unknown>,
  TAction = unknown,
  TPlayerView = unknown,
  TSettlement extends GameSettlement = GameSettlement
> {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly description: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly supportsAiFill: boolean;
  readonly coverGradient: string;
  readonly badgeText: string;
  readonly defaultConfig: TConfig;
  readonly configSchema: GameConfigField[];

  initState(config: TConfig, seed?: number): TState;
  validateAction(state: TState, seatIndex: number, action: TAction, config: TConfig): ActionValidationResult;
  applyAction(state: TState, seatIndex: number, action: TAction, config: TConfig): {
    nextState: TState;
    events?: Array<{ type: string; payload?: unknown }>;
  };
  /**
   * Produces a player-specific view containing ONLY information this seat is allowed to see.
   * HostServer calls this per-seat and NEVER broadcasts raw TState.
   */
  getPlayerView(state: TState, seatIndex: number, config: TConfig): TPlayerView;
  isGameOver(state: TState): boolean;
  getSettlement(state: TState, config: TConfig): TSettlement;
  /**
   * Fair local AI decision function: takes ONLY the seat's TPlayerView (never hidden state).
   */
  aiDelayMs?(state: TState): number;
  computeAiAction(playerView: TPlayerView, seatIndex: number, config: TConfig): TAction | null;

  /**
   * Optional lazy UI components for Vue rendering (omitted in pure headless unit/integration tests).
   */
  tableComponent?: () => Promise<Component>;
  rulesComponent?: () => Promise<Component>;
}
