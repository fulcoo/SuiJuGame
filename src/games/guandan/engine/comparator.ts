import type { EvaluatedHand, GuandanConfig, LevelRank, PatternType, Card } from '../types';
import { evaluateCandidates } from './evaluator';

export function canBeatPattern(candidate: EvaluatedHand, target: EvaluatedHand): boolean {
  if (candidate.bombPower > 0 || target.bombPower > 0) {
    if (candidate.bombPower !== target.bombPower) {
      return candidate.bombPower > target.bombPower;
    }
    return candidate.primaryRank > target.primaryRank;
  }

  if (candidate.type !== target.type) return false;
  if (candidate.length !== target.length) return false;
  return candidate.primaryRank > target.primaryRank;
}

/**
 * Finds the best valid pattern from `cards` that beats `target` (or best overall if `target` is null).
 */
export function resolvePlayablePattern(
  cards: Card[],
  target: EvaluatedHand | null,
  levelRank: LevelRank,
  config: GuandanConfig,
  preferredPatternType?: PatternType
): EvaluatedHand | null {
  const candidates = evaluateCandidates(cards, levelRank, config);
  if (candidates.length === 0) return null;

  if (!target) {
    if (preferredPatternType) {
      const preferred = candidates.find((c) => c.type === preferredPatternType);
      if (preferred) return preferred;
    }
    return candidates[0];
  }

  const beating = candidates.filter((c) => canBeatPattern(c, target));
  if (beating.length === 0) return null;
  if (preferredPatternType) {
    const preferred = beating.find((c) => c.type === preferredPatternType);
    if (preferred) return preferred;
  }
  return beating[0];
}
