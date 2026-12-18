import type {
  BasePatternId,
  ExtraPatternId,
  MahjongConfig,
  Meld,
  SpecialPatternId,
  Tile,
  TileCode,
  TileSuit,
  WinEvaluation
} from '../types';
import { getSuitFromCode, HONGZHONG_CODE } from './deck';

export interface WinEvalContext {
  winType: 'zimo' | 'qiang_gang';
  isGangShangKaiHua?: boolean;
  isTianHu?: boolean;
  isDiHu?: boolean;
}

const BASE_LABELS: Record<BasePatternId, string> = {
  ping_hu: '平胡',
  peng_peng_hu: '碰碰胡',
  qi_dui: '七对',
  haohua_qi_dui: '豪华七对',
  shuang_haohua_qi_dui: '双豪华七对',
  san_haohua_qi_dui: '三豪华七对'
};

const SPECIAL_LABELS: Record<SpecialPatternId, string> = {
  four_hongzhong: '四红中',
  di_hu: '地胡',
  tian_hu: '天胡'
};

const EXTRA_LABELS: Record<ExtraPatternId, string> = {
  no_hongzhong: '无红中',
  gang_shang_kai_hua: '杠上开花',
  qing_yi_se: '清一色'
};

// Memoization cache for single-suit 9-rank meld solver
const meldMemo = new Map<string, number>();

/**
 * Returns minimum number of Hongzhong wilds needed to convert a single suit's
 * rank counts (length 9) into valid melds (triplets or sequences).
 */
export function minWildsForSuitMelds(suitCounts: number[]): number {
  let firstIdx = -1;
  for (let i = 0; i < 9; i++) {
    if (suitCounts[i] > 0) {
      firstIdx = i;
      break;
    }
  }
  if (firstIdx === -1) return 0;

  const key = suitCounts.join(',');
  const cached = meldMemo.get(key);
  if (cached !== undefined) return cached;

  let best = 99;
  const i = firstIdx;

  // 1. Triplet [i, i, i] (3 real tiles)
  if (suitCounts[i] >= 3) {
    suitCounts[i] -= 3;
    best = Math.min(best, minWildsForSuitMelds(suitCounts));
    suitCounts[i] += 3;
  }

  // 2. Triplet [i, i, HZ] (2 real tiles + 1 wild)
  if (suitCounts[i] >= 2) {
    suitCounts[i] -= 2;
    best = Math.min(best, 1 + minWildsForSuitMelds(suitCounts));
    suitCounts[i] += 2;
  }

  // 3. Triplet [i, HZ, HZ] or sequence [i-2, i-1, i] (1 real tile + 2 wilds)
  {
    suitCounts[i] -= 1;
    best = Math.min(best, 2 + minWildsForSuitMelds(suitCounts));
    suitCounts[i] += 1;
  }

  // 4. Sequence [i, i+1, i+2]
  if (i <= 6 && (suitCounts[i + 1] > 0 || suitCounts[i + 2] > 0)) {
    const take1 = suitCounts[i + 1] > 0 ? 1 : 0;
    const take2 = suitCounts[i + 2] > 0 ? 1 : 0;
    const cost = 2 - take1 - take2;
    suitCounts[i] -= 1;
    suitCounts[i + 1] -= take1;
    suitCounts[i + 2] -= take2;
    best = Math.min(best, cost + minWildsForSuitMelds(suitCounts));
    suitCounts[i] += 1;
    suitCounts[i + 1] += take1;
    suitCounts[i + 2] += take2;
  }

  // 5. Sequence [i-1(HZ), i, i+1]
  if (i >= 1 && i <= 7 && suitCounts[i + 1] > 0) {
    suitCounts[i] -= 1;
    suitCounts[i + 1] -= 1;
    best = Math.min(best, 1 + minWildsForSuitMelds(suitCounts));
    suitCounts[i] += 1;
    suitCounts[i + 1] += 1;
  }

  if (meldMemo.size < 60000) {
    meldMemo.set(key, best);
  }
  return best;
}

