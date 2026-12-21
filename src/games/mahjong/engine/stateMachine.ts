import type { ActionValidationResult } from '@/core/game/types';
import { normalizeMahjongConfig } from '../rules/config';
import type {
  AvailableActionsView,
  BirdResult,
  GangScoreRecord,
  MahjongAction,
  MahjongConfig,
  MahjongPlayerView,
  MahjongSettlement,
  MahjongState,
  Meld,
  PatternStatKey,
  PlayerMatchStats,
  PublicMeld,
  RoundHistoryEntry,
  Tile,
  TileCode,
  WinEvaluation
} from '../types';
import {
  createMahjongDeck,
  createSeededRng,
  HONGZHONG_CODE,
  isBirdHitTile,
  shuffleTiles,
  sortMahjongHand
} from './deck';
import { evaluateWin } from './evaluator';

function createEmptyPatternCounts(): Record<PatternStatKey, number> {
  return {
    ping_hu: 0,
    peng_peng_hu: 0,
    qi_dui: 0,
    haohua_qi_dui: 0,
    shuang_haohua_qi_dui: 0,
    san_haohua_qi_dui: 0,
    no_hongzhong: 0,
    gang_shang_kai_hua: 0,
    qing_yi_se: 0,
    four_hongzhong: 0,
    di_hu: 0,
    tian_hu: 0
  };
}

function createInitialMatchStats(): PlayerMatchStats[] {
  return [0, 1, 2, 3].map((seatIndex) => ({
    seatIndex,
    totalScore: 0,
    winCount: 0,
    zimoCount: 0,
    qiangGangHuCount: 0,
    fourHongzhongWinCount: 0,
    noHongzhongWinCount: 0,
    patternWinCounts: createEmptyPatternCounts(),
    mingGangCount: 0,
    anGangCount: 0,
    buGangCount: 0,
    totalBirdHits: 0,
    maxRoundScore: 0,
    maxRoundMultiplier: 0
  }));
}

function cloneStats(stats: PlayerMatchStats[]): PlayerMatchStats[] {
  return stats.map((s) => ({
    ...s,
    patternWinCounts: { ...s.patternWinCounts }
  }));
}

function dealRoundState(
  roundNumber: number,
  dealer: number,
  seed: number,
  config: MahjongConfig,
  carry: {
    cumulativeScores: [number, number, number, number];
    trusteeSeats: [boolean, boolean, boolean, boolean];
    matchStats: PlayerMatchStats[];
    roundHistory: RoundHistoryEntry[];
  }
): MahjongState {
  const roundSeed = (seed + roundNumber * 9973) >>> 0;
  const shuffled = shuffleTiles(createMahjongDeck(config.hongzhongCount), roundSeed);
  const birdCount = Math.min(config.birdCount, shuffled.length - 53);
  const birdTiles = birdCount > 0 ? shuffled.slice(shuffled.length - birdCount) : [];
  const remaining = shuffled.slice(0, shuffled.length - birdCount);

  const hands: [Tile[], Tile[], Tile[], Tile[]] = [[], [], [], []];
  let cursor = 0;

  // Deal 13 tiles to each player in turn order starting from dealer
  for (let i = 0; i < 52; i++) {
    const seat = (dealer + i) % 4;
    hands[seat].push(remaining[cursor++]);
  }
  // 14th tile for dealer
  const dealerExtra = remaining[cursor++];
  hands[dealer].push(dealerExtra);

  for (let s = 0; s < 4; s++) {
    hands[s] = sortMahjongHand(hands[s]);
  }

  const drawWall = remaining.slice(cursor);

  return {
    seed,
    roundNumber,
    dealer,
    currentTurn: dealer,
    phase: 'PLAYING_TURN',
    drawWall,
    birdTiles,
    hands,
    drawnTileIds: [
      dealer === 0 ? dealerExtra.id : null,
      dealer === 1 ? dealerExtra.id : null,
      dealer === 2 ? dealerExtra.id : null,
      dealer === 3 ? dealerExtra.id : null
    ],
    melds: [[], [], [], []],
    discards: [[], [], [], []],
    lastDiscard: null,
    pendingClaim: null,
    pendingQiangGang: null,
    passedPengTiles: [[], [], [], []],
    turnAfterGangDraw: false,
    anyMeldMade: false,
    playerDrawCounts: [0, 0, 0, 0],
    playerHasActed: [false, false, false, false],
    cumulativeScores: [...carry.cumulativeScores] as [number, number, number, number],
    roundGangDeltas: [0, 0, 0, 0],
    roundGangRecords: [],
    trusteeSeats: [...carry.trusteeSeats] as [boolean, boolean, boolean, boolean],
    matchStats: cloneStats(carry.matchStats),
    roundHistory: [...carry.roundHistory],
    lastRoundSettlement: null,
    roundStartTime: Date.now(),
    actionCount: 0
  };
}

export function createInitialMahjongState(
  rawConfig: MahjongConfig,
  seed = Date.now()
): MahjongState {
  const config = normalizeMahjongConfig(rawConfig);
  const normalizedSeed = (seed >>> 0) || 1;
  const rng = createSeededRng(normalizedSeed);
  const firstDealer = Math.floor(rng() * 4);

  return dealRoundState(1, firstDealer, normalizedSeed, config, {
    cumulativeScores: [0, 0, 0, 0],
    trusteeSeats: [false, false, false, false],
    matchStats: createInitialMatchStats(),
    roundHistory: []
  });
}

function getAnGangCandidates(state: MahjongState, seat: number): TileCode[] {
  if (state.drawWall.length === 0) return [];
  const counts = new Map<TileCode, number>();
  for (const t of state.hands[seat]) {
    if (t.code === HONGZHONG_CODE) continue;
    counts.set(t.code, (counts.get(t.code) ?? 0) + 1);
  }
  const codes: TileCode[] = [];
  for (const [code, cnt] of counts.entries()) {
    if (cnt === 4) codes.push(code);
  }
  return codes.sort((a, b) => a - b);
}

function getBuGangCandidates(state: MahjongState, seat: number): TileCode[] {
  if (state.drawWall.length === 0) return [];
  const pengCodes = new Set(
    state.melds[seat].filter((m) => m.type === 'peng').map((m) => m.tileCode)
  );
  if (pengCodes.size === 0) return [];
  const codes: TileCode[] = [];
  for (const t of state.hands[seat]) {
    if (t.code !== HONGZHONG_CODE && pengCodes.has(t.code) && !codes.includes(t.code)) {
      codes.push(t.code);
    }
  }
  return codes.sort((a, b) => a - b);
}

function evaluateCurrentTurnHu(
  state: MahjongState,
  seat: number,
  config: MahjongConfig
): WinEvaluation | null {
  const isTianHu =
    seat === state.dealer &&
    !state.anyMeldMade &&
    !state.playerHasActed[seat] &&
    state.actionCount === 0;
  const isDiHu =
    seat !== state.dealer &&
    !state.anyMeldMade &&
    state.playerDrawCounts[seat] === 1 &&
    !state.playerHasActed[seat] &&
    !state.turnAfterGangDraw;

  return evaluateWin(state.hands[seat], state.melds[seat], config, {
    winType: 'zimo',
    isGangShangKaiHua: state.turnAfterGangDraw,
    isTianHu,
    isDiHu
  });
}

