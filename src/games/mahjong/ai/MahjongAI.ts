import type { MahjongAction, MahjongConfig, MahjongPlayerView, Meld, Tile, TileCode } from '../types';
import { getRankFromCode, getSuitFromCode, HONGZHONG_CODE } from '../engine/deck';
import { getDiscardTingSuggestions, getWaitingTiles } from '../engine/evaluator';

function buildVisibleCounts(view: MahjongPlayerView): number[] {
  const counts = new Array<number>(28).fill(0);
  for (const t of view.myHand) {
    if (t.code >= 0 && t.code < 28) counts[t.code]++;
  }
  for (const seatMelds of view.melds) {
    for (const m of seatMelds) {
      if (m.faceDown || m.tileCode < 0 || m.tileCode >= 28) continue;
      counts[m.tileCode] += m.tiles.length;
    }
  }
  for (const pile of view.discards) {
    for (const t of pile) {
      if (t.code >= 0 && t.code < 28) counts[t.code]++;
    }
  }
  return counts;
}

function toFullMelds(view: MahjongPlayerView, seatIndex: number): Meld[] {
  return view.melds[seatIndex].map((m) => ({
    type: m.type,
    tileCode: m.tileCode,
    tiles: m.tiles,
    fromSeat: m.fromSeat
  }));
}

function countPairs(hand: Tile[]): number {
  const counts = new Map<TileCode, number>();
  for (const t of hand) {
    if (t.code === HONGZHONG_CODE) continue;
    counts.set(t.code, (counts.get(t.code) ?? 0) + 1);
  }
  let pairs = 0;
  for (const c of counts.values()) {
    pairs += Math.floor(c / 2);
  }
  return pairs;
}

function pickBestDiscard(view: MahjongPlayerView, seatIndex: number, config: MahjongConfig): Tile {
  const hand = view.myHand;
  const myMelds = toFullMelds(view, seatIndex);
  const visible = buildVisibleCounts(view);

  // 1. Check if any discard puts us into Ting
  const tingMap = getDiscardTingSuggestions(hand, myMelds, config);
  if (tingMap.size > 0) {
    let bestCode: TileCode | null = null;
    let bestScore = -1;

    for (const [discardCode, waits] of tingMap.entries()) {
      // Avoid discarding Hongzhong when another non-wild discard yields Ting
      const wildPenalty = discardCode === HONGZHONG_CODE ? -1000 : 0;
      let score = wildPenalty;
      for (const w of waits) {
        const totalAvail = w.code === HONGZHONG_CODE ? config.hongzhongCount : 4;
        const left = Math.max(0, totalAvail - visible[w.code]);
        score += left * (w.multiplier + 0.5);
      }
      if (score > bestScore) {
        bestScore = score;
        bestCode = discardCode;
      }
    }

    if (bestCode !== null && bestCode !== HONGZHONG_CODE) {
      const tile = hand.find((t) => t.code === bestCode);
      if (tile) return tile;
    }
  }

  // 2. Otherwise score each non-Hongzhong tile by keep-value, discard the lowest
  const codeCounts = new Array<number>(27).fill(0);
  const suitCounts = { wan: 0, tong: 0, tiao: 0 };
  for (const t of hand) {
    if (t.code >= 0 && t.code < 27) {
      codeCounts[t.code]++;
      const s = getSuitFromCode(t.code);
      if (s !== 'zhong') suitCounts[s]++;
    }
  }

  const dominantSuit =
    suitCounts.wan >= 7
      ? 'wan'
      : suitCounts.tong >= 7
        ? 'tong'
        : suitCounts.tiao >= 7
          ? 'tiao'
          : null;

  let worstTile: Tile | null = null;
  let worstScore = Infinity;

  for (const t of hand) {
    if (t.code === HONGZHONG_CODE) continue;
    const suit = getSuitFromCode(t.code);
    const rank = getRankFromCode(t.code); // 1..9
    const cnt = codeCounts[t.code];

    let keepScore = 0;
    if (cnt >= 3) keepScore += 36;
    else if (cnt === 2) keepScore += 22;

    if (rank >= 2 && codeCounts[t.code - 1] > 0) keepScore += 13;
    if (rank <= 8 && codeCounts[t.code + 1] > 0) keepScore += 13;
    if (rank >= 3 && codeCounts[t.code - 2] > 0) keepScore += 5;
    if (rank <= 7 && codeCounts[t.code + 2] > 0) keepScore += 5;

    // Centrality
    if (rank >= 3 && rank <= 7) keepScore += 4;
    else if (rank === 1 || rank === 9) keepScore -= 3;

    // Encourage QingYiSe when concentrated
    if (dominantSuit && suit !== dominantSuit) {
      keepScore -= 8;
    }

    // Prefer discarding tiles that already appeared more often in discards
    keepScore -= visible[t.code] * 1.5;

    if (keepScore < worstScore) {
      worstScore = keepScore;
      worstTile = t;
    }
  }

  return worstTile ?? hand[hand.length - 1];
}

