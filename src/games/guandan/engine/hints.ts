import { canBeatPattern } from './comparator';
import { getRankPower, isWildCard } from './deck';
import { evaluateBestPattern, evaluateCandidates } from './evaluator';
import type { Card, EvaluatedHand, GuandanConfig, LevelRank, Rank, Suit } from '../types';

export interface PlayHint {
  cards: Card[];
  pattern: EvaluatedHand;
}

function getRankGroups(nonWilds: Card[], levelRank: LevelRank): Array<{ rank: Rank; power: number; cards: Card[] }> {
  const map = new Map<Rank, Card[]>();
  for (const c of nonWilds) {
    const arr = map.get(c.rank) ?? [];
    arr.push(c);
    map.set(c.rank, arr);
  }
  return Array.from(map.entries())
    .map(([rank, cards]) => ({
      rank,
      power: getRankPower(rank, levelRank),
      cards
    }))
    .sort((a, b) => a.power - b.power);
}

function seqWindow(start: number, len: number): Rank[] {
  const res: Rank[] = [];
  for (let i = 0; i < len; i++) {
    const v = start + i;
    res.push((v === 1 ? 14 : v) as Rank);
  }
  return res;
}

export function findStraightFlushes(hand: Card[], level: LevelRank, config: GuandanConfig): Card[][] {
  const wilds = hand.filter(c => isWildCard(c, level));
  const normal = hand.filter(c => !isWildCard(c, level));
  const unique = new Map<string, Card[]>();
  for (const { cards } of findSequenceCandidates(normal, wilds, 'STRAIGHT_FLUSH', 5, level, config)) {
    unique.set(cards.map(c => c.id).sort().join(','), cards);
  }
  return [...unique.values()].sort((a, b) =>
    a.filter(c => isWildCard(c, level)).length - b.filter(c => isWildCard(c, level)).length
  );
}

function findSequenceCandidates(
  nonWilds: Card[],
  wilds: Card[],
  type: 'STRAIGHT' | 'TUBE' | 'PLATE' | 'STRAIGHT_FLUSH',
  length: number,
  levelRank: LevelRank,
  config: GuandanConfig
): PlayHint[] {
  const results: PlayHint[] = [];
  const noJokers = nonWilds.filter((c) => c.rank < 15);

  if (type === 'STRAIGHT_FLUSH') {
    const suits: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];
    for (let start = 1; start <= 10; start++) {
      const win = seqWindow(start, 5);
      for (const suit of suits) {
        const picked: Card[] = [];
        let missing = 0;
        for (const r of win) {
          const found = noJokers.find((c) => c.suit === suit && c.rank === r);
          if (found) picked.push(found);
          else missing++;
        }
        if (missing <= wilds.length) {
          const combo = [...picked, ...wilds.slice(0, missing)];
          const pat = evaluateCandidates(combo, levelRank, config).find((p) => p.type === 'STRAIGHT_FLUSH');
          if (pat) results.push({ cards: combo, pattern: pat });
        }
      }
    }
    return results;
  }

  if (type === 'STRAIGHT') {
    const maxStart = 15 - length;
    for (let start = 1; start <= maxStart; start++) {
      const win = seqWindow(start, length);
      const picked: Card[] = [];
      let missing = 0;
      for (const r of win) {
        const found = noJokers.find((c) => c.rank === r);
        if (found) picked.push(found);
        else missing++;
      }
      if (missing <= wilds.length) {
        const combo = [...picked, ...wilds.slice(0, missing)];
        const pat = evaluateCandidates(combo, levelRank, config).find((p) => p.type === 'STRAIGHT');
        if (pat) results.push({ cards: combo, pattern: pat });
      }
    }
    return results;
  }

  if (type === 'TUBE') {
    for (let start = 1; start <= 12; start++) {
      const win = seqWindow(start, 3);
      const picked: Card[] = [];
      let missing = 0;
      for (const r of win) {
        const matches = noJokers.filter((c) => c.rank === r).slice(0, 2);
        picked.push(...matches);
        missing += 2 - matches.length;
      }
      if (missing <= wilds.length) {
        const combo = [...picked, ...wilds.slice(0, missing)];
        const pat = evaluateCandidates(combo, levelRank, config).find((p) => p.type === 'TUBE');
        if (pat) results.push({ cards: combo, pattern: pat });
      }
    }
    return results;
  }

  // PLATE
  for (let start = 1; start <= 13; start++) {
    const win = seqWindow(start, 2);
    const picked: Card[] = [];
    let missing = 0;
    for (const r of win) {
      const matches = noJokers.filter((c) => c.rank === r).slice(0, 3);
      picked.push(...matches);
      missing += 3 - matches.length;
    }
    if (missing <= wilds.length) {
      const combo = [...picked, ...wilds.slice(0, missing)];
      const pat = evaluateCandidates(combo, levelRank, config).find((p) => p.type === 'PLATE');
      if (pat) results.push({ cards: combo, pattern: pat });
    }
  }
  return results;
}