function canFormPingHu(counts: number[], wildCount: number): boolean {
  const wan = counts.slice(0, 9);
  const tong = counts.slice(9, 18);
  const tiao = counts.slice(18, 27);

  const solveRemaining = (remWilds: number): boolean => {
    const needed =
      minWildsForSuitMelds(wan) +
      minWildsForSuitMelds(tong) +
      minWildsForSuitMelds(tiao);
    return needed <= remWilds;
  };

  // Option A: Two Hongzhong as the pair
  if (wildCount >= 2 && solveRemaining(wildCount - 2)) {
    return true;
  }

  // Option B: Pick any normal tile as the pair (using 2 real, or 1 real + 1 wild)
  const suits = [wan, tong, tiao];
  for (let s = 0; s < 3; s++) {
    const suitArr = suits[s];
    for (let r = 0; r < 9; r++) {
      if (suitArr[r] >= 2) {
        suitArr[r] -= 2;
        const ok = solveRemaining(wildCount);
        suitArr[r] += 2;
        if (ok) return true;
      } else if (suitArr[r] === 1 && wildCount >= 1) {
        suitArr[r] -= 1;
        const ok = solveRemaining(wildCount - 1);
        suitArr[r] += 1;
        if (ok) return true;
      }
    }
  }

  return false;
}

function canFormPengPengHu(counts: number[], wildCount: number): boolean {
  // Helper: wilds needed for all counts to become triplets
  const wildsForAllTriplets = (skipCode: number): number => {
    let need = 0;
    for (let code = 0; code < 27; code++) {
      const c = counts[code];
      if (c === 0) continue;
      if (code === skipCode) continue;
      need += (3 - (c % 3)) % 3;
    }
    return need;
  };

  // Option A: Pair of 2 Hongzhong
  if (wildCount >= 2) {
    if (wildsForAllTriplets(-1) <= wildCount - 2) return true;
  }

  // Option B: Pair at normal tile p
  for (let p = 0; p < 27; p++) {
    const c = counts[p];
    if (c === 0) continue;
    const pairWildCost = c >= 2 ? 0 : 1;
    if (pairWildCost > wildCount) continue;
    const remAtP = c >= 2 ? c - 2 : 0;
    const extraAtP = (3 - (remAtP % 3)) % 3;
    const totalNeed = wildsForAllTriplets(p) + extraAtP;
    if (totalNeed <= wildCount - pairWildCost) {
      return true;
    }
  }

  return false;
}

function evaluateSevenPairs(
  counts: number[],
  wildCount: number,
  meldsCount: number,
  handLen: number
): { id: BasePatternId; mult: number } | null {
  if (meldsCount > 0 || handLen !== 14) return null;

  let oddCount = 0;
  let luxuryCount = 0;
  for (let code = 0; code < 27; code++) {
    const c = counts[code];
    if (c % 2 === 1) oddCount++;
    // Only 4 identical physical normal tiles count as luxury
    if (c === 4) luxuryCount++;
  }

  if (wildCount < oddCount) return null;

  if (luxuryCount >= 3) return { id: 'san_haohua_qi_dui', mult: 16 };
  if (luxuryCount === 2) return { id: 'shuang_haohua_qi_dui', mult: 8 };
  if (luxuryCount === 1) return { id: 'haohua_qi_dui', mult: 4 };
  return { id: 'qi_dui', mult: 2 };
}

function checkIsQingYiSe(handTiles: Tile[], melds: Meld[]): boolean {
  let seenSuit: TileSuit | null = null;
  for (const t of handTiles) {
    if (t.code === HONGZHONG_CODE) continue;
    const s = getSuitFromCode(t.code);
    if (seenSuit === null) seenSuit = s;
    else if (seenSuit !== s) return false;
  }
  for (const m of melds) {
    const s = getSuitFromCode(m.tileCode);
    if (s === 'zhong') continue;
    if (seenSuit === null) seenSuit = s;
    else if (seenSuit !== s) return false;
  }
  return seenSuit !== null;
}