function evaluateQiangGangHuForSeat(
  state: MahjongState,
  seat: number,
  tile: Tile,
  config: MahjongConfig
): WinEvaluation | null {
  if (!config.enableQiangGangHu) return null;
  if (tile.code === HONGZHONG_CODE) return null;
  return evaluateWin([...state.hands[seat], tile], state.melds[seat], config, {
    winType: 'qiang_gang'
  });
}

function computeAvailableActions(
  state: MahjongState,
  seat: number,
  config: MahjongConfig
): AvailableActionsView {
  if (state.phase === 'PLAYING_TURN' && state.currentTurn === seat) {
    const huPreview = evaluateCurrentTurnHu(state, seat, config);
    return {
      canDiscard: true,
      canHu: Boolean(huPreview),
      huPreview,
      canAnGangCodes: getAnGangCandidates(state, seat),
      canBuGangCodes: getBuGangCandidates(state, seat),
      canPeng: false,
      canMingGang: false,
      canQiangGangHu: false,
      qiangGangPreview: null,
      canPass: false
    };
  }

  if (state.phase === 'DISCARD_ONLY' && state.currentTurn === seat) {
    return {
      canDiscard: true,
      canHu: false,
      huPreview: null,
      canAnGangCodes: [],
      canBuGangCodes: [],
      canPeng: false,
      canMingGang: false,
      canQiangGangHu: false,
      qiangGangPreview: null,
      canPass: false
    };
  }

  if (state.phase === 'CLAIM_WINDOW' && state.pendingClaim) {
    const pending = state.pendingClaim;
    const isEligible = pending.eligibleSeats.includes(seat);
    const hasResponded = pending.responses[seat] !== undefined;
    if (isEligible && !hasResponded) {
      const actions = pending.eligibleActions[seat] ?? [];
      return {
        canDiscard: false,
        canHu: false,
        huPreview: null,
        canAnGangCodes: [],
        canBuGangCodes: [],
        canPeng: actions.includes('peng'),
        canMingGang: actions.includes('ming_gang'),
        canQiangGangHu: false,
        qiangGangPreview: null,
        canPass: true
      };
    }
  }

  if (state.phase === 'QIANG_GANG_WINDOW' && state.pendingQiangGang) {
    const pending = state.pendingQiangGang;
    const isEligible = pending.eligibleSeats.includes(seat);
    const hasResponded = pending.responses[seat] !== undefined;
    if (isEligible && !hasResponded) {
      const preview = evaluateQiangGangHuForSeat(state, seat, pending.tile, config);
      return {
        canDiscard: false,
        canHu: false,
        huPreview: null,
        canAnGangCodes: [],
        canBuGangCodes: [],
        canPeng: false,
        canMingGang: false,
        canQiangGangHu: Boolean(preview),
        qiangGangPreview: preview,
        canPass: true
      };
    }
  }

  return {
    canDiscard: false,
    canHu: false,
    huPreview: null,
    canAnGangCodes: [],
    canBuGangCodes: [],
    canPeng: false,
    canMingGang: false,
    canQiangGangHu: false,
    qiangGangPreview: null,
    canPass: false
  };
}

export function validateMahjongAction(
  state: MahjongState,
  seatIndex: number,
  action: MahjongAction,
  rawConfig: MahjongConfig
): ActionValidationResult {
  if (seatIndex < 0 || seatIndex > 3) {
    return { valid: false, reason: '无效座位号', code: 'INVALID_SEAT' };
  }

  const config = normalizeMahjongConfig(rawConfig);

  if (action.type === 'TOGGLE_TRUSTEE') {
    return { valid: true };
  }

  if (action.type === 'NEXT_ROUND') {
    if (state.phase !== 'ROUND_END') {
      return { valid: false, reason: '当前不是局间休息阶段', code: 'INVALID_PHASE' };
    }
    if (state.roundNumber >= config.totalRounds) {
      return { valid: false, reason: '整场游戏已结束', code: 'MATCH_ENDED' };
    }
    return { valid: true };
  }

  if (state.phase === 'ROUND_END' || state.phase === 'MATCH_END') {
    return { valid: false, reason: '本局已结束', code: 'ROUND_ENDED' };
  }

  const avail = computeAvailableActions(state, seatIndex, config);

  switch (action.type) {
    case 'DISCARD': {
      if (!avail.canDiscard) {
        return { valid: false, reason: '当前不是你的出牌阶段', code: 'NOT_YOUR_TURN' };
      }
      const exists = state.hands[seatIndex].some((t) => t.id === action.tileId);
      if (!exists) {
        return { valid: false, reason: '手牌中不存在该牌', code: 'TILE_NOT_FOUND' };
      }
      return { valid: true };
    }

    case 'HU': {
      if (!avail.canHu) {
        return { valid: false, reason: '当前手牌不满足自摸胡牌条件', code: 'CANNOT_HU' };
      }
      return { valid: true };
    }

    case 'AN_GANG': {
      if (action.tileCode === HONGZHONG_CODE) {
        return { valid: false, reason: '红中不允许杠牌', code: 'CANNOT_GANG_HONGZHONG' };
      }
      if (state.drawWall.length === 0) {
        return { valid: false, reason: '牌墙无余牌，不可再杠', code: 'NO_WALL_TILES' };
      }
      if (!avail.canAnGangCodes.includes(action.tileCode)) {
        return { valid: false, reason: '不满足暗杠条件', code: 'CANNOT_AN_GANG' };
      }
      return { valid: true };
    }

    case 'BU_GANG': {
      if (action.tileCode === HONGZHONG_CODE) {
        return { valid: false, reason: '红中不允许杠牌', code: 'CANNOT_GANG_HONGZHONG' };
      }
      if (state.drawWall.length === 0) {
        return { valid: false, reason: '牌墙无余牌，不可再杠', code: 'NO_WALL_TILES' };
      }
      if (!avail.canBuGangCodes.includes(action.tileCode)) {
        return { valid: false, reason: '不满足补杠条件', code: 'CANNOT_BU_GANG' };
      }
      return { valid: true };
    }

    case 'CLAIM_PENG': {
      if (!avail.canPeng) {
        return { valid: false, reason: '当前不可碰牌（或受过碰限制）', code: 'CANNOT_PENG' };
      }
      return { valid: true };
    }

    case 'CLAIM_MING_GANG': {
      if (!avail.canMingGang) {
        return { valid: false, reason: '当前不可明杠', code: 'CANNOT_MING_GANG' };
      }
      return { valid: true };
    }

    case 'QIANG_GANG_HU': {
      if (!avail.canQiangGangHu) {
        return { valid: false, reason: '当前不可抢杠胡', code: 'CANNOT_QIANG_GANG' };
      }
      return { valid: true };
    }

    case 'CLAIM_PASS': {
      if (!avail.canPass) {
        return { valid: false, reason: '当前无需过牌响应', code: 'CANNOT_PASS' };
      }
      return { valid: true };
    }

    default:
      return { valid: false, reason: '未知操作类型', code: 'UNKNOWN_ACTION' };
  }
}