export function computeMahjongAiAction(
  playerView: MahjongPlayerView,
  seatIndex: number,
  config: MahjongConfig
): MahjongAction | null {
  if (playerView.phase === 'ROUND_END' || playerView.phase === 'MATCH_END') {
    return null;
  }

  const avail = playerView.availableActions;

  // 1. Always take Hu / QiangGangHu immediately
  if (avail.canHu) {
    return { type: 'HU' };
  }
  if (avail.canQiangGangHu) {
    return { type: 'QIANG_GANG_HU' };
  }

  // 2. Claim window response
  if (playerView.phase === 'CLAIM_WINDOW' && avail.canPass) {
    const myMelds = toFullMelds(playerView, seatIndex);
    const pairs = countPairs(playerView.myHand);
    const protectSevenPairs =
      config.enableSevenPairs && myMelds.length === 0 && pairs >= 5;

    if (avail.canMingGang && !protectSevenPairs) {
      return { type: 'CLAIM_MING_GANG' };
    }

    if (avail.canPeng && playerView.pendingTargetTile) {
      if (protectSevenPairs) {
        return { type: 'CLAIM_PASS' };
      }
      // Check if Peng immediately yields Ting
      const targetCode = playerView.pendingTargetTile.tile.code;
      let removed = 0;
      const afterPengHand = playerView.myHand.filter((t) => {
        if (t.code === targetCode && removed < 2) {
          removed++;
          return false;
        }
        return true;
      });
      const fakeMeld: Meld = {
        type: 'peng',
        tileCode: targetCode,
        tiles: [playerView.pendingTargetTile.tile]
      };
      const tingAfterPeng = getDiscardTingSuggestions(
        afterPengHand,
        [...myMelds, fakeMeld],
        config
      );
      if (tingAfterPeng.size > 0) {
        return { type: 'CLAIM_PENG' };
      }

      // If already in Ting, don't break Ting unless Peng also keeps Ting
      const currentlyInTing =
        playerView.myHand.length + myMelds.length * 3 === 13 &&
        getWaitingTiles(playerView.myHand, myMelds, config).length > 0;
      if (currentlyInTing) {
        return { type: 'CLAIM_PASS' };
      }

      return { type: 'CLAIM_PENG' };
    }

    return { type: 'CLAIM_PASS' };
  }

  // QiangGang window: if canQiangGangHu was false, pass
  if (playerView.phase === 'QIANG_GANG_WINDOW' && avail.canPass) {
    return { type: 'CLAIM_PASS' };
  }

  // 3. Active turn
  if (playerView.phase === 'PLAYING_TURN' && playerView.currentTurn === seatIndex) {
    if (avail.canAnGangCodes.length > 0) {
      return { type: 'AN_GANG', tileCode: avail.canAnGangCodes[0] };
    }
    if (avail.canBuGangCodes.length > 0) {
      return { type: 'BU_GANG', tileCode: avail.canBuGangCodes[0] };
    }
    if (avail.canDiscard) {
      const tile = pickBestDiscard(playerView, seatIndex, config);
      return { type: 'DISCARD', tileId: tile.id };
    }
  }

  if (playerView.phase === 'DISCARD_ONLY' && playerView.currentTurn === seatIndex && avail.canDiscard) {
    const tile = pickBestDiscard(playerView, seatIndex, config);
    return { type: 'DISCARD', tileId: tile.id };
  }

  return null;
}
