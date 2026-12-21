import type { GameSettlement } from '@/core/game/types';

export type TileSuit = 'wan' | 'tong' | 'tiao' | 'zhong';

/**
 * 0..8: 一万..九万
 * 9..17: 一筒..九筒
 * 18..26: 一条..九条
 * 27: 红中 (万能牌)
 */
export type TileCode = number;

export interface Tile {
  id: string;
  code: TileCode;
  suit: TileSuit;
  rank: number; // 1..9 for normal tiles, 0 for Hongzhong
}

export type MeldType = 'peng' | 'ming_gang' | 'an_gang' | 'bu_gang';

export interface Meld {
  type: MeldType;
  tileCode: TileCode;
  tiles: Tile[];
  fromSeat?: number;
}

export interface PublicMeld {
  type: MeldType;
  tileCode: TileCode;
  tiles: Tile[];
  fromSeat?: number;
  faceDown?: boolean;
}

export type MahjongPhase =
  | 'PLAYING_TURN'
  | 'DISCARD_ONLY'
  | 'CLAIM_WINDOW'
  | 'QIANG_GANG_WINDOW'
  | 'ROUND_END'
  | 'MATCH_END';

export type MahjongPresetKey = 'classic' | 'high_stakes' | 'eight_wild_fun' | 'custom';

export interface MahjongConfig extends Record<string, unknown> {
  presetName?: MahjongPresetKey;
  totalRounds: 4 | 8 | 16 | 32;
  hongzhongCount: 4 | 8;
  baseScore: 1 | 2 | 3 | 5;
  birdCount: 0 | 2 | 4 | 6 | 8;
  birdScore: 1 | 2 | 3;
  maxMultiplier: 8 | 16 | 32 | 0; // 0 = 不封顶
  enableFourHongzhong: boolean;
  enableSevenPairs: boolean;
  enablePengPengHu: boolean;
  enableQingYiSe: boolean;
  enableNoHongzhongDouble: boolean;
  enableGangShangKaiHuaDouble: boolean;
  enableQiangGangHu: boolean;
  enableMultiQiangGangHu: boolean;
  enableTianDiHu: boolean;
  enableGoldenBird: boolean;
  keepGangScoreOnDraw: boolean;
  enablePassPengLimit: boolean;
  enableDealerDouble: boolean;
}

export type BasePatternId =
  | 'ping_hu'
  | 'peng_peng_hu'
  | 'qi_dui'
  | 'haohua_qi_dui'
  | 'shuang_haohua_qi_dui'
  | 'san_haohua_qi_dui';

export type SpecialPatternId = 'four_hongzhong' | 'di_hu' | 'tian_hu';

export type ExtraPatternId = 'no_hongzhong' | 'gang_shang_kai_hua' | 'qing_yi_se';

export type PatternStatKey =
  | BasePatternId
  | ExtraPatternId
  | SpecialPatternId;

export interface WinEvaluation {
  canWin: boolean;
  winType: 'zimo' | 'qiang_gang';
  usedSpecial: boolean;
  specialPattern: SpecialPatternId | null;
  basePattern: BasePatternId | null;
  extraPatterns: ExtraPatternId[];
  tags: string[];
  rawMultiplier: number;
  finalMultiplier: number;
  capped: boolean;
  hasHongzhong: boolean;
  isFourHongzhong: boolean;
  isQingYiSe: boolean;
  isGangShangKaiHua: boolean;
  isTianHu: boolean;
  isDiHu: boolean;
}

export interface GangScoreRecord {
  id: string;
  type: 'ming_gang' | 'an_gang' | 'bu_gang';
  seatIndex: number;
  fromSeat: number | null;
  tileCode: TileCode;
  deltas: [number, number, number, number];
  cancelled?: boolean;
}

export interface BirdRevealItem {
  tile: Tile;
  isHit: boolean;
}

export interface BirdResult {
  revealedTiles: BirdRevealItem[];
  rawHitCount: number;
  effectiveHitCount: number;
  goldenBirdTriggered: boolean;
}

export interface PlayerMatchStats {
  seatIndex: number;
  totalScore: number;
  winCount: number;
  zimoCount: number;
  qiangGangHuCount: number;
  fourHongzhongWinCount: number;
  noHongzhongWinCount: number;
  patternWinCounts: Record<PatternStatKey, number>;
  mingGangCount: number;
  anGangCount: number;
  buGangCount: number;
  totalBirdHits: number;
  maxRoundScore: number;
  maxRoundMultiplier: number;
}

export interface RoundHistoryEntry {
  roundNumber: number;
  dealer: number;
  nextDealer: number;
  resultType: 'zimo' | 'qiang_gang' | 'draw';
  winners: number[];
  beRobbedSeat: number | null;
  winDetails: Array<{
    seatIndex: number;
    evaluation: WinEvaluation;
    winningTile: Tile;
  }>;
  birdResult: BirdResult | null;
  huDeltas: [number, number, number, number];
  birdDeltas: [number, number, number, number];
  gangDeltas: [number, number, number, number];
  roundDeltas: [number, number, number, number];
  cumulativeAfter: [number, number, number, number];
  gangRecords: GangScoreRecord[];
  durationMs: number;
  dealerDoubleApplied?: boolean;
}

