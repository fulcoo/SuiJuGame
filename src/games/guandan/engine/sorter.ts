import { getRankPower, isWildCard } from './deck';
import type { Card, LevelRank, Suit } from '../types';

export type SortMode = 'smart' | 'rank' | 'suit' | 'pattern';

const SUIT_ORDER: Record<Suit, number> = {
  joker: 5,
  spades: 4,
  hearts: 3,
  clubs: 2,
  diamonds: 1
};

export function compareCardsByRank(a: Card, b: Card, levelRank: LevelRank): number {
  const wa = isWildCard(a, levelRank) ? 1 : 0;
  const wb = isWildCard(b, levelRank) ? 1 : 0;
  if (wa !== wb) return wb - wa;

  const pa = getRankPower(a.rank, levelRank);
  const pb = getRankPower(b.rank, levelRank);
  if (pa !== pb) return pb - pa;

  if (SUIT_ORDER[a.suit] !== SUIT_ORDER[b.suit]) {
    return SUIT_ORDER[b.suit] - SUIT_ORDER[a.suit];
  }
  return a.deckIndex - b.deckIndex;
}

export function sortHand(cards: Card[], mode: SortMode, levelRank: LevelRank): Card[] {
  const copy = [...cards];
  if (mode === 'rank') {
    return copy.sort((a, b) => compareCardsByRank(a, b, levelRank));
  }

  if (mode === 'suit') {
    return copy.sort((a, b) => {
      if (SUIT_ORDER[a.suit] !== SUIT_ORDER[b.suit]) {
        return SUIT_ORDER[b.suit] - SUIT_ORDER[a.suit];
      }
      return compareCardsByRank(a, b, levelRank);
    });
  }

  // smart or pattern: group same rank counts (bombs first in smart/pattern, wilds at front)
  const counts = new Map<number, number>();
  for (const c of copy) {
    if (!isWildCard(c, levelRank)) {
      counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
    }
  }

  return copy.sort((a, b) => {
    const wa = isWildCard(a, levelRank) ? 1 : 0;
    const wb = isWildCard(b, levelRank) ? 1 : 0;
    if (wa !== wb) return wb - wa;

    const ca = counts.get(a.rank) ?? 1;
    const cb = counts.get(b.rank) ?? 1;

    if (mode === 'pattern') {
      const aBomb = ca >= 4 ? ca : 0;
      const bBomb = cb >= 4 ? cb : 0;
      if (aBomb !== bBomb) return bBomb - aBomb;
      if (ca !== cb) return cb - ca;
    } else {
      // smart: float 4+ bombs to the far left, then sort by rank power desc
      const aBomb = ca >= 4 ? 1 : 0;
      const bBomb = cb >= 4 ? 1 : 0;
      if (aBomb !== bBomb) return bBomb - aBomb;
      if (aBomb && bBomb && ca !== cb) return cb - ca;
    }

    return compareCardsByRank(a, b, levelRank);
  });
}

export interface CardColumn {
  key: string;
  label: string;
  isBomb: boolean;
  isWildGroup: boolean;
  cards: Card[];
}

/**
 * Groups sorted hand into vertical columns for effortless 27-card readability on mobile landscape.
 */
export function buildHandColumns(cards: Card[], mode: SortMode, levelRank: LevelRank): CardColumn[] {
  const sorted = sortHand(cards, mode, levelRank);
  if (mode === 'suit') {
    const map = new Map<Suit, Card[]>();
    for (const c of sorted) {
      const list = map.get(c.suit) ?? [];
      list.push(c);
      map.set(c.suit, list);
    }
    const labels: Record<Suit, string> = {
      joker: 'Joker',
      spades: '♠',
      hearts: '♥',
      clubs: '♣',
      diamonds: '♦'
    };
    return Array.from(map.entries()).map(([suit, list]) => ({
      key: suit,
      label: labels[suit],
      isBomb: false,
      isWildGroup: false,
      cards: list
    }));
  }

  const columns: CardColumn[] = [];
  const wilds = sorted.filter((c) => isWildCard(c, levelRank));
  const nonWilds = sorted.filter((c) => !isWildCard(c, levelRank));

  if (wilds.length > 0) {
    columns.push({
      key: 'wild',
      label: '癞子',
      isBomb: false,
      isWildGroup: true,
      cards: wilds
    });
  }

  const byRank = new Map<number, Card[]>();
  for (const c of nonWilds) {
    const list = byRank.get(c.rank) ?? [];
    list.push(c);
    byRank.set(c.rank, list);
  }

  for (const [rank, group] of byRank.entries()) {
    columns.push({
      key: `r_${rank}`,
      label: String(rank),
      isBomb: group.length >= 4,
      isWildGroup: false,
      cards: group
    });
  }

  return columns;
}
