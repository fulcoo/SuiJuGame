import { getRankPower, isWildCard } from '../engine/deck';
import { getPlayHints } from '../engine/hints';
import { getValidReturnTributeCards, getValidTributeCards } from '../engine/stateMachine';
import { sortHand } from '../engine/sorter';
import type { GuandanAction, GuandanConfig, GuandanPlayerView } from '../types';

/**
 * Pure local rule-based Guandan AI.
 * Strictly receives ONLY GuandanPlayerView (never hidden hands of other players).
 */
export function computeGuandanAiAction(
  view: GuandanPlayerView,
  seatIndex: number,
  config: GuandanConfig
): GuandanAction | null {
  if (view.phase === 'TRIBUTE') {
    const myTask = view.tributeTasks.find((t) => t.fromSeat === seatIndex && !t.hasTributed);
    if (!myTask) return null;
    const candidates = getValidTributeCards(view.myHand, view.levelRank);
    // Prefer non-heart suit or first legal candidate
    const chosen = candidates.find((c) => c.suit !== 'hearts') ?? candidates[0];
    return chosen ? { type: 'TRIBUTE', cardId: chosen.id } : null;
  }

  if (view.phase === 'RETURN_TRIBUTE') {
    const myTask = view.tributeTasks.find((t) => t.toSeat === seatIndex && !t.hasReturned);
    if (!myTask) return null;
    const valid = getValidReturnTributeCards(view.myHand, config);
    // Return a low singleton that is not a wild card or level card
    const counts = new Map<number, number>();
    for (const c of view.myHand) {
      counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
    }
    const sorted = [...valid].sort((a, b) => {
      const ca = counts.get(a.rank) ?? 1;
      const cb = counts.get(b.rank) ?? 1;
      if ((ca === 1 ? 0 : 1) !== (cb === 1 ? 0 : 1)) return (ca === 1 ? 0 : 1) - (cb === 1 ? 0 : 1);
      return getRankPower(a.rank, view.levelRank) - getRankPower(b.rank, view.levelRank);
    });
    return sorted[0] ? { type: 'RETURN_TRIBUTE', cardId: sorted[0].id } : null;
  }

  if (view.phase !== 'PLAYING' || view.currentTurn !== seatIndex) {
    return null;
  }

  const isFreeLead = !view.lastPlay || view.lastPlay.seatIndex === seatIndex;
  const target = isFreeLead ? null : view.lastPlay!.pattern;
  const hints = getPlayHints(view.myHand, target, view.levelRank, config);

  if (isFreeLead) {
    // Prefer playing non-bomb multi-card groups (pairs/triples/straights) or smallest non-wild single
    const sorted = sortHand(view.myHand, 'smart', view.levelRank);
    const nonWildHints = hints.filter(
      (h) => h.pattern.bombPower === 0 && !h.cards.some((c) => isWildCard(c, view.levelRank))
    );
    const multiCard = nonWildHints.find((h) => h.cards.length >= 2);
    if (multiCard) {
      return { type: 'PLAY', cardIds: multiCard.cards.map((c) => c.id), preferredPatternType: multiCard.pattern.type };
    }
    if (nonWildHints.length > 0) {
      return { type: 'PLAY', cardIds: nonWildHints[0].cards.map((c) => c.id) };
    }
    if (hints.length > 0) {
      return { type: 'PLAY', cardIds: hints[0].cards.map((c) => c.id) };
    }
    return sorted[0] ? { type: 'PLAY', cardIds: [sorted[0].id] } : null;
  }

  if (hints.length === 0) {
    return { type: 'PASS' };
  }

  // Team awareness: check if lastPlay belongs to teammate
  const teammateSeat = (seatIndex + 2) % 4;
  const lastSeat = view.lastPlay!.seatIndex;
  const isTeammateLeading = lastSeat === teammateSeat;
  const opponentMinCards = Math.min(
    view.cardCounts[(seatIndex + 1) % 4] || 99,
    view.cardCounts[(seatIndex + 3) % 4] || 99
  );
  const teammateCards = view.cardCounts[teammateSeat];

  if (isTeammateLeading) {
    // Let teammate keep control if they played something >= K, or if teammate has <= 6 cards
    if (
      view.lastPlay!.pattern.bombPower > 0 ||
      view.lastPlay!.pattern.primaryRank >= 13 ||
      teammateCards <= 6
    ) {
      return { type: 'PASS' };
    }
    // Only overtake teammate with small non-bomb if we want to clear small cards & we have plenty left
    const smallNonBomb = hints.find(
      (h) => h.pattern.bombPower === 0 && h.pattern.primaryRank <= 11 && view.myHand.length > 8
    );
    if (smallNonBomb) {
      return { type: 'PLAY', cardIds: smallNonBomb.cards.map((c) => c.id), preferredPatternType: smallNonBomb.pattern.type };
    }
    return { type: 'PASS' };
  }

  // Opponent is leading: prefer smallest non-bomb beat
  const nonBomb = hints.find((h) => h.pattern.bombPower === 0);
  if (nonBomb) {
    return { type: 'PLAY', cardIds: nonBomb.cards.map((c) => c.id), preferredPatternType: nonBomb.pattern.type };
  }

  // Only drop a bomb if opponent is close to winning (<= 6 cards), or we have <= 7 cards left, or target itself was a bomb
  const shouldUseBomb =
    opponentMinCards <= 6 || view.myHand.length <= 7 || view.lastPlay!.pattern.bombPower > 0;
  if (shouldUseBomb && hints[0]) {
    return { type: 'PLAY', cardIds: hints[0].cards.map((c) => c.id), preferredPatternType: hints[0].pattern.type };
  }

  return { type: 'PASS' };
}
