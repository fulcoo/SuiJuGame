import type { Card, LevelRank, Rank, Suit } from '../types';

const STANDARD_SUITS: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];
const STANDARD_RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export function createDoubleDeck(): Card[] {
  const deck: Card[] = [];
  for (let d = 0 as 0 | 1; d <= 1; d = (d + 1) as 0 | 1) {
    for (const suit of STANDARD_SUITS) {
      for (const rank of STANDARD_RANKS) {
        deck.push({
          id: `${d}_${suit}_${rank}`,
          suit,
          rank,
          deckIndex: d
        });
      }
    }
    deck.push({ id: `${d}_joker_15`, suit: 'joker', rank: 15, deckIndex: d });
    deck.push({ id: `${d}_joker_16`, suit: 'joker', rank: 16, deckIndex: d });
  }
  return deck;
}

/**
 * Deterministic PRNG (Mulberry32) when seed is provided, else Math.random.
 */
function makeRng(seed?: number): () => number {
  if (seed === undefined) return Math.random;
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleDeck(deck: Card[], seed?: number): Card[] {
  const copy = [...deck];
  const rng = makeRng(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function dealFourHands(deck: Card[]): [Card[], Card[], Card[], Card[]] {
  const hands: [Card[], Card[], Card[], Card[]] = [[], [], [], []];
  for (let i = 0; i < deck.length; i++) {
    hands[i % 4].push(deck[i]);
  }
  return hands;
}

export function isWildCard(card: Card, levelRank: LevelRank): boolean {
  return card.suit === 'hearts' && card.rank === levelRank;
}

export function getRankPower(rank: Rank, levelRank: LevelRank): number {
  if (rank === 16) return 100;
  if (rank === 15) return 99;
  if (rank === levelRank) return 90;
  return rank;
}

export function formatRankLabel(rank: Rank): string {
  switch (rank) {
    case 11:
      return 'J';
    case 12:
      return 'Q';
    case 13:
      return 'K';
    case 14:
      return 'A';
    case 15:
    case 16:
      return 'Joker';
    default:
      return String(rank);
  }
}

export function formatSuitSymbol(suit: Suit): string {
  switch (suit) {
    case 'spades':
      return '♠';
    case 'hearts':
      return '♥';
    case 'clubs':
      return '♣';
    case 'diamonds':
      return '♦';
    case 'joker':
      return '★';
  }
}
