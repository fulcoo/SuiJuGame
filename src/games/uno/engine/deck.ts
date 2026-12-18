import { UNO_COLOR_META } from '../rules/config';
import type { UnoCard, UnoCardColor, UnoCardValue, UnoColor } from '../types';

const COLORS: readonly UnoColor[] = ['red', 'yellow', 'green', 'blue'];
const NUMBER_VALUES_NON_ZERO = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
const ACTION_VALUES = ['skip', 'reverse', 'draw2'] as const;

const COLOR_ORDER: Record<UnoCardColor, number> = {
  red: 0,
  yellow: 1,
  green: 2,
  blue: 3,
  wild: 4
};

const VALUE_ORDER: Record<UnoCardValue, number> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  skip: 10,
  reverse: 11,
  draw2: 12,
  wild: 13,
  wild4: 14
};

export function nextRng(seed: number): number {
  let x = (seed | 0) || 0x9e3779b9;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}

export function shuffleCards<T>(items: readonly T[], seed: number): { cards: T[]; nextSeed: number } {
  const arr = items.slice();
  let rng = seed >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    rng = nextRng(rng);
    const j = rng % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return { cards: arr, nextSeed: rng };
}

/**
 * Creates a standard 108-card UNO deck:
 * - Each of 4 colors: one 0, two 1-9, two skip, two reverse, two draw2 (25 * 4 = 100)
 * - 4 wild, 4 wild4 (8)
 */
export function createStandardUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  for (const color of COLORS) {
    deck.push({ id: `${color}_0_0`, color, value: '0' });
    for (const val of NUMBER_VALUES_NON_ZERO) {
      deck.push({ id: `${color}_${val}_0`, color, value: val });
      deck.push({ id: `${color}_${val}_1`, color, value: val });
    }
    for (const val of ACTION_VALUES) {
      deck.push({ id: `${color}_${val}_0`, color, value: val });
      deck.push({ id: `${color}_${val}_1`, color, value: val });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `wild_wild_${i}`, color: 'wild', value: 'wild' });
    deck.push({ id: `wild_wild4_${i}`, color: 'wild', value: 'wild4' });
  }
  return deck;
}

export function isNumberCard(card: UnoCard): boolean {
  return card.value >= '0' && card.value <= '9';
}

export function getCardPoints(card: UnoCard): number {
  if (card.value === 'wild' || card.value === 'wild4') return 50;
  if (card.value === 'skip' || card.value === 'reverse' || card.value === 'draw2') return 20;
  return Number(card.value);
}

export function calculateHandPoints(hand: readonly UnoCard[]): number {
  return hand.reduce((sum, card) => sum + getCardPoints(card), 0);
}

export function sortUnoHand(hand: readonly UnoCard[]): UnoCard[] {
  return hand.slice().sort((a, b) => {
    const colorDiff = COLOR_ORDER[a.color] - COLOR_ORDER[b.color];
    if (colorDiff !== 0) return colorDiff;
    const valDiff = VALUE_ORDER[a.value] - VALUE_ORDER[b.value];
    if (valDiff !== 0) return valDiff;
    return a.id.localeCompare(b.id);
  });
}

export function formatColorLabel(color: UnoColor): string {
  return UNO_COLOR_META[color].shortLabel;
}

export function formatCardValueLabel(value: UnoCardValue): string {
  if (value === 'skip') return '跳过';
  if (value === 'reverse') return '反转';
  if (value === 'draw2') return '+2';
  if (value === 'wild') return '变色';
  if (value === 'wild4') return '+4';
  return value;
}

export function formatCardLabel(card: UnoCard): string {
  if (card.color === 'wild') {
    return card.value === 'wild4' ? '万能 +4' : '万能变色';
  }
  return `${formatColorLabel(card.color)}${formatCardValueLabel(card.value)}`;
}