function evaluateBirds(birdTiles: Tile[], config: MahjongConfig): BirdResult {
  const revealedTiles = birdTiles.map((tile) => ({
    tile: { ...tile },
    isHit: isBirdHitTile(tile.code)
  }));
  const rawHitCount = revealedTiles.filter((b) => b.isHit).length;
  const goldenBirdTriggered =
    config.enableGoldenBird && revealedTiles.length > 0 && rawHitCount === 0;
  const effectiveHitCount = goldenBirdTriggered ? revealedTiles.length : rawHitCount;
  return {
    revealedTiles,
    rawHitCount,
    effectiveHitCount,
    goldenBirdTriggered
  };
}

function recordWinStats(
  stat: PlayerMatchStats,
  evaluation: WinEvaluation,
  roundDelta: number,
  birdHits: number
) {
  stat.winCount += 1;
  if (evaluation.winType === 'zimo') stat.zimoCount += 1;
  else stat.qiangGangHuCount += 1;

  if (evaluation.isFourHongzhong) stat.fourHongzhongWinCount += 1;
  if (!evaluation.hasHongzhong) stat.noHongzhongWinCount += 1;

  if (evaluation.basePattern) {
    stat.patternWinCounts[evaluation.basePattern] += 1;
  }
  for (const ex of evaluation.extraPatterns) {
    stat.patternWinCounts[ex] += 1;
  }
  if (evaluation.specialPattern) {
    stat.patternWinCounts[evaluation.specialPattern] += 1;
  }

  stat.totalBirdHits += birdHits;
  if (roundDelta > stat.maxRoundScore) {
    stat.maxRoundScore = roundDelta;
  }
  if (evaluation.finalMultiplier > stat.maxRoundMultiplier) {
    stat.maxRoundMultiplier = evaluation.finalMultiplier;
  }
}

function computeRankings(scores: [number, number, number, number]) {
  const indexed = scores.map((score, seatIndex) => ({ score, seatIndex }));
  indexed.sort((a, b) => b.score - a.score || a.seatIndex - b.seatIndex);
  return indexed.map((item, idx) => ({
    seatIndex: item.seatIndex,
    rank: idx + 1,
    label: `第${idx + 1}名`
  }));
}

function finalizeWinRound(
  state: MahjongState,
  config: MahjongConfig,
  params: {
    resultType: 'zimo' | 'qiang_gang';
    winners: number[];
    beRobbedSeat: number | null;
    winDetails: Array<{
      seatIndex: number;
      evaluation: WinEvaluation;
      winningTile: Tile;
    }>;
  }
): MahjongState {
  const birdResult = evaluateBirds(state.birdTiles, config);
  const huDeltas: [number, number, number, number] = [0, 0, 0, 0];
  const birdDeltas: [number, number, number, number] = [0, 0, 0, 0];
  const gangDeltas: [number, number, number, number] = [...state.roundGangDeltas] as [
    number,
    number,
    number,
    number
  ];

  const dealerFactor = (winnerSeat: number, loserSeat: number) =>
    config.enableDealerDouble && (winnerSeat === state.dealer || loserSeat === state.dealer) ? 2 : 1;

  if (params.resultType === 'zimo') {
    const detail = params.winDetails[0];
    const winner = detail.seatIndex;
    const perLoserHu = config.baseScore * detail.evaluation.finalMultiplier;
    const perLoserBird = birdResult.effectiveHitCount * config.birdScore;
    for (let s = 0; s < 4; s++) {
      if (s === winner) continue;
      const huPay = perLoserHu * dealerFactor(winner, s);
      huDeltas[s] -= huPay;
      huDeltas[winner] += huPay;
      birdDeltas[s] -= perLoserBird;
      birdDeltas[winner] += perLoserBird;
    }
  } else {
    const robbed = params.beRobbedSeat!;
    for (const detail of params.winDetails) {
      const winner = detail.seatIndex;
      const perLoserHu = config.baseScore * detail.evaluation.finalMultiplier;
      let huTotal = 0;
      for (let s = 0; s < 4; s++) {
        if (s === winner) continue;
        huTotal += perLoserHu * dealerFactor(winner, s);
      }
      const birdTotal = birdResult.effectiveHitCount * config.birdScore * 3;
      huDeltas[winner] += huTotal;
      huDeltas[robbed] -= huTotal;
      birdDeltas[winner] += birdTotal;
      birdDeltas[robbed] -= birdTotal;
    }
  }

  const roundDeltas: [number, number, number, number] = [
    huDeltas[0] + birdDeltas[0] + gangDeltas[0],
    huDeltas[1] + birdDeltas[1] + gangDeltas[1],
    huDeltas[2] + birdDeltas[2] + gangDeltas[2],
    huDeltas[3] + birdDeltas[3] + gangDeltas[3]
  ];

  const cumulativeAfter: [number, number, number, number] = [
    state.cumulativeScores[0] + roundDeltas[0],
    state.cumulativeScores[1] + roundDeltas[1],
    state.cumulativeScores[2] + roundDeltas[2],
    state.cumulativeScores[3] + roundDeltas[3]
  ];

  const nextStats = cloneStats(state.matchStats);
  for (let s = 0; s < 4; s++) {
    nextStats[s].totalScore = cumulativeAfter[s];
  }
  for (const detail of params.winDetails) {
    recordWinStats(
      nextStats[detail.seatIndex],
      detail.evaluation,
      roundDeltas[detail.seatIndex],
      birdResult.effectiveHitCount
    );
  }

  const nextDealer = params.winners[0];
  const durationMs = Math.max(1000, Date.now() - state.roundStartTime);
  const isMatchEnd = state.roundNumber >= config.totalRounds;

  const historyEntry: RoundHistoryEntry = {
    roundNumber: state.roundNumber,
    dealer: state.dealer,
    nextDealer,
    resultType: params.resultType,
    winners: [...params.winners],
    beRobbedSeat: params.beRobbedSeat,
    winDetails: params.winDetails.map((d) => ({ ...d })),
    birdResult,
    huDeltas,
    birdDeltas,
    gangDeltas,
    roundDeltas,
    cumulativeAfter,
    gangRecords: state.roundGangRecords.map((r) => ({ ...r })),
    durationMs,
    dealerDoubleApplied: config.enableDealerDouble
  };
  const roundHistory = [...state.roundHistory, historyEntry];

  const firstDetail = params.winDetails[0];
  const tagSummary = firstDetail.evaluation.tags.join('·');
  const dealerSummary = config.enableDealerDouble
    ? params.winners.includes(state.dealer)
      ? ' · 庄赢×2'
      : ' · 庄付×2'
    : '';
  const birdSummary =
    config.birdCount > 0
      ? birdResult.goldenBirdTriggered
        ? ` · 金鸟全中(${birdResult.effectiveHitCount}鸟)`
        : ` · 中${birdResult.effectiveHitCount}鸟`
      : '';
  const summary =
    params.resultType === 'qiang_gang'
      ? params.winners.length > 1
        ? `座位 ${params.winners.map((w) => w + 1).join('、')} 一杠多响抢杠胡（${tagSummary}）${birdSummary}${dealerSummary}`
        : `座位 ${firstDetail.seatIndex + 1} 抢杠胡（${tagSummary} ×${firstDetail.evaluation.finalMultiplier}）${birdSummary}${dealerSummary}`
      : `座位 ${firstDetail.seatIndex + 1} 自摸胡牌（${tagSummary} ×${firstDetail.evaluation.finalMultiplier}）${birdSummary}${dealerSummary}`;

  const settlement: MahjongSettlement = {
    roundNumber: state.roundNumber,
    totalRounds: config.totalRounds,
    summary,
    winners: [...params.winners],
    rankings: computeRankings(cumulativeAfter),
    roundOverOnly: !isMatchEnd,
    isDraw: false,
    resultType: params.resultType,
    dealer: state.dealer,
    nextDealer,
    beRobbedSeat: params.beRobbedSeat,
    winDetails: params.winDetails.map((d) => ({
      ...d,
      handTiles:
        params.resultType === 'qiang_gang'
          ? sortMahjongHand([...state.hands[d.seatIndex], d.winningTile])
          : [...state.hands[d.seatIndex]],
      melds: state.melds[d.seatIndex].map((m) => ({ ...m, tiles: [...m.tiles] }))
    })),
    birdResult,
    huDeltas,
    birdDeltas,
    gangDeltas,
    roundDeltas,
    cumulativeScores: cumulativeAfter,
    gangRecords: historyEntry.gangRecords,
    matchStats: nextStats,
    roundHistory,
    durationMs,
    dealerDoubleApplied: config.enableDealerDouble
  };

  return {
    ...state,
    phase: isMatchEnd ? 'MATCH_END' : 'ROUND_END',
    pendingClaim: null,
    pendingQiangGang: null,
    cumulativeScores: cumulativeAfter,
    matchStats: nextStats,
    roundHistory,
    lastRoundSettlement: settlement
  };
}

