import type { Tile, TileCode, TileSuit } from '../types';

export const HONGZHONG_CODE: TileCode = 27;
export const TOTAL_TILE_KINDS = 28; // 0..26 normal, 27 Hongzhong

const SUIT_LABELS: Record<TileSuit, string> = {
  wan: '万',
  tong: '筒',
  tiao: '条',
  zhong: '红中'
};

const RANK_CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getSuitFromCode(code: TileCode): TileSuit {
  if (code === HONGZHONG_CODE) return 'zhong';
  if (code < 9) return 'wan';
  if (code < 18) return 'tong';
  return 'tiao';
}

export function getRankFromCode(code: TileCode): number {
  if (code === HONGZHONG_CODE) return 0;
  return (code % 9) + 1;
}

export function makeTile(code: TileCode, copyIndex: number): Tile {
  const suit = getSuitFromCode(code);
  const rank = getRankFromCode(code);
  return {
    id: `${suit}_${rank}_${copyIndex}`,
    code,
    suit,
    rank
  };
}

/**
 * Generates 112 tiles (4 Hongzhong) or 116 tiles (8 Hongzhong).
 * No Winds, Green/White Dragons, or Flower tiles are included.
 */
export function createMahjongDeck(hongzhongCount: 4 | 8 = 4): Tile[] {
  const deck: Tile[] = [];
  for (let code = 0; code < 27; code++) {
    for (let copy = 0; copy < 4; copy++) {
      deck.push(makeTile(code, copy));
    }
  }
  for (let copy = 0; copy < hongzhongCount; copy++) {
    deck.push(makeTile(HONGZHONG_CODE, copy));
  }
  return deck;
}

export function shuffleTiles(tiles: Tile[], seed: number): Tile[] {
  const copy = tiles.map((t) => ({ ...t }));
  const rng = createSeededRng(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Places Hongzhong wilds on the far left, followed by Wan -> Tong -> Tiao ascending.
 */
export function sortMahjongHand(tiles: Tile[]): Tile[] {
  return [...tiles].sort((a, b) => {
    const aWild = a.code === HONGZHONG_CODE ? 0 : 1;
    const bWild = b.code === HONGZHONG_CODE ? 0 : 1;
    if (aWild !== bWild) return aWild - bWild;
    if (a.code !== b.code) return a.code - b.code;
    return a.id.localeCompare(b.id);
  });
}

export function getTileName(code: TileCode): string {
  if (code === HONGZHONG_CODE) return '红中';
  const suit = getSuitFromCode(code);
  const rank = getRankFromCode(code);
  return `${RANK_CN[rank]}${SUIT_LABELS[suit]}`;
}

export function getTileShortName(code: TileCode): string {
  if (code === HONGZHONG_CODE) return '中';
  const suit = getSuitFromCode(code);
  const rank = getRankFromCode(code);
  return `${rank}${SUIT_LABELS[suit]}`;
}

/**
 * Bird hit tiles (中鸟牌):
 * 1/5/9 of Wan, Tong, Tiao, plus Hongzhong.
 * Exactly 40 out of 112 tiles in standard 4-Hongzhong mode.
 */
export function isBirdHitTile(code: TileCode): boolean {
  if (code === HONGZHONG_CODE) return true;
  const rank = (code % 9) + 1;
  return rank === 1 || rank === 5 || rank === 9;
}
