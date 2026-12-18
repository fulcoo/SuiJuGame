import { normalizeUnoConfig } from '../rules/config';
import type { UnoAction, UnoAiLevel, UnoCard, UnoColor, UnoConfig, UnoPlayerView } from '../types';
import { getCardPoints } from '../engine/deck';
import { advanceSeat } from '../engine/stateMachine';

const COLORS: readonly UnoColor[] = ['red', 'yellow', 'green', 'blue'];

function pickBestColor(remainingHand: readonly UnoCard[], level: UnoAiLevel, fallback: UnoColor): UnoColor {
  const scores: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const card of remainingHand) {
    if (card.color === 'wild') continue;
    const weight = level === 'hard' ? 10 + getCardPoints(card) * 0.25 : 1;
    scores[card.color] += weight;
  }

  let bestColor: UnoColor = fallback;
  let bestScore = -1;
  for (const color of COLORS) {
    if (scores[color] > bestScore) {
      bestScore = scores[color];
      bestColor = color;
    }
  }
  return bestScore > 0 ? bestColor : fallback;
}

function shouldCallUno(level: UnoAiLevel, turnCount: number, seatIndex: number, handLength: number): boolean {
  if (handLength !== 2) return false;
  if (level === 'hard') return true;
  if (level === 'medium') return (turnCount + seatIndex) % 5 !== 0;
  return (turnCount + seatIndex) % 2 === 0;
}

function scorePlayableCard(
  card: UnoCard,
  view: UnoPlayerView,
  seatIndex: number,
  level: UnoAiLevel
): number {
  const nextSeat = advanceSeat(seatIndex, view.direction, 1, view.playerCount);
  const prevSeat = advanceSeat(seatIndex, view.direction, -1, view.playerCount);
  const nextCards = view.cardCounts[nextSeat] ?? 7;
  const prevCards = view.cardCounts[prevSeat] ?? 7;

  if (level === 'easy') {
    return card.color === 'wild' ? 1 : 10 + getCardPoints(card) * 0.05;
  }

  if (level === 'medium') {
    let score = getCardPoints(card);
    if (card.color === 'wild') score -= 45;
    if (nextCards <= 3) {
      if (card.value === 'draw2' || card.value === 'skip' || card.value === 'reverse') {
        score += 65;
      } else if (card.value === 'wild4') {
        score += 55;
      }
    }
    if (card.color === view.activeColor) score += 8;
    return score;
  }

  // Hard AI
  let score = getCardPoints(card) * 1.4;
  if (card.color === 'wild') {
    score -= card.value === 'wild4' ? 62 : 48;
  }

  // Stacking penalty pressure: prefer draw2 over wild4 so wild4 is saved for emergencies
  if (view.pendingDraw > 0) {
    if (card.value === 'draw2') return 220;
    if (card.value === 'wild4') return 140;
  }

  // Next opponent is close to winning -> aggressive disruption
  if (nextCards <= 2) {
    if (card.value === 'wild4') score += 140;
    if (card.value === 'draw2') score += 130;
    if (card.value === 'skip') score += 115;
    if (card.value === 'reverse') {
      score += prevCards > nextCards || view.playerCount === 2 ? 110 : -20;
    }
  } else if (card.value === 'reverse' && view.playerCount > 2 && prevCards <= 2) {
    // Don't reverse direction back into a near-winning opponent
    score -= 70;
  }

  // Prefer keeping active color or switching to dominant color in hand
  if (card.color === view.activeColor) score += 12;
  const sameColorCount = view.myHand.filter((c) => c.color === card.color && c.id !== card.id).length;
  score += sameColorCount * 4;

  return score;
}

/**
 * Fair local AI decision function operating strictly on UnoPlayerView.
 */
export function computeUnoAiAction(
  view: UnoPlayerView,
  seatIndex: number,
  rawConfig?: Partial<UnoConfig>
): UnoAction | null {
  if (view.phase !== 'PLAYING') return null;
  const config = normalizeUnoConfig(rawConfig);
  const level = config.aiLevel;

  // Opportunistic UNO catch if another player forgot to call UNO
  if (view.canCatchUno) {
    if (level === 'hard') {
      return { type: 'CATCH_UNO', targetSeat: view.unoVulnerableSeat ?? undefined };
    }
    if (level === 'medium' && (view.turnCount + seatIndex) % 2 === 0) {
      return { type: 'CATCH_UNO', targetSeat: view.unoVulnerableSeat ?? undefined };
    }
  }

  if (view.currentTurn !== seatIndex) return null;

  // Decision after drawing a playable card
  if (view.canKeepDrawn && view.drawnPlayableCardId) {
    const drawn = view.myHand.find((c) => c.id === view.drawnPlayableCardId);
    if (!drawn) return { type: 'KEEP_DRAWN' };
    const remaining = view.myHand.filter((c) => c.id !== drawn.id);
    const chosenColor =
      drawn.color === 'wild' ? pickBestColor(remaining, level, view.activeColor) : undefined;
    return {
      type: 'PLAY_CARD',
      cardId: drawn.id,
      chosenColor,
      callUno: shouldCallUno(level, view.turnCount, seatIndex, view.myHand.length)
    };
  }

  if (view.playableCardIds.length > 0) {
    const playableSet = new Set(view.playableCardIds);
    const candidates = view.myHand.filter((c) => playableSet.has(c.id));
    let bestCard = candidates[0];
    let bestScore = -Infinity;

    for (const card of candidates) {
      const s = scorePlayableCard(card, view, seatIndex, level);
      if (s > bestScore) {
        bestScore = s;
        bestCard = card;
      }
    }

    const remaining = view.myHand.filter((c) => c.id !== bestCard.id);
    const chosenColor =
      bestCard.color === 'wild' ? pickBestColor(remaining, level, view.activeColor) : undefined;

    return {
      type: 'PLAY_CARD',
      cardId: bestCard.id,
      chosenColor,
      callUno: shouldCallUno(level, view.turnCount, seatIndex, view.myHand.length)
    };
  }

  if (view.canDraw) {
    return { type: 'DRAW_CARD' };
  }

  return null;
}