function finalizeDrawRound(state: MahjongState, config: MahjongConfig): MahjongState {
  const huDeltas: [number, number, number, number] = [0, 0, 0, 0];
  const birdDeltas: [number, number, number, number] = [0, 0, 0, 0];
  const gangDeltas: [number, number, number, number] = config.keepGangScoreOnDraw
    ? ([...state.roundGangDeltas] as [number, number, number, number])
    : [0, 0, 0, 0];

  const gangRecords = state.roundGangRecords.map((r) => ({
    ...r,
    cancelled: !config.keepGangScoreOnDraw ? true : r.cancelled
  }));

  const roundDeltas: [number, number, number, number] = [...gangDeltas] as [
    number,
    number,
    number,
    number
  ];

  const cumulativeAfter: [number, number, number, number] = [
    state.cumulativeScores[0] + roundDeltas[0],
    state.cumulativeScores[1] + roundDeltas[1],
    state.cumulativeScores[2] + roundDeltas[2],
    state.cumulativeScores[3] + roundDeltas[3]
  ];

  const nextStats = cloneStats(state.matchStats);
  for (let s = 0; s < 4; s++) {
    nextStats[s].totalScore = cumulativeAfter[s];
    if (roundDeltas[s] > nextStats[s].maxRoundScore) {
      nextStats[s].maxRoundScore = roundDeltas[s];
    }
  }

  const nextDealer = state.dealer; // 流局原庄家连庄
  const durationMs = Math.max(1000, Date.now() - state.roundStartTime);
  const isMatchEnd = state.roundNumber >= config.totalRounds;

  const historyEntry: RoundHistoryEntry = {
    roundNumber: state.roundNumber,
    dealer: state.dealer,
    nextDealer,
    resultType: 'draw',
    winners: [],
    beRobbedSeat: null,
    winDetails: [],
    birdResult: null,
    huDeltas,
    birdDeltas,
    gangDeltas,
    roundDeltas,
    cumulativeAfter,
    gangRecords,
    durationMs,
    dealerDoubleApplied: false
  };
  const roundHistory = [...state.roundHistory, historyEntry];

  const settlement: MahjongSettlement = {
    roundNumber: state.roundNumber,
    totalRounds: config.totalRounds,
    summary: config.keepGangScoreOnDraw
      ? '牌墙耗尽流局（荒庄不荒杠 · 庄家连庄）'
      : '牌墙耗尽流局（庄家连庄）',
    winners: [],
    rankings: computeRankings(cumulativeAfter),
    roundOverOnly: !isMatchEnd,
    isDraw: true,
    resultType: 'draw',
    dealer: state.dealer,
    nextDealer,
    beRobbedSeat: null,
    winDetails: [],
    birdResult: null,
    huDeltas,
    birdDeltas,
    gangDeltas,
    roundDeltas,
    cumulativeScores: cumulativeAfter,
    gangRecords,
    matchStats: nextStats,
    roundHistory,
    durationMs,
    dealerDoubleApplied: false
  };

  return {
    ...state,
    phase: isMatchEnd ? 'MATCH_END' : 'ROUND_END',
    pendingClaim: null,
    pendingQiangGang: null,
    roundGangDeltas: gangDeltas,
    roundGangRecords: gangRecords,
    cumulativeScores: cumulativeAfter,
    matchStats: nextStats,
    roundHistory,
    lastRoundSettlement: settlement
  };
}

function advanceToNextDraw(
  state: MahjongState,
  fromSeat: number,
  config: MahjongConfig,
  events: Array<{ type: string; payload?: unknown }>
): MahjongState {
  if (state.drawWall.length === 0) {
    const ended = finalizeDrawRound(state, config);
    events.push({ type: 'ROUND_ENDED', payload: { resultType: 'draw', roundNumber: state.roundNumber } });
    return ended;
  }

  const nextSeat = (fromSeat + 1) % 4;
  const wall = [...state.drawWall];
  const drawn = wall.shift()!;

  const hands = state.hands.map((h) => [...h]) as [Tile[], Tile[], Tile[], Tile[]];
  hands[nextSeat] = sortMahjongHand([...hands[nextSeat], drawn]);

  const drawnTileIds: [string | null, string | null, string | null, string | null] = [
    null,
    null,
    null,
    null
  ];
  drawnTileIds[nextSeat] = drawn.id;

  const playerDrawCounts = [...state.playerDrawCounts] as [number, number, number, number];
  playerDrawCounts[nextSeat] += 1;

  // Rule 5.7: clearing pass-peng limit when the player draws again
  const passedPengTiles = state.passedPengTiles.map((arr, idx) =>
    idx === nextSeat ? [] : [...arr]
  ) as [TileCode[], TileCode[], TileCode[], TileCode[]];

  return {
    ...state,
    phase: 'PLAYING_TURN',
    currentTurn: nextSeat,
    drawWall: wall,
    hands,
    drawnTileIds,
    pendingClaim: null,
    pendingQiangGang: null,
    passedPengTiles,
    turnAfterGangDraw: false,
    playerDrawCounts
  };
}