/**
 * Evaluates a 14-tile (hand + melds * 3) configuration and returns the highest-scoring
 * legal win interpretation, or null if the hand cannot legally win.
 */
export function evaluateWin(
  handTiles: Tile[],
  melds: Meld[],
  config: MahjongConfig,
  context: WinEvalContext
): WinEvaluation | null {
  if (handTiles.length + melds.length * 3 !== 14) {
    return null;
  }

  const counts = new Array<number>(27).fill(0);
  let wildCount = 0;
  for (const t of handTiles) {
    if (t.code === HONGZHONG_CODE) {
      wildCount++;
    } else if (t.code >= 0 && t.code < 27) {
      counts[t.code]++;
    }
  }

  // 1. Evaluate all valid base patterns and pick highest multiplier
  const baseCandidates: Array<{ id: BasePatternId; mult: number }> = [];

  if (config.enableSevenPairs) {
    const seven = evaluateSevenPairs(counts, wildCount, melds.length, handTiles.length);
    if (seven) baseCandidates.push(seven);
  }

  if (config.enablePengPengHu && canFormPengPengHu(counts, wildCount)) {
    baseCandidates.push({ id: 'peng_peng_hu', mult: 2 });
  }

  if (canFormPingHu(counts, wildCount)) {
    baseCandidates.push({ id: 'ping_hu', mult: 1 });
  }

  baseCandidates.sort((a, b) => b.mult - a.mult);
  const bestBase = baseCandidates[0] ?? null;

  // 2. Evaluate extra patterns (only multiply with base pattern)
  const extraPatterns: ExtraPatternId[] = [];
  let extraMult = 1;

  const hasHongzhong = wildCount > 0;
  if (config.enableNoHongzhongDouble && !hasHongzhong) {
    extraPatterns.push('no_hongzhong');
    extraMult *= 2;
  }

  const isGangShangKaiHua = Boolean(context.isGangShangKaiHua && context.winType === 'zimo');
  if (config.enableGangShangKaiHuaDouble && isGangShangKaiHua) {
    extraPatterns.push('gang_shang_kai_hua');
    extraMult *= 2;
  }

  const isQingYiSe = checkIsQingYiSe(handTiles, melds);
  if (config.enableQingYiSe && isQingYiSe) {
    extraPatterns.push('qing_yi_se');
    extraMult *= 4;
  }

  const normalComboMult = bestBase ? bestBase.mult * extraMult : 0;

  // 3. Evaluate special win patterns (independent from normal combo, pick higher)
  const isFourHongzhong = Boolean(
    config.enableFourHongzhong && context.winType === 'zimo' && wildCount >= 4
  );

  // TianHu / DiHu require a legal win condition (normal structure or 4-Hongzhong)
  const hasAnyLegalWinCondition = bestBase !== null || isFourHongzhong;
  const isTianHu = Boolean(config.enableTianDiHu && context.isTianHu && hasAnyLegalWinCondition);
  const isDiHu = Boolean(config.enableTianDiHu && context.isDiHu && hasAnyLegalWinCondition);

  const specialCandidates: Array<{ id: SpecialPatternId; mult: number }> = [];
  if (isTianHu) specialCandidates.push({ id: 'tian_hu', mult: 8 });
  if (isDiHu) specialCandidates.push({ id: 'di_hu', mult: 4 });
  if (isFourHongzhong) specialCandidates.push({ id: 'four_hongzhong', mult: 4 });
  specialCandidates.sort((a, b) => b.mult - a.mult);
  const bestSpecial = specialCandidates[0] ?? null;

  if (normalComboMult === 0 && !bestSpecial) {
    return null;
  }

  // Pick between special win and normal combo (Rule 7.3: choose higher multiplier; tie keeps normal/special cleanly)
  const useSpecial = bestSpecial !== null && (normalComboMult === 0 || bestSpecial.mult > normalComboMult);
  const rawMultiplier = useSpecial ? bestSpecial!.mult : normalComboMult;
  const finalMultiplier =
    config.maxMultiplier > 0 ? Math.min(rawMultiplier, config.maxMultiplier) : rawMultiplier;

  const tags: string[] = [];
  if (useSpecial && bestSpecial) {
    tags.push(SPECIAL_LABELS[bestSpecial.id]);
  } else if (bestBase) {
    tags.push(BASE_LABELS[bestBase.id]);
    for (const ex of extraPatterns) {
      tags.push(EXTRA_LABELS[ex]);
    }
  }

  return {
    canWin: true,
    winType: context.winType,
    usedSpecial: useSpecial,
    specialPattern: useSpecial ? bestSpecial!.id : null,
    basePattern: useSpecial ? null : bestBase!.id,
    extraPatterns: useSpecial ? [] : extraPatterns,
    tags,
    rawMultiplier,
    finalMultiplier,
    capped: config.maxMultiplier > 0 && rawMultiplier > config.maxMultiplier,
    hasHongzhong,
    isFourHongzhong,
    isQingYiSe,
    isGangShangKaiHua,
    isTianHu,
    isDiHu
  };
}

