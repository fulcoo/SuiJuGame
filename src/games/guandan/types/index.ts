import type { GameSettlement } from '@/core/game/types';

export type Suit = 'spades' | 'hearts' | 'clubs' | 'diamonds' | 'joker';

/**
 * 2..10 = face value, 11=J, 12=Q, 13=K, 14=A, 15=Black Joker, 16=Red Joker
 */
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16;

export type LevelRank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
  deckIndex: 0 | 1;
}

export type PatternType =
  | 'SINGLE'
  | 'PAIR'
  | 'TRIPLE'
  | 'FULL_HOUSE'
  | 'STRAIGHT'
  | 'TUBE'
  | 'PLATE'
  | 'BOMB'
  | 'STRAIGHT_FLUSH'
  | 'FOUR_JOKERS';

export interface EvaluatedHand {
  type: PatternType;
  /** Primary comparison value (for bombs: bombSize; for non-bombs: rank power or sequence start) */
  primaryRank: number;
  /** For bombs: exact card count (4..10); for straights: card count (default 5) */
  length: number;
  /** Bomb tier: 0 = non-bomb, 4 = 4-bomb, 5 = 5-bomb, 5.5 = straight flush, 6..10 = 6..10-bomb, 99 = four jokers */
  bombPower: number;
  /** Display label e.g. '同花顺', '5炸', '三带二' */
  label: string;
  /** Optional wild card substitutions for UI rendering */
  wildAssignments?: Array<{ cardId: string; asRank: Rank; asSuit: Suit }>;
}

export interface GuandanConfig extends Record<string, unknown> {
  presetName: 'standard' | 'jiangsu' | 'casual' | 'custom';
  startLevel: LevelRank;
  antiTributeMode: 'doubleBigJoker' | 'singlePlayerDoubleBigJoker' | 'disabled';
  returnTributeMaxRank: 5 | 8 | 10 | 14;
  jiefengTarget: 'teammate' | 'nextPlayer';
  passACondition: 'notLast' | 'doubleWinOnly';
  mustPassAMaxTries: 0 | 1 | 3;
  allowExtendedStraight: boolean;
  allowJokerPairInFullHouse: boolean;
  turnTimeoutSeconds: 0 | 30 | 45;
  allowHint: boolean;
}

export type GuandanPhase = 'TRIBUTE' | 'RETURN_TRIBUTE' | 'PLAYING' | 'ROUND_END' | 'MATCH_END';

export interface PlayedTrick {
  seatIndex: number;
  cards: Card[];
  pattern: EvaluatedHand;
  isJiefengStart?: boolean;
}

export type SeatPlaySlot =
  | { type: 'PLAY'; cards: Card[]; pattern: EvaluatedHand }
  | { type: 'PASS' }
  | null;

export interface TributeTask {
  fromSeat: number;
  toSeat: number;
  tributeCard: Card | null;
  returnedCard: Card | null;
}

export interface TributeNotice {
  antiTribute: boolean;
  antiTributeSeats: number[];
  reason: string;
  tasks: TributeTask[];
}

export interface RoundHistoryEntry {
  roundNumber: number;
  levelRank: LevelRank;
  teamPlayed: 0 | 1;
  rankings: number[]; // [first, second, third, fourth]
  winningTeam: 0 | 1;
  upgradeDelta: number;
  team0LevelAfter: LevelRank;
  team1LevelAfter: LevelRank;
  durationMs: number;
  passedA: boolean;
  resetToTwo: boolean;
  tributeSummary: string;
}

export interface GuandanState {
  roundNumber: number;
  phase: GuandanPhase;
  teamLevels: [LevelRank, LevelRank];
  teamATries: [number, number];
  declaringTeam: 0 | 1;
  levelRank: LevelRank;
  hands: [Card[], Card[], Card[], Card[]];
  currentTurn: number;
  lastPlay: PlayedTrick | null;
  seatPlays: [SeatPlaySlot, SeatPlaySlot, SeatPlaySlot, SeatPlaySlot];
  previousTrickSnapshot: PlayedTrick | null;
  passCount: number;
  finishedOrder: number[];
  pendingJiefengFromSeat: number | null;
  tributeTasks: TributeTask[];
  tributeNotice: TributeNotice | null;
  roundStartTime: number;
  turnHistory: Array<{
    seatIndex: number;
    action: 'PLAY' | 'PASS' | 'TRIBUTE' | 'RETURN_TRIBUTE';
    cards?: Card[];
    label?: string;
  }>;
  roundHistory: RoundHistoryEntry[];
  matchWinnerTeam: 0 | 1 | null;
  trusteeSeats: [boolean, boolean, boolean, boolean];
  lastRoundSettlement: GuandanSettlement | null;
}

export type GuandanAction =
  | { type: 'PLAY'; cardIds: string[]; preferredPatternType?: PatternType }
  | { type: 'PASS' }
  | { type: 'TRIBUTE'; cardId: string }
  | { type: 'RETURN_TRIBUTE'; cardId: string }
  | { type: 'TOGGLE_TRUSTEE'; enabled: boolean }
  | { type: 'NEXT_ROUND' };

export interface GuandanPlayerView {
  mySeat: number;
  roundNumber: number;
  phase: GuandanPhase;
  teamLevels: [LevelRank, LevelRank];
  teamATries: [number, number];
  declaringTeam: 0 | 1;
  levelRank: LevelRank;
  myHand: Card[];
  cardCounts: [number, number, number, number];
  currentTurn: number;
  lastPlay: PlayedTrick | null;
  seatPlays: [SeatPlaySlot, SeatPlaySlot, SeatPlaySlot, SeatPlaySlot];
  previousTrickSnapshot: PlayedTrick | null;
  passCount: number;
  finishedOrder: number[];
  tributeTasks: Array<{
    fromSeat: number;
    toSeat: number;
    hasTributed: boolean;
    hasReturned: boolean;
    tributeCard: Card | null; // revealed publicly once tributed
    returnedCardVisibleToMe: Card | null; // revealed publicly once returned
  }>;
  tributeNotice: TributeNotice | null;
  recentLog: GuandanState['turnHistory'];
  roundHistory: RoundHistoryEntry[];
  matchWinnerTeam: 0 | 1 | null;
  trusteeSeats: [boolean, boolean, boolean, boolean];
  lastRoundSettlement: GuandanSettlement | null;
}

export interface GuandanSettlement extends GameSettlement {
  roundNumber: number;
  winningTeam: 0 | 1;
  upgradeDelta: number;
  teamLevels: [LevelRank, LevelRank];
  teamATries: [number, number];
  passedA: boolean;
  resetToTwo: boolean;
  durationMs: number;
  nextRoundPreview: string;
}