function drawReplacementFromTail(
  state: MahjongState,
  seat: number
): { nextWall: Tile[]; hands: [Tile[], Tile[], Tile[], Tile[]]; drawnTileIds: [string | null, string | null, string | null, string | null]; passedPengTiles: [TileCode[], TileCode[], TileCode[], TileCode[]] } {
  const wall = [...state.drawWall];
  const drawn = wall.pop()!;
  const hands = state.hands.map((h) => [...h]) as [Tile[], Tile[], Tile[], Tile[]];
  hands[seat] = sortMahjongHand([...hands[seat], drawn]);
  const drawnTileIds: [string | null, string | null, string | null, string | null] = [
    null,
    null,
    null,
    null
  ];
  drawnTileIds[seat] = drawn.id;

  const passedPengTiles = state.passedPengTiles.map((arr, idx) =>
    idx === seat ? [] : [...arr]
  ) as [TileCode[], TileCode[], TileCode[], TileCode[]];

  return { nextWall: wall, hands, drawnTileIds, passedPengTiles };
}

function recordGangScore(
  state: MahjongState,
  type: 'ming_gang' | 'an_gang' | 'bu_gang',
  seat: number,
  fromSeat: number | null,
  tileCode: TileCode
): {
  roundGangDeltas: [number, number, number, number];
  roundGangRecords: GangScoreRecord[];
  matchStats: PlayerMatchStats[];
} {
  const deltas: [number, number, number, number] = [0, 0, 0, 0];
  if (type === 'ming_gang' && fromSeat !== null) {
    deltas[seat] += 3;
    deltas[fromSeat] -= 3;
  } else if (type === 'an_gang') {
    for (let s = 0; s < 4; s++) {
      if (s === seat) deltas[s] += 6;
      else deltas[s] -= 2;
    }
  } else if (type === 'bu_gang') {
    for (let s = 0; s < 4; s++) {
      if (s === seat) deltas[s] += 3;
      else deltas[s] -= 1;
    }
  }

  const roundGangDeltas: [number, number, number, number] = [
    state.roundGangDeltas[0] + deltas[0],
    state.roundGangDeltas[1] + deltas[1],
    state.roundGangDeltas[2] + deltas[2],
    state.roundGangDeltas[3] + deltas[3]
  ];

  const rec: GangScoreRecord = {
    id: `gang_${state.roundNumber}_${state.roundGangRecords.length + 1}`,
    type,
    seatIndex: seat,
    fromSeat,
    tileCode,
    deltas
  };

  const matchStats = cloneStats(state.matchStats);
  if (type === 'ming_gang') matchStats[seat].mingGangCount += 1;
  else if (type === 'an_gang') matchStats[seat].anGangCount += 1;
  else matchStats[seat].buGangCount += 1;

  return {
    roundGangDeltas,
    roundGangRecords: [...state.roundGangRecords, rec],
    matchStats
  };
}

function finalizeBuGang(
  state: MahjongState,
  gangSeat: number,
  fourthTile: Tile,
  meldIndex: number,
  events: Array<{ type: string; payload?: unknown }>
): MahjongState {
  const melds = state.melds.map((arr) => arr.map((m) => ({ ...m, tiles: [...m.tiles] }))) as [
    Meld[],
    Meld[],
    Meld[],
    Meld[]
  ];
  const targetMeld = melds[gangSeat][meldIndex];
  melds[gangSeat][meldIndex] = {
    ...targetMeld,
    type: 'bu_gang',
    tiles: [...targetMeld.tiles, fourthTile]
  };

  const scored = recordGangScore(state, 'bu_gang', gangSeat, null, fourthTile.code);
  const { nextWall, hands, drawnTileIds, passedPengTiles } = drawReplacementFromTail(state, gangSeat);
  const playerHasActed = [...state.playerHasActed] as [boolean, boolean, boolean, boolean];
  playerHasActed[gangSeat] = true;

  events.push({
    type: 'GANG_PERFORMED',
    payload: { seatIndex: gangSeat, gangType: 'bu_gang', tileCode: fourthTile.code }
  });

  return {
    ...state,
    phase: 'PLAYING_TURN',
    currentTurn: gangSeat,
    drawWall: nextWall,
    hands,
    drawnTileIds,
    melds,
    pendingQiangGang: null,
    passedPengTiles,
    turnAfterGangDraw: true,
    anyMeldMade: true,
    playerHasActed,
    roundGangDeltas: scored.roundGangDeltas,
    roundGangRecords: scored.roundGangRecords,
    matchStats: scored.matchStats
  };
}

function resolveDiscardAfterPlay(
  state: MahjongState,
  seatIndex: number,
  discardedTile: Tile,
  config: MahjongConfig,
  events: Array<{ type: string; payload?: unknown }>
): MahjongState {
  events.push({
    type: 'TILE_DISCARDED',
    payload: { seatIndex, tile: discardedTile }
  });

  // Rule 3.2: Discarded Hongzhong cannot be claimed by anyone
  if (discardedTile.code === HONGZHONG_CODE) {
    return advanceToNextDraw(state, seatIndex, config, events);
  }

  const eligibleSeats: number[] = [];
  const eligibleActions: Record<number, Array<'peng' | 'ming_gang'>> = {};

  for (let offset = 1; offset <= 3; offset++) {
    const other = (seatIndex + offset) % 4;
    const count = state.hands[other].filter((t) => t.code === discardedTile.code).length;
    const acts: Array<'peng' | 'ming_gang'> = [];
    if (count >= 3 && state.drawWall.length > 0) {
      acts.push('ming_gang');
    }
    const blockedByPassPeng =
      config.enablePassPengLimit && state.passedPengTiles[other].includes(discardedTile.code);
    if (count >= 2 && !blockedByPassPeng) {
      acts.push('peng');
    }
    if (acts.length > 0) {
      eligibleSeats.push(other);
      eligibleActions[other] = acts;
    }
  }

  if (eligibleSeats.length === 0) {
    return advanceToNextDraw(state, seatIndex, config, events);
  }

  return {
    ...state,
    phase: 'CLAIM_WINDOW',
    pendingClaim: {
      fromSeat: seatIndex,
      tile: discardedTile,
      eligibleSeats,
      eligibleActions,
      responses: {}
    }
  };
}

