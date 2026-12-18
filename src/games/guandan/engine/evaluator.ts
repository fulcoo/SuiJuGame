import { formatRankLabel, getRankPower, isWildCard } from './deck';
import type { Card, EvaluatedHand, GuandanConfig, LevelRank, Rank, Suit } from '../types';

function windowRanks(start: number, length: number): Rank[] {
  const res: Rank[] = [];
  for (let i = 0; i < length; i++) {
    const val = start + i;
    res.push((val === 1 ? 14 : val) as Rank);
  }
  return res;
}

function formatSeqLabel(base: string, start: number, length: number): string {
  const ranks = windowRanks(start, length);
  return `${base}(${formatRankLabel(ranks[0])}-${formatRankLabel(ranks[ranks.length - 1])})`;
}

/**
 * Evaluates all valid Guandan pattern interpretations for the given cards,
 * sorted from strongest to weakest.
 */
export function evaluateCandidates(
  cards: Card[],
  levelRank: LevelRank,
  config: GuandanConfig
): EvaluatedHand[] {
  const n = cards.length;
  if (n === 0) return [];

  const wilds = cards.filter((c) => isWildCard(c, levelRank));
  const normals = cards.filter((c) => !isWildCard(c, levelRank));
  const hasJoker = normals.some((c) => c.rank >= 15);
  const candidates: EvaluatedHand[] = [];

  // 1. SINGLE
  if (n === 1) {
    const card = cards[0];
    candidates.push({
      type: 'SINGLE',
      primaryRank: getRankPower(card.rank, levelRank),
      length: 1,
      bombPower: 0,
      label: `单张 ${formatRankLabel(card.rank)}`
    });
    return candidates;
  }

  // 2. FOUR JOKERS
  if (n === 4 && normals.length === 4 && normals.every((c) => c.rank >= 15)) {
    candidates.push({
      type: 'FOUR_JOKERS',
      primaryRank: 100,
      length: 4,
      bombPower: 99,
      label: '四王炸'
    });
    return candidates;
  }

  // 3. PAIR
  if (n === 2) {
    if (wilds.length === 0) {
      if (normals[0].rank === normals[1].rank) {
        candidates.push({
          type: 'PAIR',
          primaryRank: getRankPower(normals[0].rank, levelRank),
          length: 2,
          bombPower: 0,
          label: `对 ${formatRankLabel(normals[0].rank)}`
        });
      }
    } else if (wilds.length === 1) {
      if (!hasJoker) {
        const r = normals[0].rank;
        candidates.push({
          type: 'PAIR',
          primaryRank: getRankPower(r, levelRank),
          length: 2,
          bombPower: 0,
          label: `对 ${formatRankLabel(r)}`,
          wildAssignments: [{ cardId: wilds[0].id, asRank: r, asSuit: normals[0].suit }]
        });
      }
    } else {
      // 2 wilds -> pair of levelRank
      candidates.push({
        type: 'PAIR',
        primaryRank: getRankPower(levelRank, levelRank),
        length: 2,
        bombPower: 0,
        label: `对 ${formatRankLabel(levelRank)}`
      });
    }
    return candidates;
  }

  // 4. TRIPLE
  if (n === 3 && !hasJoker) {
    const distinctRanks = Array.from(new Set(normals.map((c) => c.rank)));
    if (distinctRanks.length <= 1) {
      const r: Rank = distinctRanks.length === 1 ? distinctRanks[0] : levelRank;
      candidates.push({
        type: 'TRIPLE',
        primaryRank: getRankPower(r, levelRank),
        length: 3,
        bombPower: 0,
        label: `三张 ${formatRankLabel(r)}`,
        wildAssignments: wilds.map((w) => ({ cardId: w.id, asRank: r, asSuit: normals[0]?.suit ?? 'hearts' }))
      });
    }
    return candidates;
  }

  // 5. BOMBS (4 to 10 cards)
  if (n >= 4 && n <= 10 && !hasJoker) {
    const distinctRanks = Array.from(new Set(normals.map((c) => c.rank)));
    if (distinctRanks.length <= 1) {
      const r: Rank = distinctRanks.length === 1 ? distinctRanks[0] : levelRank;
      candidates.push({
        type: 'BOMB',
        primaryRank: getRankPower(r, levelRank),
        length: n,
        bombPower: n,
        label: `${n}炸 ${formatRankLabel(r)}`,
        wildAssignments: wilds.map((w) => ({ cardId: w.id, asRank: r, asSuit: normals[0]?.suit ?? 'hearts' }))
      });
    }
  }

  // 6. STRAIGHT FLUSH (5 cards, same suit, consecutive)
  if (n === 5 && !hasJoker) {
    const distinctSuits = Array.from(new Set(normals.map((c) => c.suit)));
    if (distinctSuits.length <= 1) {
      const suit: Suit = distinctSuits[0] ?? 'hearts';
      const normalRanks = normals.map((c) => c.rank);
      if (new Set(normalRanks).size === normalRanks.length) {
        for (let start = 10; start >= 1; start--) {
          const seq = windowRanks(start, 5);
          if (normalRanks.every((r) => seq.includes(r))) {
            const missing = seq.filter((r) => !normalRanks.includes(r));
            candidates.push({
              type: 'STRAIGHT_FLUSH',
              primaryRank: start,
              length: 5,
              bombPower: 5.5,
              label: formatSeqLabel('同花顺', start, 5),
              wildAssignments: wilds.map((w, idx) => ({
                cardId: w.id,
                asRank: missing[idx] ?? levelRank,
                asSuit: suit
              }))
            });
            break; // highest straight flush is strictly best for this hand
          }
        }
      }
    }
  }

  // 7. FULL HOUSE (5 cards: 3 + 2)
  if (n === 5) {
    const jokers = normals.filter((c) => c.rank >= 15);
    const nonJokers = normals.filter((c) => c.rank < 15);

    if (jokers.length === 0 || (config.allowJokerPairInFullHouse && jokers.length === 2 && jokers[0].rank === jokers[1].rank)) {
      const counts = new Map<Rank, number>();
      for (const c of nonJokers) {
        counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
      }
      const uniqueNonJokers = Array.from(counts.keys());

      if (jokers.length === 2) {
        // Must have triple of uniqueNonJokers[0]
        if (uniqueNonJokers.length <= 1) {
          const tripleRank: Rank = uniqueNonJokers[0] ?? levelRank;
          if ((counts.get(tripleRank) ?? 0) + wilds.length === 3) {
            candidates.push({
              type: 'FULL_HOUSE',
              primaryRank: getRankPower(tripleRank, levelRank),
              length: 5,
              bombPower: 0,
              label: `${formatRankLabel(tripleRank)}带王对`,
              wildAssignments: wilds.map((w) => ({ cardId: w.id, asRank: tripleRank, asSuit: 'hearts' }))
            });
          }
        }
      } else if (uniqueNonJokers.length === 2) {
        // Try both assignments for tripleRank vs pairRank
        const possibleTriples: EvaluatedHand[] = [];
        for (const tRank of uniqueNonJokers) {
          const pRank = uniqueNonJokers.find((r) => r !== tRank)!;
          const tCount = counts.get(tRank) ?? 0;
          const pCount = counts.get(pRank) ?? 0;
          if (tCount <= 3 && pCount <= 2 && 3 - tCount + (2 - pCount) === wilds.length) {
            const neededForT = 3 - tCount;
            const wildAssignments = wilds.map((w, idx) => ({
              cardId: w.id,
              asRank: idx < neededForT ? tRank : pRank,
              asSuit: 'hearts' as Suit
            }));
            possibleTriples.push({
              type: 'FULL_HOUSE',
              primaryRank: getRankPower(tRank, levelRank),
              length: 5,
              bombPower: 0,
              label: `${formatRankLabel(tRank)}带${formatRankLabel(pRank)}`,
              wildAssignments
            });
          }
        }
        possibleTriples.sort((a, b) => b.primaryRank - a.primaryRank);
        candidates.push(...possibleTriples);
      } else if (uniqueNonJokers.length === 1 && wilds.length >= 1) {
        // e.g. 3 of X + 2 wilds (5-bomb is stronger, or if wilds=1 that's 4 normals + 1 wild which is 5-bomb)
        // If someone had 2 of X + 2 wilds? That's 4 cards. With 5 cards and 1 unique rank + <=2 wilds,
        // wilds.length <= 2 means nonJokers >= 3 -> that's always a 5-bomb (handled above),
        // unless someone explicitly plays it as full house with levelRank? No need, 5-bomb beats full house.
      }
    }
  }

  // 8. STRAIGHT (5 cards, or extended 6..12 if enabled)
  const maxStraightLen = config.allowExtendedStraight ? 12 : 5;
  if (n >= 5 && n <= maxStraightLen && !hasJoker) {
    const normalRanks = normals.map((c) => c.rank);
    if (new Set(normalRanks).size === normalRanks.length) {
      const maxStart = 15 - n; // for n=5 -> 10 (10..14), n=6 -> 9
      for (let start = maxStart; start >= 1; start--) {
        const seq = windowRanks(start, n);
        if (normalRanks.every((r) => seq.includes(r))) {
          const missing = seq.filter((r) => !normalRanks.includes(r));
          candidates.push({
            type: 'STRAIGHT',
            primaryRank: start,
            length: n,
            bombPower: 0,
            label: formatSeqLabel('顺子', start, n),
            wildAssignments: wilds.map((w, idx) => ({
              cardId: w.id,
              asRank: missing[idx] ?? levelRank,
              asSuit: 'spades'
            }))
          });
          break;
        }
      }
    }
  }

  // 9. TUBE (三连对: 3 consecutive pairs, 6 cards)
  if (n === 6 && !hasJoker) {
    const counts = new Map<Rank, number>();
    for (const c of normals) counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
    const allCountsOk = Array.from(counts.values()).every((cnt) => cnt <= 2);
    if (allCountsOk) {
      for (let start = 12; start >= 1; start--) {
        const seq = windowRanks(start, 3);
        if (Array.from(counts.keys()).every((r) => seq.includes(r))) {
          const needed: Rank[] = [];
          for (const r of seq) {
            const c = counts.get(r) ?? 0;
            for (let k = c; k < 2; k++) needed.push(r);
          }
          if (needed.length === wilds.length) {
            candidates.push({
              type: 'TUBE',
              primaryRank: start,
              length: 6,
              bombPower: 0,
              label: formatSeqLabel('三连对', start, 3),
              wildAssignments: wilds.map((w, idx) => ({
                cardId: w.id,
                asRank: needed[idx] ?? levelRank,
                asSuit: 'spades'
              }))
            });
            break;
          }
        }
      }
    }
  }

  // 10. PLATE (钢板: 2 consecutive triples, 6 cards)
  if (n === 6 && !hasJoker) {
    const counts = new Map<Rank, number>();
    for (const c of normals) counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
    const allCountsOk = Array.from(counts.values()).every((cnt) => cnt <= 3);
    if (allCountsOk) {
      for (let start = 13; start >= 1; start--) {
        const seq = windowRanks(start, 2);
        if (Array.from(counts.keys()).every((r) => seq.includes(r))) {
          const needed: Rank[] = [];
          for (const r of seq) {
            const c = counts.get(r) ?? 0;
            for (let k = c; k < 3; k++) needed.push(r);
          }
          if (needed.length === wilds.length) {
            candidates.push({
              type: 'PLATE',
              primaryRank: start,
              length: 6,
              bombPower: 0,
              label: formatSeqLabel('钢板', start, 2),
              wildAssignments: wilds.map((w, idx) => ({
                cardId: w.id,
                asRank: needed[idx] ?? levelRank,
                asSuit: 'spades'
              }))
            });
            break;
          }
        }
      }
    }
  }

  // Sort strongest interpretation first: bombPower desc, then primaryRank desc
  candidates.sort((a, b) => {
    if (b.bombPower !== a.bombPower) return b.bombPower - a.bombPower;
    return b.primaryRank - a.primaryRank;
  });

  return candidates;
}

export function evaluateBestPattern(
  cards: Card[],
  levelRank: LevelRank,
  config: GuandanConfig
): EvaluatedHand | null {
  const candidates = evaluateCandidates(cards, levelRank, config);
  return candidates[0] ?? null;
}