function findBombCandidates(
  nonWilds: Card[],
  wilds: Card[],
  levelRank: LevelRank,
  config: GuandanConfig
): PlayHint[] {
  const hints: PlayHint[] = [];
  const groups = getRankGroups(
    nonWilds.filter((c) => c.rank < 15),
    levelRank
  );

  // 4-bombs to 10-bombs (prefer without wilds first, then with wilds)
  for (let size = 4; size <= 10; size++) {
    for (const g of groups) {
      const have = g.cards.length;
      if (have >= size) {
        const combo = g.cards.slice(0, size);
        const pat = evaluateBestPattern(combo, levelRank, config);
        if (pat) hints.push({ cards: combo, pattern: pat });
      } else if (have + wilds.length >= size) {
        const needed = size - have;
        const combo = [...g.cards, ...wilds.slice(0, needed)];
        const pat = evaluateBestPattern(combo, levelRank, config);
        if (pat) hints.push({ cards: combo, pattern: pat });
      }
    }
  }

  // Straight flushes
  hints.push(...findSequenceCandidates(nonWilds, wilds, 'STRAIGHT_FLUSH', 5, levelRank, config));

  // Four Jokers
  const jokers = nonWilds.filter((c) => c.rank >= 15);
  if (jokers.length === 4) {
    const pat = evaluateBestPattern(jokers, levelRank, config);
    if (pat) hints.push({ cards: jokers, pattern: pat });
  }

  // Sort bombs weakest to strongest
  hints.sort((a, b) => {
    if (a.pattern.bombPower !== b.pattern.bombPower) {
      return a.pattern.bombPower - b.pattern.bombPower;
    }
    return a.pattern.primaryRank - b.pattern.primaryRank;
  });

  return hints;
}

/**
 * Computes rule-accurate playable hints sorted from weakest legal beat to strongest bombs.
 */