function tryResolveClaimWindow(
  state: MahjongState,
  config: MahjongConfig,
  events: Array<{ type: string; payload?: unknown }>
): MahjongState {
  const pending = state.pendingClaim;
  if (!pending) return state;

  const allResponded = pending.eligibleSeats.every((s) => pending.responses[s] !== undefined);
  // Since Priority is MingGang > Peng and anti-clockwise from fromSeat,
  // if the earliest seat with MingGang picked MingGang, or all responded, resolve.
  let chosenSeat: number | null = null;
  let chosenType: 'ming_gang' | 'peng' | null = null;

  // Priority 1: ming_gang
  for (const s of pending.eligibleSeats) {
    if (pending.responses[s] === 'ming_gang') {
      chosenSeat = s;
      chosenType = 'ming_gang';
      break;
    }
  }
  // Priority 2: peng (only if all potential ming_gang seats have responded without ming_gang)
  if (chosenSeat === null) {
    const anyPendingMingGang = pending.eligibleSeats.some(
      (s) =>
        pending.eligibleActions[s]?.includes('ming_gang') &&
        pending.responses[s] === undefined
    );
    if (!anyPendingMingGang) {
      for (const s of pending.eligibleSeats) {
        if (pending.responses[s] === 'peng') {
          chosenSeat = s;
          chosenType = 'peng';
          break;
        }
      }
    }
  }

  if (chosenSeat === null && !allResponded) {
    return state;
  }

  if (chosenSeat === null || chosenType === null) {
    // Everyone passed -> advance to next draw from fromSeat
    return advanceToNextDraw(state, pending.fromSeat, config, events);
  }

  // Remove the claimed tile from fromSeat's discard pile
  const discards = state.discards.map((d) => [...d]) as [Tile[], Tile[], Tile[], Tile[]];
  const fromPile = discards[pending.fromSeat];
  const idx = fromPile.findIndex((t) => t.id === pending.tile.id);
  if (idx !== -1) fromPile.splice(idx, 1);

  const hands = state.hands.map((h) => [...h]) as [Tile[], Tile[], Tile[], Tile[]];
  const needCount = chosenType === 'ming_gang' ? 3 : 2;
  const taken: Tile[] = [];
  const remainingHand: Tile[] = [];
  for (const t of hands[chosenSeat]) {
    if (t.code === pending.tile.code && taken.length < needCount) {
      taken.push(t);
    } else {
      remainingHand.push(t);
    }
  }
  hands[chosenSeat] = sortMahjongHand(remainingHand);

  const melds = state.melds.map((arr) => arr.map((m) => ({ ...m, tiles: [...m.tiles] }))) as [
    Meld[],
    Meld[],
    Meld[],
    Meld[]
  ];
  melds[chosenSeat].push({
    type: chosenType,
    tileCode: pending.tile.code,
    tiles: [...taken, pending.tile],
    fromSeat: pending.fromSeat
  });

  const playerHasActed = [...state.playerHasActed] as [boolean, boolean, boolean, boolean];
  playerHasActed[chosenSeat] = true;

  if (chosenType === 'ming_gang') {
    const baseState: MahjongState = {
      ...state,
      hands,
      melds,
      discards,
      lastDiscard: null,
      pendingClaim: null,
      anyMeldMade: true,
      playerHasActed
    };
    const scored = recordGangScore(baseState, 'ming_gang', chosenSeat, pending.fromSeat, pending.tile.code);
    const { nextWall, hands: drawnHands, drawnTileIds, passedPengTiles } = drawReplacementFromTail(
      baseState,
      chosenSeat
    );
    events.push({
      type: 'GANG_PERFORMED',
      payload: {
        seatIndex: chosenSeat,
        gangType: 'ming_gang',
        fromSeat: pending.fromSeat,
        tileCode: pending.tile.code
      }
    });
    return {
      ...baseState,
      phase: 'PLAYING_TURN',
      currentTurn: chosenSeat,
      drawWall: nextWall,
      hands: drawnHands,
      drawnTileIds,
      passedPengTiles,
      turnAfterGangDraw: true,
      roundGangDeltas: scored.roundGangDeltas,
      roundGangRecords: scored.roundGangRecords,
      matchStats: scored.matchStats
    };
  }

  // CLAIM_PENG -> DISCARD_ONLY
  events.push({
    type: 'PENG_PERFORMED',
    payload: { seatIndex: chosenSeat, fromSeat: pending.fromSeat, tileCode: pending.tile.code }
  });
  return {
    ...state,
    phase: 'DISCARD_ONLY',
    currentTurn: chosenSeat,
    hands,
    drawnTileIds: [null, null, null, null],
    melds,
    discards,
    lastDiscard: null,
    pendingClaim: null,
    turnAfterGangDraw: false,
    anyMeldMade: true,
    playerHasActed
  };
}

function tryResolveQiangGangWindow(
  state: MahjongState,
  config: MahjongConfig,
  events: Array<{ type: string; payload?: unknown }>
): MahjongState {
  const pending = state.pendingQiangGang;
  if (!pending) return state;

  if (!config.enableMultiQiangGangHu) {
    // Check in anti-clockwise priority order: if earliest non-passed seat chose qiang_gang_hu, resolve immediately
    let blockedByEarlierPending = false;
    for (const s of pending.eligibleSeats) {
      const resp = pending.responses[s];
      if (resp === 'qiang_gang_hu') {
        if (!blockedByEarlierPending) {
          const ev = evaluateQiangGangHuForSeat(state, s, pending.tile, config)!;
          events.push({
            type: 'HU_WIN',
            payload: { resultType: 'qiang_gang', winners: [s], beRobbedSeat: pending.gangSeat }
          });
          events.push({
            type: 'ROUND_ENDED',
            payload: { resultType: 'qiang_gang', roundNumber: state.roundNumber, winners: [s] }
          });
          return finalizeWinRound(state, config, {
            resultType: 'qiang_gang',
            winners: [s],
            beRobbedSeat: pending.gangSeat,
            winDetails: [{ seatIndex: s, evaluation: ev, winningTile: pending.tile }]
          });
        }
        break;
      }
      if (resp === undefined) {
        blockedByEarlierPending = true;
      }
    }
  }

  const allResponded = pending.eligibleSeats.every((s) => pending.responses[s] !== undefined);
  if (!allResponded) {
    return state;
  }

  const winners = pending.eligibleSeats.filter((s) => pending.responses[s] === 'qiang_gang_hu');
  if (winners.length > 0) {
    const winDetails = winners.map((s) => ({
      seatIndex: s,
      evaluation: evaluateQiangGangHuForSeat(state, s, pending.tile, config)!,
      winningTile: pending.tile
    }));
    events.push({
      type: 'HU_WIN',
      payload: { resultType: 'qiang_gang', winners, beRobbedSeat: pending.gangSeat }
    });
    events.push({
      type: 'ROUND_ENDED',
      payload: { resultType: 'qiang_gang', roundNumber: state.roundNumber, winners }
    });
    return finalizeWinRound(state, config, {
      resultType: 'qiang_gang',
      winners,
      beRobbedSeat: pending.gangSeat,
      winDetails
    });
  }

  // Everyone passed -> finalize the bu_gang
  return finalizeBuGang(state, pending.gangSeat, pending.tile, pending.meldIndex, events);
}