export interface MahjongSettlement extends GameSettlement {
  roundNumber: number;
  totalRounds: number;
  isDraw: boolean;
  resultType: 'zimo' | 'qiang_gang' | 'draw';
  dealer: number;
  nextDealer: number;
  beRobbedSeat: number | null;
  winDetails: Array<{
    seatIndex: number;
    evaluation: WinEvaluation;
    winningTile: Tile;
    handTiles: Tile[];
    melds: Meld[];
  }>;
  birdResult: BirdResult | null;
  huDeltas: [number, number, number, number];
  birdDeltas: [number, number, number, number];
  gangDeltas: [number, number, number, number];
  roundDeltas: [number, number, number, number];
  cumulativeScores: [number, number, number, number];
  gangRecords: GangScoreRecord[];
  matchStats: PlayerMatchStats[];
  roundHistory: RoundHistoryEntry[];
  durationMs: number;
  dealerDoubleApplied?: boolean;
}

export type MahjongAction =
  | { type: 'DISCARD'; tileId: string }
  | { type: 'HU' }
  | { type: 'AN_GANG'; tileCode: TileCode }
  | { type: 'BU_GANG'; tileCode: TileCode }
  | { type: 'CLAIM_PENG' }
  | { type: 'CLAIM_MING_GANG' }
  | { type: 'QIANG_GANG_HU' }
  | { type: 'CLAIM_PASS' }
  | { type: 'TOGGLE_TRUSTEE'; enabled: boolean }
  | { type: 'NEXT_ROUND' };

export interface PendingClaimWindow {
  fromSeat: number;
  tile: Tile;
  eligibleSeats: number[]; // anti-clockwise from fromSeat
  eligibleActions: Record<number, Array<'peng' | 'ming_gang'>>;
  responses: Record<number, 'peng' | 'ming_gang' | 'pass'>;
}

export interface PendingQiangGangWindow {
  gangSeat: number;
  tile: Tile;
  meldIndex: number;
  eligibleSeats: number[]; // anti-clockwise from gangSeat
  responses: Record<number, 'qiang_gang_hu' | 'pass'>;
}

export interface MahjongState {
  seed: number;
  roundNumber: number;
  dealer: number;
  currentTurn: number;
  phase: MahjongPhase;
  drawWall: Tile[];
  birdTiles: Tile[];
  hands: [Tile[], Tile[], Tile[], Tile[]];
  drawnTileIds: [string | null, string | null, string | null, string | null];
  melds: [Meld[], Meld[], Meld[], Meld[]];
  discards: [Tile[], Tile[], Tile[], Tile[]];
  lastDiscard: { seatIndex: number; tile: Tile } | null;
  pendingClaim: PendingClaimWindow | null;
  pendingQiangGang: PendingQiangGangWindow | null;
  passedPengTiles: [TileCode[], TileCode[], TileCode[], TileCode[]];
  turnAfterGangDraw: boolean;
  anyMeldMade: boolean;
  playerDrawCounts: [number, number, number, number];
  playerHasActed: [boolean, boolean, boolean, boolean];
  cumulativeScores: [number, number, number, number];
  roundGangDeltas: [number, number, number, number];
  roundGangRecords: GangScoreRecord[];
  trusteeSeats: [boolean, boolean, boolean, boolean];
  matchStats: PlayerMatchStats[];
  roundHistory: RoundHistoryEntry[];
  lastRoundSettlement: MahjongSettlement | null;
  roundStartTime: number;
  actionCount: number;
}

export interface AvailableActionsView {
  canDiscard: boolean;
  canHu: boolean;
  huPreview: WinEvaluation | null;
  canAnGangCodes: TileCode[];
  canBuGangCodes: TileCode[];
  canPeng: boolean;
  canMingGang: boolean;
  canQiangGangHu: boolean;
  qiangGangPreview: WinEvaluation | null;
  canPass: boolean;
}

export interface MahjongPlayerView {
  mySeat: number;
  phase: MahjongPhase;
  roundNumber: number;
  totalRounds: number;
  dealer: number;
  currentTurn: number;
  wallRemaining: number;
  birdCount: number;
  myHand: Tile[];
  drawnTileId: string | null;
  handCounts: [number, number, number, number];
  melds: [PublicMeld[], PublicMeld[], PublicMeld[], PublicMeld[]];
  discards: [Tile[], Tile[], Tile[], Tile[]];
  lastDiscard: { seatIndex: number; tile: Tile } | null;
  pendingTargetTile: {
    kind: 'discard' | 'bu_gang';
    fromSeat: number;
    tile: Tile;
  } | null;
  passedPengTiles: TileCode[];
  cumulativeScores: [number, number, number, number];
  roundGangDeltas: [number, number, number, number];
  trusteeSeats: [boolean, boolean, boolean, boolean];
  availableActions: AvailableActionsView;
  revealedHands: [Tile[], Tile[], Tile[], Tile[]] | null;
  lastRoundSettlement: MahjongSettlement | null;
  matchStats: PlayerMatchStats[];
  roundHistory: RoundHistoryEntry[];
}
