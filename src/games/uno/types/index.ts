import type { GameSettlement } from '@/core/game/types';

export type UnoColor = 'red' | 'yellow' | 'green' | 'blue';
export type UnoCardColor = UnoColor | 'wild';
export type UnoNumberValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
export type UnoActionValue = 'skip' | 'reverse' | 'draw2';
export type UnoWildValue = 'wild' | 'wild4';
export type UnoCardValue = UnoNumberValue | UnoActionValue | UnoWildValue;

export interface UnoCard {
  id: string;
  color: UnoCardColor;
  value: UnoCardValue;
}

export type UnoPlayerCount = 2 | 3 | 4;
export type UnoInitialHandSize = 5 | 7 | 10;
export type UnoAiLevel = 'easy' | 'medium' | 'hard';

export interface UnoConfig extends Record<string, unknown> {
  playerCount: UnoPlayerCount;
  initialHandSize: UnoInitialHandSize;
  stackDrawCards: boolean;
  drawUntilPlayable: boolean;
  strictUnoPenalty: boolean;
  aiLevel: UnoAiLevel;
}

export type UnoAction =
  | { type: 'PLAY_CARD'; cardId: string; chosenColor?: UnoColor; callUno?: boolean }
  | { type: 'DRAW_CARD' }
  | { type: 'KEEP_DRAWN' }
  | { type: 'CALL_UNO' }
  | { type: 'CATCH_UNO'; targetSeat?: number }
  | { type: 'TOGGLE_TRUSTEE'; enabled: boolean };

export type UnoLastActionKind = 'PLAY' | 'DRAW' | 'KEEP' | 'UNO' | 'CATCH_UNO' | 'RESHUFFLE';

export interface UnoLastAction {
  seatIndex: number;
  kind: UnoLastActionKind;
  card?: UnoCard;
  chosenColor?: UnoColor;
  drawCount?: number;
  targetSeat?: number;
  skippedSeat?: number;
  text: string;
  serial: number;
}

export type UnoPhase = 'PLAYING' | 'GAME_OVER';

export interface UnoState {
  playerCount: UnoPlayerCount;
  hands: UnoCard[][];
  drawPile: UnoCard[];
  discardPile: UnoCard[];
  activeColor: UnoColor;
  direction: 1 | -1;
  currentTurn: number;
  pendingDraw: number;
  pendingDrawKind: 'draw2' | 'wild4' | null;
  drawnCardId: string | null;
  unoCalled: boolean[];
  unoVulnerableSeat: number | null;
  lastAction: UnoLastAction | null;
  turnCount: number;
  actionSerial: number;
  rngState: number;
  phase: UnoPhase;
  winner: number | null;
  startedAt: number;
}

export interface UnoPlayerView {
  mySeat: number;
  playerCount: UnoPlayerCount;
  myHand: UnoCard[];
  cardCounts: number[];
  discardTop: UnoCard;
  recentDiscards: UnoCard[];
  drawPileCount: number;
  activeColor: UnoColor;
  direction: 1 | -1;
  currentTurn: number;
  pendingDraw: number;
  pendingDrawKind: 'draw2' | 'wild4' | null;
  drawnPlayableCardId: string | null;
  unoCalled: boolean[];
  unoVulnerableSeat: number | null;
  lastAction: UnoLastAction | null;
  turnCount: number;
  phase: UnoPhase;
  winner: number | null;
  playableCardIds: string[];
  canDraw: boolean;
  canKeepDrawn: boolean;
  canCallUno: boolean;
  canCatchUno: boolean;
  revealedHands: Record<number, UnoCard[]> | null;
}

export interface UnoSettlement extends GameSettlement {
  winnerSeat: number;
  winnerPoints: number;
  seatScores: Array<{
    seatIndex: number;
    cardsLeft: number;
    handPoints: number;
  }>;
  turnCount: number;
  durationMs: number;
}