export function applyMahjongAction(
  state: MahjongState,
  seatIndex: number,
  action: MahjongAction,
  rawConfig: MahjongConfig
): {
  nextState: MahjongState;
  events?: Array<{ type: string; payload?: unknown }>;
} {
  const config = normalizeMahjongConfig(rawConfig);
  const events: Array<{ type: string; payload?: unknown }> = [];

  if (action.type === 'TOGGLE_TRUSTEE') {
    const trusteeSeats = [...state.trusteeSeats] as [boolean, boolean, boolean, boolean];
    trusteeSeats[seatIndex] = Boolean(action.enabled);
    return { nextState: { ...state, trusteeSeats } };
  }

  if (action.type === 'NEXT_ROUND') {
    const nextDealer = state.lastRoundSettlement?.nextDealer ?? state.dealer;
    const nextRound = dealRoundState(state.roundNumber + 1, nextDealer, state.seed, config, {
      cumulativeScores: state.cumulativeScores,
      trusteeSeats: state.trusteeSeats,
      matchStats: state.matchStats,
      roundHistory: state.roundHistory
    });
    events.push({
      type: 'ROUND_STARTED',
      payload: { roundNumber: nextRound.roundNumber, dealer: nextDealer }
    });
    return { nextState: nextRound, events };
  }

  if (action.type === 'HU') {
    const ev = evaluateCurrentTurnHu(state, seatIndex, config)!;
    const winningTile =
      state.hands[seatIndex].find((t) => t.id === state.drawnTileIds[seatIndex]) ??
      state.hands[seatIndex][state.hands[seatIndex].length - 1];
    events.push({
      type: 'HU_WIN',
      payload: { resultType: 'zimo', winners: [seatIndex], tags: ev.tags, multiplier: ev.finalMultiplier }
    });
    events.push({
      type: 'ROUND_ENDED',
      payload: { resultType: 'zimo', roundNumber: state.roundNumber, winners: [seatIndex] }
    });
    const ended = finalizeWinRound(
      { ...state, actionCount: state.actionCount + 1 },
      config,
      {
        resultType: 'zimo',
        winners: [seatIndex],
        beRobbedSeat: null,
        winDetails: [{ seatIndex, evaluation: ev, winningTile }]
      }
    );
    return { nextState: ended, events };
  }

  if (action.type === 'AN_GANG') {
    const hands = state.hands.map((h) => [...h]) as [Tile[], Tile[], Tile[], Tile[]];
    const gangTiles: Tile[] = [];
    const kept: Tile[] = [];
    for (const t of hands[seatIndex]) {
      if (t.code === action.tileCode && gangTiles.length < 4) gangTiles.push(t);
      else kept.push(t);
    }
    hands[seatIndex] = sortMahjongHand(kept);

    const melds = state.melds.map((arr) => arr.map((m) => ({ ...m, tiles: [...m.tiles] }))) as [
      Meld[],
      Meld[],
      Meld[],
      Meld[]
    ];
    melds[seatIndex].push({
      type: 'an_gang',
      tileCode: action.tileCode,
      tiles: gangTiles
    });

    const playerHasActed = [...state.playerHasActed] as [boolean, boolean, boolean, boolean];
    playerHasActed[seatIndex] = true;

    const baseState: MahjongState = {
      ...state,
      hands,
      melds,
      anyMeldMade: true,
      playerHasActed,
      actionCount: state.actionCount + 1
    };
    const scored = recordGangScore(baseState, 'an_gang', seatIndex, null, action.tileCode);
    const { nextWall, hands: drawnHands, drawnTileIds, passedPengTiles } = drawReplacementFromTail(
      baseState,
      seatIndex
    );

    events.push({
      type: 'GANG_PERFORMED',
      payload: { seatIndex, gangType: 'an_gang' }
    });

    return {
      nextState: {
        ...baseState,
        phase: 'PLAYING_TURN',
        currentTurn: seatIndex,
        drawWall: nextWall,
        hands: drawnHands,
        drawnTileIds,
        passedPengTiles,
        turnAfterGangDraw: true,
        roundGangDeltas: scored.roundGangDeltas,
        roundGangRecords: scored.roundGangRecords,
        matchStats: scored.matchStats
      },
      events
    };
  }

  if (action.type === 'BU_GANG') {
    const hands = state.hands.map((h) => [...h]) as [Tile[], Tile[], Tile[], Tile[]];
    const tileIdx = hands[seatIndex].findIndex((t) => t.code === action.tileCode);
    const fourthTile = hands[seatIndex].splice(tileIdx, 1)[0];
    hands[seatIndex] = sortMahjongHand(hands[seatIndex]);

    const meldIndex = state.melds[seatIndex].findIndex(
      (m) => m.type === 'peng' && m.tileCode === action.tileCode
    );
    const playerHasActed = [...state.playerHasActed] as [boolean, boolean, boolean, boolean];
    playerHasActed[seatIndex] = true;

    const baseState: MahjongState = {
      ...state,
      hands,
      drawnTileIds: [null, null, null, null],
      playerHasActed,
      actionCount: state.actionCount + 1
    };

    // Check QiangGangHu eligibility in anti-clockwise order
    const eligibleSeats: number[] = [];
    if (config.enableQiangGangHu) {
      for (let offset = 1; offset <= 3; offset++) {
        const other = (seatIndex + offset) % 4;
        if (evaluateQiangGangHuForSeat(baseState, other, fourthTile, config)) {
          eligibleSeats.push(other);
        }
      }
    }

    if (eligibleSeats.length > 0) {
      events.push({
        type: 'QIANG_GANG_OPPORTUNITY',
        payload: { gangSeat: seatIndex, tile: fourthTile }
      });
      return {
        nextState: {
          ...baseState,
          phase: 'QIANG_GANG_WINDOW',
          pendingQiangGang: {
            gangSeat: seatIndex,
            tile: fourthTile,
            meldIndex,
            eligibleSeats,
            responses: {}
          }
        },
        events
      };
    }

    return {
      nextState: finalizeBuGang(baseState, seatIndex, fourthTile, meldIndex, events),
      events
    };
  }

  if (action.type === 'DISCARD') {
    const hands = state.hands.map((h) => [...h]) as [Tile[], Tile[], Tile[], Tile[]];
    const idx = hands[seatIndex].findIndex((t) => t.id === action.tileId);
    const tile = hands[seatIndex].splice(idx, 1)[0];
    hands[seatIndex] = sortMahjongHand(hands[seatIndex]);

    const discards = state.discards.map((d) => [...d]) as [Tile[], Tile[], Tile[], Tile[]];
    discards[seatIndex].push(tile);

    const playerHasActed = [...state.playerHasActed] as [boolean, boolean, boolean, boolean];
    playerHasActed[seatIndex] = true;

    const nextState: MahjongState = {
      ...state,
      hands,
      drawnTileIds: [null, null, null, null],
      discards,
      lastDiscard: { seatIndex, tile },
      turnAfterGangDraw: false,
      playerHasActed,
      actionCount: state.actionCount + 1
    };

    return {
      nextState: resolveDiscardAfterPlay(nextState, seatIndex, tile, config, events),
      events
    };
  }

  if (action.type === 'CLAIM_PENG' || action.type === 'CLAIM_MING_GANG' || action.type === 'CLAIM_PASS') {
    if (state.phase === 'CLAIM_WINDOW' && state.pendingClaim) {
      const pending = state.pendingClaim;
      const respValue =
        action.type === 'CLAIM_PENG'
          ? 'peng'
          : action.type === 'CLAIM_MING_GANG'
            ? 'ming_gang'
            : 'pass';

      const passedPengTiles = state.passedPengTiles.map((arr) => [...arr]) as [
        TileCode[],
        TileCode[],
        TileCode[],
        TileCode[]
      ];
      if (
        respValue === 'pass' &&
        config.enablePassPengLimit &&
        pending.eligibleActions[seatIndex]?.includes('peng') &&
        !passedPengTiles[seatIndex].includes(pending.tile.code)
      ) {
        passedPengTiles[seatIndex].push(pending.tile.code);
      }

      const updated: MahjongState = {
        ...state,
        passedPengTiles,
        actionCount: state.actionCount + 1,
        pendingClaim: {
          ...pending,
          responses: { ...pending.responses, [seatIndex]: respValue }
        }
      };
      return {
        nextState: tryResolveClaimWindow(updated, config, events),
        events
      };
    }

    if (state.phase === 'QIANG_GANG_WINDOW' && state.pendingQiangGang && action.type === 'CLAIM_PASS') {
      const pending = state.pendingQiangGang;
      const updated: MahjongState = {
        ...state,
        actionCount: state.actionCount + 1,
        pendingQiangGang: {
          ...pending,
          responses: { ...pending.responses, [seatIndex]: 'pass' }
        }
      };
      return {
        nextState: tryResolveQiangGangWindow(updated, config, events),
        events
      };
    }
  }

  if (action.type === 'QIANG_GANG_HU' && state.phase === 'QIANG_GANG_WINDOW' && state.pendingQiangGang) {
    const pending = state.pendingQiangGang;
    const updated: MahjongState = {
      ...state,
      actionCount: state.actionCount + 1,
      pendingQiangGang: {
        ...pending,
        responses: { ...pending.responses, [seatIndex]: 'qiang_gang_hu' }
      }
    };
    return {
      nextState: tryResolveQiangGangWindow(updated, config, events),
      events
    };
  }

  return { nextState: state, events };
}