export interface WaitingTileInfo {
  code: TileCode;
  multiplier: number;
  tags: string[];
}

/**
 * Given a 13-tile (plus melds * 3) waiting hand, returns all tile codes (0..27) that can win.
 */
export function getWaitingTiles(
  hand13: Tile[],
  melds: Meld[],
  config: MahjongConfig
): WaitingTileInfo[] {
  if (hand13.length + melds.length * 3 !== 13) return [];
  const usedCounts = new Array<number>(HONGZHONG_CODE + 1).fill(0);
  for (const t of hand13) {
    if (t.code >= 0 && t.code <= HONGZHONG_CODE) usedCounts[t.code]++;
  }
  for (const m of melds) {
    for (const t of m.tiles) {
      if (t.code >= 0 && t.code <= HONGZHONG_CODE) usedCounts[t.code]++;
    }
  }

  const waits: WaitingTileInfo[] = [];

  for (let code = 0; code <= HONGZHONG_CODE; code++) {
    const maxCopies = code === HONGZHONG_CODE ? config.hongzhongCount : 4;
    if (usedCounts[code] >= maxCopies) continue;
    const suit = getSuitFromCode(code);
    const rank = code === HONGZHONG_CODE ? 0 : (code % 9) + 1;
    const candidate: Tile = { id: `__probe_${code}`, code, suit, rank };
    const evalRes = evaluateWin([...hand13, candidate], melds, config, {
      winType: 'zimo'
    });
    if (evalRes) {
      waits.push({
        code,
        multiplier: evalRes.finalMultiplier,
        tags: evalRes.tags
      });
    }
  }
  return waits;
}

export interface DiscardTingSuggestion {
  discardCode: TileCode;
  waits: WaitingTileInfo[];
}

/**
 * Given a 14-tile (plus melds * 3) hand, checks for each distinct tile in hand
 * whether discarding it puts the player into Ting (waiting), and what tiles it waits on.
 */
export function getDiscardTingSuggestions(
  hand14: Tile[],
  melds: Meld[],
  config: MahjongConfig
): Map<TileCode, WaitingTileInfo[]> {
  const result = new Map<TileCode, WaitingTileInfo[]>();
  if (hand14.length + melds.length * 3 !== 14) return result;

  const seenCodes = new Set<TileCode>();
  for (let i = 0; i < hand14.length; i++) {
    const code = hand14[i].code;
    if (seenCodes.has(code)) continue;
    seenCodes.add(code);

    const remaining = hand14.filter((_, idx) => idx !== i);
    const waits = getWaitingTiles(remaining, melds, config);
    if (waits.length > 0) {
      result.set(code, waits);
    }
  }
  return result;
}