export function getPlayHints(
  hand: Card[],
  lastPlay: EvaluatedHand | null,
  levelRank: LevelRank,
  config: GuandanConfig
): PlayHint[] {
  const wilds = hand.filter((c) => isWildCard(c, levelRank));
  const nonWilds = hand.filter((c) => !isWildCard(c, levelRank));
  const groups = getRankGroups(nonWilds, levelRank);

  const hints: PlayHint[] = [];

  if (!lastPlay) {
    // Free lead: suggest non-bomb groups from smallest to largest, plus sequences
    for (const g of groups) {
      if (g.cards.length === 1) {
        const pat = evaluateBestPattern([g.cards[0]], levelRank, config);
        if (pat) hints.push({ cards: [g.cards[0]], pattern: pat });
      } else if (g.cards.length === 2) {
        const pat = evaluateBestPattern(g.cards, levelRank, config);
        if (pat) hints.push({ cards: g.cards, pattern: pat });
      } else if (g.cards.length === 3) {
        const pat = evaluateBestPattern(g.cards, levelRank, config);
        if (pat) hints.push({ cards: g.cards, pattern: pat });
      }
    }
    if (hints.length === 0 && hand.length > 0) {
      const pat = evaluateBestPattern([hand[0]], levelRank, config);
      if (pat) hints.push({ cards: [hand[0]], pattern: pat });
    }
    return deduplicateHints(hints);
  }

  // Non-bomb beats matching target.type
  if (lastPlay.bombPower === 0) {
    switch (lastPlay.type) {
      case 'SINGLE': {
        for (const g of groups) {
          if (g.cards.length < 4 && g.power > lastPlay.primaryRank) {
            const combo = [g.cards[0]];
            const pat = evaluateBestPattern(combo, levelRank, config);
            if (pat && canBeatPattern(pat, lastPlay)) hints.push({ cards: combo, pattern: pat });
          }
        }
        // If no natural non-bomb single beats it, try wild as single
        if (wilds.length > 0 && getRankPower(levelRank, levelRank) > lastPlay.primaryRank) {
          const pat = evaluateBestPattern([wilds[0]], levelRank, config);
          if (pat && canBeatPattern(pat, lastPlay)) hints.push({ cards: [wilds[0]], pattern: pat });
        }
        break;
      }

      case 'PAIR': {
        for (const g of groups) {
          if (g.cards.length >= 2 && g.cards.length < 4 && g.power > lastPlay.primaryRank) {
            const combo = g.cards.slice(0, 2);
            const pat = evaluateBestPattern(combo, levelRank, config);
            if (pat && canBeatPattern(pat, lastPlay)) hints.push({ cards: combo, pattern: pat });
          } else if (g.cards.length === 1 && g.rank < 15 && wilds.length >= 1 && g.power > lastPlay.primaryRank) {
            const combo = [g.cards[0], wilds[0]];
            const pat = evaluateBestPattern(combo, levelRank, config);
            if (pat && canBeatPattern(pat, lastPlay)) hints.push({ cards: combo, pattern: pat });
          }
        }
        break;
      }

      case 'TRIPLE': {
        for (const g of groups) {
          if (g.rank >= 15) continue;
          if (g.cards.length === 3 && g.power > lastPlay.primaryRank) {
            const pat = evaluateBestPattern(g.cards, levelRank, config);
            if (pat && canBeatPattern(pat, lastPlay)) hints.push({ cards: g.cards, pattern: pat });
          } else if (g.cards.length === 2 && wilds.length >= 1 && g.power > lastPlay.primaryRank) {
            const combo = [...g.cards, wilds[0]];
            const pat = evaluateBestPattern(combo, levelRank, config);
            if (pat && canBeatPattern(pat, lastPlay)) hints.push({ cards: combo, pattern: pat });
          }
        }
        break;
      }

      case 'FULL_HOUSE': {
        const pairCandidates = groups.filter(
          (g) => g.cards.length >= 2 && g.cards.length < 4 && (config.allowJokerPairInFullHouse || g.rank < 15)
        );
        for (const g of groups) {
          if (g.rank >= 15 || g.power <= lastPlay.primaryRank) continue;
          if (g.cards.length === 3) {
            const p = pairCandidates.find((pg) => pg.rank !== g.rank);
            if (p) {
              const combo = [...g.cards, ...p.cards.slice(0, 2)];
              const pat = evaluateCandidates(combo, levelRank, config).find((c) => c.type === 'FULL_HOUSE');
              if (pat && canBeatPattern(pat, lastPlay)) hints.push({ cards: combo, pattern: pat });
            }
          } else if (g.cards.length === 2 && wilds.length >= 1) {
            const p = pairCandidates.find((pg) => pg.rank !== g.rank);
            if (p) {
              const combo = [...g.cards, wilds[0], ...p.cards.slice(0, 2)];
              const pat = evaluateCandidates(combo, levelRank, config).find((c) => c.type === 'FULL_HOUSE');
              if (pat && canBeatPattern(pat, lastPlay)) hints.push({ cards: combo, pattern: pat });
            }
          }
        }
        break;
      }

      case 'STRAIGHT': {
        const seqs = findSequenceCandidates(nonWilds, wilds, 'STRAIGHT', lastPlay.length, levelRank, config);
        for (const item of seqs) {
          if (canBeatPattern(item.pattern, lastPlay)) hints.push(item);
        }
        break;
      }

      case 'TUBE': {
        const tubes = findSequenceCandidates(nonWilds, wilds, 'TUBE', 6, levelRank, config);
        for (const item of tubes) {
          if (canBeatPattern(item.pattern, lastPlay)) hints.push(item);
        }
        break;
      }

      case 'PLATE': {
        const plates = findSequenceCandidates(nonWilds, wilds, 'PLATE', 6, levelRank, config);
        for (const item of plates) {
          if (canBeatPattern(item.pattern, lastPlay)) hints.push(item);
        }
        break;
      }
    }
  }

  // Append all beating bombs (sorted smallest bomb -> biggest bomb)
  const bombs = findBombCandidates(nonWilds, wilds, levelRank, config);
  for (const b of bombs) {
    if (canBeatPattern(b.pattern, lastPlay)) {
      hints.push(b);
    }
  }

  return deduplicateHints(hints);
}

function deduplicateHints(hints: PlayHint[]): PlayHint[] {
  const seen = new Set<string>();
  const out: PlayHint[] = [];
  for (const h of hints) {
    const key = h.cards
      .map((c) => c.id)
      .sort()
      .join(',');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(h);
    }
  }
  return out;
}