/**
 * Produces a strictly isolated per-seat player view.
 * NEVER exposes opponents' hidden hand tiles, drawWall tiles, or unrevealed birdTiles.
 */
export function buildMahjongPlayerView(
  state: MahjongState,
  seatIndex: number,
  rawConfig: MahjongConfig
): MahjongPlayerView {
  const config = normalizeMahjongConfig(rawConfig);
  const isEnded = state.phase === 'ROUND_END' || state.phase === 'MATCH_END';

  const melds = state.melds.map((seatMelds, idx) =>
    seatMelds.map((m): PublicMeld => {
      const hideTiles = m.type === 'an_gang' && idx !== seatIndex && !isEnded;
      return {
        type: m.type,
        tileCode: hideTiles ? -1 : m.tileCode,
        tiles: hideTiles ? [] : m.tiles.map((t) => ({ ...t })),
        fromSeat: m.fromSeat,
        faceDown: hideTiles
      };
    })
  ) as [PublicMeld[], PublicMeld[], PublicMeld[], PublicMeld[]];

  const pendingTargetTile =
    state.phase === 'CLAIM_WINDOW' && state.pendingClaim
      ? {
          kind: 'discard' as const,
          fromSeat: state.pendingClaim.fromSeat,
          tile: { ...state.pendingClaim.tile }
        }
      : state.phase === 'QIANG_GANG_WINDOW' && state.pendingQiangGang
        ? {
            kind: 'bu_gang' as const,
            fromSeat: state.pendingQiangGang.gangSeat,
            tile: { ...state.pendingQiangGang.tile }
          }
        : null;

  return {
    mySeat: seatIndex,
    phase: state.phase,
    roundNumber: state.roundNumber,
    totalRounds: config.totalRounds,
    dealer: state.dealer,
    currentTurn: state.currentTurn,
    wallRemaining: state.drawWall.length,
    birdCount: config.birdCount,
    myHand: (state.hands[seatIndex] ?? []).map((t) => ({ ...t })),
    drawnTileId: state.currentTurn === seatIndex ? (state.drawnTileIds[seatIndex] ?? null) : null,
    handCounts: [
      state.hands[0].length,
      state.hands[1].length,
      state.hands[2].length,
      state.hands[3].length
    ],
    melds,
    discards: state.discards.map((d) => d.map((t) => ({ ...t }))) as [
      Tile[],
      Tile[],
      Tile[],
      Tile[]
    ],
    lastDiscard: state.lastDiscard
      ? { seatIndex: state.lastDiscard.seatIndex, tile: { ...state.lastDiscard.tile } }
      : null,
    pendingTargetTile,
    passedPengTiles: [...(state.passedPengTiles[seatIndex] ?? [])],
    cumulativeScores: [...state.cumulativeScores] as [number, number, number, number],
    roundGangDeltas: [...state.roundGangDeltas] as [number, number, number, number],
    trusteeSeats: [...state.trusteeSeats] as [boolean, boolean, boolean, boolean],
    availableActions: computeAvailableActions(state, seatIndex, config),
    revealedHands: isEnded
      ? (state.hands.map((h) => h.map((t) => ({ ...t }))) as [Tile[], Tile[], Tile[], Tile[]])
      : null,
    lastRoundSettlement: state.lastRoundSettlement,
    matchStats: cloneStats(state.matchStats),
    roundHistory: [...state.roundHistory]
  };
}

export function buildMahjongSettlement(
  state: MahjongState,
  rawConfig: MahjongConfig
): MahjongSettlement {
  if (state.lastRoundSettlement) return state.lastRoundSettlement;
  const config = normalizeMahjongConfig(rawConfig);
  return {
    roundNumber: state.roundNumber,
    totalRounds: config.totalRounds,
    summary: '对局进行中',
    winners: [],
    rankings: computeRankings(state.cumulativeScores),
    roundOverOnly: true,
    isDraw: false,
    resultType: 'draw',
    dealer: state.dealer,
    nextDealer: state.dealer,
    beRobbedSeat: null,
    winDetails: [],
    birdResult: null,
    huDeltas: [0, 0, 0, 0],
    birdDeltas: [0, 0, 0, 0],
    gangDeltas: [...state.roundGangDeltas] as [number, number, number, number],
    roundDeltas: [...state.roundGangDeltas] as [number, number, number, number],
    cumulativeScores: [...state.cumulativeScores] as [number, number, number, number],
    gangRecords: [...state.roundGangRecords],
    matchStats: cloneStats(state.matchStats),
    roundHistory: [...state.roundHistory],
    durationMs: 0,
    dealerDoubleApplied: false
  };
}
