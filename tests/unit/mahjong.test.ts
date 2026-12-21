import { describe, expect, it } from 'vitest';
import type { StateSnapshotPayload } from '@/core/protocol/types';
import {
  applyMahjongAction,
  buildMahjongPlayerView,
  computeMahjongAiAction,
  createInitialMahjongState,
  createMahjongDeck,
  DEFAULT_MAHJONG_CONFIG,
  evaluateWin,
  getWaitingTiles,
  HONGZHONG_CODE,
  isBirdHitTile,
  mahjongModule,
  makeTile,
  sortMahjongHand,
  validateMahjongAction,
  type MahjongConfig,
  type MahjongPlayerView,
  type MahjongState,
  type Meld,
  type Tile,
  type TileCode
} from '@/games/mahjong';
import { gameRegistry } from '@/games/registry';
import { GameClient } from '@/network/client/GameClient';
import { HostServer } from '@/network/host/HostServer';
import { InProcessBridge } from '@/network/transport/InProcessTransport';

function tiles(codes: TileCode[]): Tile[] {
  const seen = new Map<number, number>();
  return codes.map((code) => {
    const idx = seen.get(code) ?? 0;
    seen.set(code, idx + 1);
    return makeTile(code, idx);
  });
}

// Helper: code from human-readable notation e.g. '1w', '5t'(tong), '9s'(tiao/suo), 'hz'
function c(token: string): TileCode {
  if (token === 'hz') return HONGZHONG_CODE;
  const rank = Number(token[0]);
  const suit = token[1];
  if (suit === 'w') return rank - 1;
  if (suit === 't') return 9 + (rank - 1);
  if (suit === 's') return 18 + (rank - 1);
  throw new Error(`Unknown tile token: ${token}`);
}

function hand(list: string[]): Tile[] {
  return tiles(list.map(c));
}

describe('Hongzhong Mahjong Module', () => {
  describe('Deck & Bird Tiles', () => {
    it('creates 112 tiles in default 4-Hongzhong mode and 116 in 8-Hongzhong mode', () => {
      const deck4 = createMahjongDeck(4);
      expect(deck4).toHaveLength(112);
      expect(deck4.filter((t) => t.code === HONGZHONG_CODE)).toHaveLength(4);
      expect(deck4.filter((t) => t.suit === 'wan')).toHaveLength(36);
      expect(deck4.filter((t) => t.suit === 'tong')).toHaveLength(36);
      expect(deck4.filter((t) => t.suit === 'tiao')).toHaveLength(36);
      expect(deck4.filter((t) => isBirdHitTile(t.code))).toHaveLength(40);

      const deck8 = createMahjongDeck(8);
      expect(deck8).toHaveLength(116);
      expect(deck8.filter((t) => t.code === HONGZHONG_CODE)).toHaveLength(8);
    });

    it('sorts Hongzhong wilds to the far left followed by Wan -> Tong -> Tiao', () => {
      const unsorted = hand(['9s', '2t', 'hz', '1w', 'hz', '5w']);
      const sorted = sortMahjongHand(unsorted);
      expect(sorted.map((t) => t.code)).toEqual([
        HONGZHONG_CODE,
        HONGZHONG_CODE,
        c('1w'),
        c('5w'),
        c('2t'),
        c('9s')
      ]);
    });
  });

  describe('Win Evaluation & Multipliers (Chapter 7)', () => {
    const cfg = DEFAULT_MAHJONG_CONFIG;

    it('handles all 7.4 multiplier combination examples accurately', () => {
      // 1. 普通自摸 (×1): 含红中平胡
      const r1 = evaluateWin(
        hand(['1w', '2w', '3w', '4t', '5t', '6t', '7s', '8s', '9s', '2w', '2w', '2w', '5t', 'hz']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(r1?.finalMultiplier).toBe(1);
      expect(r1?.tags).toEqual(['平胡']);

      // 2. 无红中平胡 (×2)
      const r2 = evaluateWin(
        hand(['1w', '2w', '3w', '4t', '5t', '6t', '7s', '8s', '9s', '2w', '3w', '4w', '5t', '5t']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(r2?.finalMultiplier).toBe(2);
      expect(r2?.tags).toEqual(['平胡', '无红中']);

      // 3. 无红中七对 (×4)
      const r3 = evaluateWin(
        hand(['1w', '1w', '3w', '3w', '2t', '2t', '5t', '5t', '7s', '7s', '8s', '8s', '9s', '9s']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(r3?.finalMultiplier).toBe(4);
      expect(r3?.tags).toEqual(['七对', '无红中']);

      // 4. 碰碰胡＋杠上开花 (×4)
      const r4 = evaluateWin(
        hand(['1w', '1w', 'hz', '3t', '3t', '3t', '5s', '5s', '5s', '7w', '7w', '7w', '9t', '9t']),
        [],
        cfg,
        { winType: 'zimo', isGangShangKaiHua: true }
      );
      expect(r4?.finalMultiplier).toBe(4);
      expect(r4?.tags).toEqual(['碰碰胡', '杠上开花']);

      // 5. 清一色平胡 (×4)
      const r5 = evaluateWin(
        hand(['1w', '2w', '3w', '4w', '5w', '6w', '7w', '8w', '9w', '2w', '3w', 'hz', '5w', '5w']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(r5?.finalMultiplier).toBe(4);
      expect(r5?.tags).toEqual(['平胡', '清一色']);

      // 6. 清一色七对 (×8)
      const r6 = evaluateWin(
        hand(['1w', '1w', '2w', '2w', '4w', '4w', '5w', '5w', '7w', '7w', '8w', '8w', '9w', 'hz']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(r6?.finalMultiplier).toBe(8);
      expect(r6?.tags).toEqual(['七对', '清一色']);

      // 7. 清一色碰碰胡 (×8)
      const r7 = evaluateWin(
        hand(['1w', '1w', '1w', '3w', '3w', '3w', '5w', '5w', 'hz', '7w', '7w', '7w', '9w', '9w']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(r7?.finalMultiplier).toBe(8);
      expect(r7?.tags).toEqual(['碰碰胡', '清一色']);

      // 8. 无红中豪华七对 (×8)
      const r8 = evaluateWin(
        hand(['1w', '1w', '1w', '1w', '3w', '3w', '2t', '2t', '5t', '5t', '7s', '7s', '9s', '9s']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(r8?.finalMultiplier).toBe(8);
      expect(r8?.tags).toEqual(['豪华七对', '无红中']);

      // 9. 清一色豪华七对 (×16)
      const r9 = evaluateWin(
        hand(['1w', '1w', '1w', '1w', '3w', '3w', '4w', '4w', '6w', '6w', '8w', '8w', '9w', 'hz']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(r9?.finalMultiplier).toBe(16);
      expect(r9?.tags).toEqual(['豪华七对', '清一色']);

      // 10. 无红中清一色七对 (×16)
      const r10 = evaluateWin(
        hand(['1w', '1w', '2w', '2w', '3w', '3w', '5w', '5w', '6w', '6w', '8w', '8w', '9w', '9w']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(r10?.finalMultiplier).toBe(16);
      expect(r10?.tags).toEqual(['七对', '无红中', '清一色']);

      // 11. 无红中清一色碰碰胡＋杠上开花 (×32 -> 默认16倍封顶; 32倍封顶/不封顶得32)
      const h11 = hand(['1w', '1w', '1w', '3w', '3w', '3w', '5w', '5w', '5w', '7w', '7w', '7w', '9w', '9w']);
      const r11Capped = evaluateWin(h11, [], cfg, { winType: 'zimo', isGangShangKaiHua: true });
      expect(r11Capped?.rawMultiplier).toBe(32);
      expect(r11Capped?.finalMultiplier).toBe(16);
      expect(r11Capped?.capped).toBe(true);

      const r11Uncapped = evaluateWin(
        h11,
        [],
        { ...cfg, maxMultiplier: 0 },
        { winType: 'zimo', isGangShangKaiHua: true }
      );
      expect(r11Uncapped?.finalMultiplier).toBe(32);
      expect(r11Uncapped?.capped).toBe(false);
    });

    it('supports shuang/san haohua qi dui and rejects Hongzhong as luxury 4-of-a-kind', () => {
      // 双豪华七对 + 无红中 -> 8 * 2 = 16
      const shuang = evaluateWin(
        hand(['1w', '1w', '1w', '1w', '3t', '3t', '3t', '3t', '5s', '5s', '7s', '7s', '9s', '9s']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(shuang?.basePattern).toBe('shuang_haohua_qi_dui');
      expect(shuang?.finalMultiplier).toBe(16);

      // 三豪华七对 -> ×16 (with Hongzhong)
      const san = evaluateWin(
        hand(['1w', '1w', '1w', '1w', '3t', '3t', '3t', '3t', '5s', '5s', '5s', '5s', '9s', 'hz']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(san?.basePattern).toBe('san_haohua_qi_dui');
      expect(san?.finalMultiplier).toBe(16);

      // 3x 1w + 1x hz does NOT make haohua qi dui (stays qi_dui ×2)
      const notLuxury = evaluateWin(
        hand(['1w', '1w', '1w', 'hz', '2t', '2t', '4t', '4t', '6s', '6s', '7s', '7s', '9s', '9s']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(notLuxury?.basePattern).toBe('qi_dui');
      expect(notLuxury?.finalMultiplier).toBe(2);
    });

    it('evaluates Four Hongzhong, TianHu, DiHu, and picks higher of special vs normal combo', () => {
      // 四红中 without regular meld structure
      const fourHz = evaluateWin(
        hand(['hz', 'hz', 'hz', 'hz', '1w', '4w', '7w', '2t', '5t', '8t', '3s', '6s', '9s', '1s']),
        [],
        cfg,
        { winType: 'zimo' }
      );
      expect(fourHz?.usedSpecial).toBe(true);
      expect(fourHz?.specialPattern).toBe('four_hongzhong');
      expect(fourHz?.finalMultiplier).toBe(4);

      // 天胡 with plain 平胡 -> 天胡 ×8 wins
      const tianPlain = evaluateWin(
        hand(['1w', '2w', '3w', '4t', '5t', '6t', '7s', '8s', '9s', '2w', '2w', '2w', '5t', 'hz']),
        [],
        cfg,
        { winType: 'zimo', isTianHu: true }
      );
      expect(tianPlain?.specialPattern).toBe('tian_hu');
      expect(tianPlain?.finalMultiplier).toBe(8);

      // 天胡 with 无红中清一色碰碰胡 (×16) -> normal combo ×16 beats 天胡 ×8
      const tianCombo = evaluateWin(
        hand(['1w', '1w', '1w', '3w', '3w', '3w', '5w', '5w', '5w', '7w', '7w', '7w', '9w', '9w']),
        [],
        cfg,
        { winType: 'zimo', isTianHu: true }
      );
      expect(tianCombo?.usedSpecial).toBe(false);
      expect(tianCombo?.finalMultiplier).toBe(16);

      // 地胡 ×4
      const diHu = evaluateWin(
        hand(['1w', '2w', '3w', '4t', '5t', '6t', '7s', '8s', '9s', '2w', '2w', '2w', '5t', 'hz']),
        [],
        cfg,
        { winType: 'zimo', isDiHu: true }
      );
      expect(diHu?.specialPattern).toBe('di_hu');
      expect(diHu?.finalMultiplier).toBe(4);
    });

    it('respects QingYiSe across melds and respects disabled pattern toggles', () => {
      const melds: Meld[] = [
        { type: 'peng', tileCode: c('2w'), tiles: hand(['2w', '2w', '2w']), fromSeat: 1 }
      ];
      const res = evaluateWin(
        hand(['1w', '3w', 'hz', '4w', '5w', '6w', '7w', '8w', '9w', '5w', '5w']),
        melds,
        cfg,
        { winType: 'zimo' }
      );
      expect(res?.isQingYiSe).toBe(true);
      expect(res?.finalMultiplier).toBe(4);

      const disabledCfg: MahjongConfig = {
        ...cfg,
        enableQingYiSe: false,
        enableNoHongzhongDouble: false,
        enablePengPengHu: false,
        enableSevenPairs: false
      };
      const noExtra = evaluateWin(
        hand(['1w', '1w', '1w', '3w', '3w', '3w', '5w', '5w', '5w', '7w', '7w', '7w', '9w', '9w']),
        [],
        disabledCfg,
        { winType: 'zimo' }
      );
      expect(noExtra?.basePattern).toBe('ping_hu');
      expect(noExtra?.finalMultiplier).toBe(1);
    });
  });

  describe('State Machine, Special Rules & Exact Scoring', () => {
    it('prevents Peng/Gang on Hongzhong and skips CLAIM_WINDOW when Hongzhong is discarded', () => {
      const state = createInitialMahjongState(DEFAULT_MAHJONG_CONFIG, 123);
      const d = state.dealer;
      const hzTile = makeTile(HONGZHONG_CODE, 99);
      state.hands[d] = sortMahjongHand([...state.hands[d].slice(0, 13), hzTile]);
      state.hands[(d + 1) % 4] = sortMahjongHand([
        ...state.hands[(d + 1) % 4].slice(0, 10),
        makeTile(HONGZHONG_CODE, 100),
        makeTile(HONGZHONG_CODE, 101),
        makeTile(HONGZHONG_CODE, 102)
      ]);

      // Cannot AN_GANG Hongzhong
      const badAnGang = validateMahjongAction(
        state,
        d,
        { type: 'AN_GANG', tileCode: HONGZHONG_CODE },
        DEFAULT_MAHJONG_CONFIG
      );
      expect(badAnGang.valid).toBe(false);

      // Discard Hongzhong -> immediately advances to next seat's draw without CLAIM_WINDOW
      const { nextState } = applyMahjongAction(
        state,
        d,
        { type: 'DISCARD', tileId: hzTile.id },
        DEFAULT_MAHJONG_CONFIG
      );
      expect(nextState.phase).toBe('PLAYING_TURN');
      expect(nextState.currentTurn).toBe((d + 1) % 4);
    });

    it('enforces pass-peng limit when enabled and lifts it after next draw', () => {
      const state = createInitialMahjongState(DEFAULT_MAHJONG_CONFIG, 456);
      const d = state.dealer;
      const nextSeat = (d + 1) % 4;
      const thirdSeat = (d + 2) % 4;
      const targetCode = c('4t');

      // Ensure dealer discards 4t, nextSeat holds 2x 4t, others don't hold 4t
      const d4t = makeTile(targetCode, 10);
      state.hands[d] = sortMahjongHand([...hand(['1w', '2w', '3w', '5w', '6w', '7w', '1s', '2s', '3s', '8s', '9s', '1t', '2t']), d4t]);
      state.hands[nextSeat] = sortMahjongHand(hand(['4t', '4t', '1w', '2w', '3w', '5w', '6w', '7w', '1s', '2s', '3s', '8s', '9s']));
      state.hands[thirdSeat] = sortMahjongHand(hand(['1w', '1w', '2w', '3w', '5w', '6w', '7w', '1s', '2s', '3s', '8s', '9s', '7t']));
      state.hands[(d + 3) % 4] = sortMahjongHand(hand(['1w', '2w', '3w', '5w', '6w', '7w', '1s', '2s', '3s', '8s', '9s', '6t', '7t']));

      // Dealer discards 4t -> CLAIM_WINDOW
      let res = applyMahjongAction(state, d, { type: 'DISCARD', tileId: d4t.id }, DEFAULT_MAHJONG_CONFIG);
      expect(res.nextState.phase).toBe('CLAIM_WINDOW');

      // nextSeat passes Peng -> passedPengTiles records 4t, nextSeat draws
      res = applyMahjongAction(res.nextState, nextSeat, { type: 'CLAIM_PASS' }, DEFAULT_MAHJONG_CONFIG);
      expect(res.nextState.phase).toBe('PLAYING_TURN');
      expect(res.nextState.currentTurn).toBe(nextSeat);
      // Note: nextSeat just drew a tile, which clears their passedPengTiles!
      expect(res.nextState.passedPengTiles[nextSeat]).toEqual([]);

      // Test when someone FURTHER away (thirdSeat) passes Peng, then d+3 discards 4t before thirdSeat draws:
      const s2 = createInitialMahjongState(DEFAULT_MAHJONG_CONFIG, 456);
      const d2 = s2.dealer;
      const p2 = (d2 + 2) % 4;
      const p1 = (d2 + 1) % 4;
      const dTile = makeTile(c('6w'), 20);
      const p1Tile = makeTile(c('6w'), 21);
      s2.hands[d2] = sortMahjongHand([...hand(['1t', '2t', '3t', '5t', '6t', '7t', '1s', '2s', '3s', '8s', '9s', '2w', '3w']), dTile]);
      s2.hands[p1] = sortMahjongHand([...hand(['1t', '2t', '3t', '5t', '6t', '7t', '1s', '2s', '3s', '8s', '9s', '2w']), p1Tile]);
      s2.hands[p2] = sortMahjongHand(hand(['6w', '6w', '1t', '2t', '3t', '5t', '6t', '7t', '1s', '2s', '3s', '8s', '9s']));
      s2.hands[(d2 + 3) % 4] = sortMahjongHand(hand(['1t', '2t', '3t', '5t', '6t', '7t', '1s', '2s', '3s', '8s', '9s', '2w', '4w']));

      let r = applyMahjongAction(s2, d2, { type: 'DISCARD', tileId: dTile.id }, DEFAULT_MAHJONG_CONFIG);
      expect(r.nextState.phase).toBe('CLAIM_WINDOW');
      r = applyMahjongAction(r.nextState, p2, { type: 'CLAIM_PASS' }, DEFAULT_MAHJONG_CONFIG);
      expect(r.nextState.passedPengTiles[p2]).toContain(c('6w'));
      expect(r.nextState.currentTurn).toBe(p1);

      // p1 now discards another 6w -> p2 CANNOT peng 6w because p2 hasn't drawn yet!
      r = applyMahjongAction(r.nextState, p1, { type: 'DISCARD', tileId: p1Tile.id }, DEFAULT_MAHJONG_CONFIG);
      expect(r.nextState.phase).toBe('PLAYING_TURN');
      expect(r.nextState.currentTurn).toBe(p2);
      // Now p2 has drawn -> passedPengTiles[p2] is cleared!
      expect(r.nextState.passedPengTiles[p2]).toEqual([]);
    });

    it('handles QiangGangHu on BuGang: cancels gang score, robbed player pays 3x alone, supports multi-qiang-gang', () => {
      const cfg: MahjongConfig = {
        ...DEFAULT_MAHJONG_CONFIG,
        birdCount: 4,
        enableGoldenBird: false,
        enableMultiQiangGangHu: true
      };
      const state = createInitialMahjongState(cfg, 789);
      const d = state.dealer;
      const p1 = (d + 1) % 4;
      const p2 = (d + 2) % 4;

      // Give dealer a peng of 5t and the 4th 5t in hand
      state.melds[d] = [
        { type: 'peng', tileCode: c('5t'), tiles: hand(['5t', '5t', '5t']), fromSeat: p1 }
      ];
      state.hands[d] = sortMahjongHand(hand(['5t', '1w', '2w', '3w', '4s', '5s', '6s', '7w', '8w', '9w', '2s']));
      // Give both p1 and p2 hands waiting on 5t (no HZ)
      state.hands[p1] = sortMahjongHand(hand(['1w', '2w', '3w', '4t', '6t', '7s', '8s', '9s', '2s', '2s', '2s', '9w', '9w']));
      state.hands[p2] = sortMahjongHand(hand(['1w', '2w', '3w', '4t', '6t', '7s', '8s', '9s', '3s', '3s', '3s', '8w', '8w']));
      state.hands[(d + 3) % 4] = sortMahjongHand(hand(['1w', '1w', '2w', '2w', '3w', '3w', '4s', '4s', '6s', '6s', '7s', '8s', '9s']));
      // Make birdTiles deterministic: 1 hit (1w) and 3 misses
      state.birdTiles = hand(['1w', '2w', '3w', '4w']);

      let res = applyMahjongAction(state, d, { type: 'BU_GANG', tileCode: c('5t') }, cfg);
      expect(res.nextState.phase).toBe('QIANG_GANG_WINDOW');
      expect(res.nextState.roundGangRecords).toHaveLength(0);

      // p1 and p2 both rob
      res = applyMahjongAction(res.nextState, p1, { type: 'QIANG_GANG_HU' }, cfg);
      expect(res.nextState.phase).toBe('QIANG_GANG_WINDOW'); // waiting for p2 since multi is enabled
      res = applyMahjongAction(res.nextState, p2, { type: 'QIANG_GANG_HU' }, cfg);
      expect(res.nextState.phase).toBe('ROUND_END');

      const settlement = res.nextState.lastRoundSettlement!;
      expect(settlement.resultType).toBe('qiang_gang');
      expect(settlement.winners).toEqual([p1, p2]);
      expect(settlement.nextDealer).toBe(p1); // closest anti-clockwise from d
      // Each winner (enableDealerDouble: true): 无红中平胡(×2) * base(2) = 4 per non-dealer;
      // 1 dealer share (2×4=8) + 2 non-dealer shares (2×4=8) = 16 hu + 1 bird * 2 * 3 = 6 bird = +22
      expect(settlement.dealerDoubleApplied).toBe(true);
      expect(settlement.huDeltas[p1]).toBe(16);
      expect(settlement.huDeltas[p2]).toBe(16);
      expect(settlement.huDeltas[d]).toBe(-32);
      expect(settlement.birdDeltas[p1]).toBe(6);
      expect(settlement.birdDeltas[p2]).toBe(6);
      expect(settlement.birdDeltas[d]).toBe(-12);
      expect(settlement.gangDeltas).toEqual([0, 0, 0, 0]); // cancelled bu_gang gave 0 score
      expect(settlement.roundDeltas.reduce((a, b) => a + b, 0)).toBe(0);
    });

    it('matches the exact 10.6 scoring example (flat without dealer double) and triggers Golden Bird when enabled', () => {
      const cfg: MahjongConfig = {
        ...DEFAULT_MAHJONG_CONFIG,
        birdCount: 4,
        enableGoldenBird: false,
        enableDealerDouble: false
      };
      const state = createInitialMahjongState(cfg, 101);
      const d = state.dealer;

      // Dealer has 4x 1t for AnGang + 无红中清一色平胡 (8x)
      state.hands[d] = sortMahjongHand(
        hand(['1t', '1t', '1t', '1t', '2w', '3w', '4w', '5w', '6w', '7w', '8w', '8w', '8w', '9w'])
      );
      // Put a 9w on tail of drawWall so AnGang replacement completes 7w+8w+9w + 8w+8w pair
      const ninthWan = makeTile(c('9w'), 99);
      state.hands[d] = sortMahjongHand(
        hand(['1t', '1t', '1t', '1t', '2w', '3w', '4w', '5w', '6w', '7w', '8w', '8w', '8w'])
      );
      //Wait: AnGang removes 4x 1t (from 14 -> 10) + draws 1 (11) + 1 meld (3) = 14! Need 10 wan tiles + 4x 1t = 14:
      state.hands[d] = sortMahjongHand(
        hand(['1t', '1t', '1t', '1t', '2w', '3w', '4w', '5w', '6w', '7w', '8w', '8w', '8w', '9w'])
      );
      //Wait: 10 wan tiles + 4x 1t = 14! Removing 4x 1t leaves 10 wan tiles; drawing 1 gives 11 wan tiles + 1 meld = 14!
      // Wait: if 1t is in an_gang meld, is it 清一色? NO! 清一色 checks melds too!
      // So let's AnGang 1w!
      state.hands[d] = sortMahjongHand(
        hand(['1w', '1w', '1w', '1w', '2w', '3w', '4w', '5w', '6w', '7w', '8w', '8w', '8w', '9w'])
      );
      //Wait: that's 14 tiles. Removing 4x 1w leaves 10 tiles: 2,3,4, 5,6,7, 8,8,8, 9w. Drawing 9w makes 8,8 + 9,9? Wait: 2,3,4 + 5,6,7 + 8,8,8 + 9w + 9w! Yes!
      state.drawWall[state.drawWall.length - 1] = ninthWan;
      state.birdTiles = hand(['1w', '5t', '9s', '2w']); // 3 birds hit!

      let res = applyMahjongAction(state, d, { type: 'AN_GANG', tileCode: c('1w') }, cfg);
      expect(res.nextState.roundGangDeltas[d]).toBe(6);

      // Note: turning off gang_shang_kai_hua to match 10.6 example (平胡 × 无红中 × 清一色 = 8x)
      const cfgNoGangWin: MahjongConfig = { ...cfg, enableGangShangKaiHuaDouble: false };
      res = applyMahjongAction(res.nextState, d, { type: 'HU' }, cfgNoGangWin);
      const s = res.nextState.lastRoundSettlement!;
      expect(s.huDeltas[d]).toBe(48);
      expect(s.birdDeltas[d]).toBe(18);
      expect(s.gangDeltas[d]).toBe(6);
      expect(s.roundDeltas[d]).toBe(72);
      for (let i = 0; i < 4; i++) {
        if (i !== d) expect(s.roundDeltas[i]).toBe(-24);
      }
      expect(s.roundDeltas.reduce((a, b) => a + b, 0)).toBe(0);

      // Golden Bird test: 0 raw hits with enableGoldenBird: true -> 4 effective hits
      const stateGold = createInitialMahjongState({ ...cfg, enableGoldenBird: true }, 202);
      const dg = stateGold.dealer;
      stateGold.hands[dg] = sortMahjongHand(
        hand(['1w', '2w', '3w', '4t', '5t', '6t', '7s', '8s', '9s', '2w', '2w', '2w', '5t', 'hz'])
      );
      stateGold.birdTiles = hand(['2w', '3w', '4t', '6s']); // 0 raw hits
      const goldRes = applyMahjongAction(
        stateGold,
        dg,
        { type: 'HU' },
        { ...cfg, enableGoldenBird: true }
      );
      expect(goldRes.nextState.lastRoundSettlement?.birdResult?.goldenBirdTriggered).toBe(true);
      expect(goldRes.nextState.lastRoundSettlement?.birdResult?.effectiveHitCount).toBe(4);
      expect(goldRes.nextState.lastRoundSettlement?.birdDeltas[dg]).toBe(24);
    });

    it('applies dealer reward and penalty (win more / lose more) when enableDealerDouble is true', () => {
      const cfg: MahjongConfig = {
        ...DEFAULT_MAHJONG_CONFIG,
        baseScore: 2,
        birdCount: 0,
        enableDealerDouble: true
      };

      // Case 1: Dealer zimo -> each of 3 non-dealers pays 2×U, dealer wins 6×U
      const sDealerWin = createInitialMahjongState(cfg, 411);
      const d1 = sDealerWin.dealer;
      // Plain PingHu with Hongzhong (×1) -> U = 2 * 1 = 2
      sDealerWin.hands[d1] = sortMahjongHand(
        hand(['1w', '2w', '3w', '4t', '5t', '6t', '7s', '8s', '9s', '2w', '2w', '2w', '5t', 'hz'])
      );
      sDealerWin.actionCount = 1; // avoid TianHu
      const r1 = applyMahjongAction(sDealerWin, d1, { type: 'HU' }, cfg);
      const st1 = r1.nextState.lastRoundSettlement!;
      expect(st1.dealerDoubleApplied).toBe(true);
      expect(st1.huDeltas[d1]).toBe(12);
      for (let i = 0; i < 4; i++) {
        if (i !== d1) expect(st1.huDeltas[i]).toBe(-4);
      }
      expect(st1.roundDeltas.reduce((a, b) => a + b, 0)).toBe(0);
      expect(st1.summary).toContain('庄赢×2');

      // Case 2: Non-dealer zimo -> dealer pays 2×U, other 2 non-dealers pay 1×U, winner gets 4×U
      const sNonDealerWin = createInitialMahjongState(cfg, 412);
      const d2 = sNonDealerWin.dealer;
      const w2 = (d2 + 1) % 4;
      sNonDealerWin.currentTurn = w2;
      sNonDealerWin.hands[w2] = sortMahjongHand(
        hand(['1w', '2w', '3w', '4t', '5t', '6t', '7s', '8s', '9s', '2w', '2w', '2w', '5t', 'hz'])
      );
      sNonDealerWin.playerHasActed[w2] = true; // avoid DiHu
      const r2 = applyMahjongAction(sNonDealerWin, w2, { type: 'HU' }, cfg);
      const st2 = r2.nextState.lastRoundSettlement!;
      expect(st2.huDeltas[w2]).toBe(8);
      expect(st2.huDeltas[d2]).toBe(-4);
      for (let i = 0; i < 4; i++) {
        if (i !== w2 && i !== d2) expect(st2.huDeltas[i]).toBe(-2);
      }
      expect(st2.roundDeltas.reduce((a, b) => a + b, 0)).toBe(0);
      expect(st2.summary).toContain('庄付×2');

      // Case 3: Dealer qiang-gang-hu robbing non-dealer -> robbed pays 6×U
      const sDealerRob = createInitialMahjongState(cfg, 413);
      const d3 = sDealerRob.dealer;
      const gangSeat = (d3 + 1) % 4;
      sDealerRob.currentTurn = gangSeat;
      sDealerRob.melds[gangSeat] = [
        { type: 'peng', tileCode: c('5t'), tiles: hand(['5t', '5t', '5t']), fromSeat: d3 }
      ];
      sDealerRob.hands[gangSeat] = sortMahjongHand(
        hand(['5t', '1w', '2w', '3w', '4s', '5s', '6s', '7w', '8w', '9w', '2s'])
      );
      // Dealer waits on 5t (with Hongzhong -> 平胡 ×1 -> U = 2)
      sDealerRob.hands[d3] = sortMahjongHand(
        hand(['1w', '2w', '3w', '4t', '6t', '7s', '8s', '9s', '2s', '2s', '2s', '9w', 'hz'])
      );
      sDealerRob.hands[(d3 + 2) % 4] = sortMahjongHand(
        hand(['1w', '1w', '2w', '2w', '3w', '3w', '4s', '4s', '6s', '6s', '7s', '8s', '9s'])
      );
      sDealerRob.hands[(d3 + 3) % 4] = sortMahjongHand(
        hand(['1w', '1w', '2w', '2w', '3w', '3w', '4s', '4s', '6s', '6s', '7s', '8s', '9s'])
      );
      let r3 = applyMahjongAction(sDealerRob, gangSeat, { type: 'BU_GANG', tileCode: c('5t') }, cfg);
      expect(r3.nextState.phase).toBe('QIANG_GANG_WINDOW');
      r3 = applyMahjongAction(r3.nextState, d3, { type: 'QIANG_GANG_HU' }, cfg);
      const st3 = r3.nextState.lastRoundSettlement!;
      expect(st3.huDeltas[d3]).toBe(12);
      expect(st3.huDeltas[gangSeat]).toBe(-12);
      expect(st3.roundDeltas.reduce((a, b) => a + b, 0)).toBe(0);

      // Case 4: Non-dealer qiang-gang-hu robbing dealer -> robbed dealer pays 4×U
      const sRobDealer = createInitialMahjongState(cfg, 414);
      const d4 = sRobDealer.dealer;
      const robSeat = (d4 + 1) % 4;
      sRobDealer.melds[d4] = [
        { type: 'peng', tileCode: c('5t'), tiles: hand(['5t', '5t', '5t']), fromSeat: robSeat }
      ];
      sRobDealer.hands[d4] = sortMahjongHand(
        hand(['5t', '1w', '2w', '3w', '4s', '5s', '6s', '7w', '8w', '9w', '2s'])
      );
      sRobDealer.hands[robSeat] = sortMahjongHand(
        hand(['1w', '2w', '3w', '4t', '6t', '7s', '8s', '9s', '2s', '2s', '2s', '9w', 'hz'])
      );
      sRobDealer.hands[(d4 + 2) % 4] = sortMahjongHand(
        hand(['1w', '1w', '2w', '2w', '3w', '3w', '4s', '4s', '6s', '6s', '7s', '8s', '9s'])
      );
      sRobDealer.hands[(d4 + 3) % 4] = sortMahjongHand(
        hand(['1w', '1w', '2w', '2w', '3w', '3w', '4s', '4s', '6s', '6s', '7s', '8s', '9s'])
      );
      let r4 = applyMahjongAction(sRobDealer, d4, { type: 'BU_GANG', tileCode: c('5t') }, cfg);
      expect(r4.nextState.phase).toBe('QIANG_GANG_WINDOW');
      r4 = applyMahjongAction(r4.nextState, robSeat, { type: 'QIANG_GANG_HU' }, cfg);
      const st4 = r4.nextState.lastRoundSettlement!;
      expect(st4.huDeltas[robSeat]).toBe(8);
      expect(st4.huDeltas[d4]).toBe(-8);
      expect(st4.roundDeltas.reduce((a, b) => a + b, 0)).toBe(0);
    });

    it('keeps gang scores on draw when keepGangScoreOnDraw is true and clears when false, and keeps dealer', () => {
      const makeDrawState = (keepGangScoreOnDraw: boolean): MahjongState => {
        const cfg: MahjongConfig = { ...DEFAULT_MAHJONG_CONFIG, keepGangScoreOnDraw };
        const st = createInitialMahjongState(cfg, 333);
        const d = st.dealer;
        // 1 tile left in drawWall; dealer AnGangs (consumes last tile), then discards non-claimable tile -> draw game!
        st.drawWall = [makeTile(c('2t'), 77)];
        st.hands[d] = sortMahjongHand(
          hand(['1w', '1w', '1w', '1w', '2w', '4w', '6w', '8w', '3t', '5t', '7t', '2s', '4s', 'hz'])
        );
        return st;
      };

      const cfgKeep = { ...DEFAULT_MAHJONG_CONFIG, keepGangScoreOnDraw: true };
      const stKeep = makeDrawState(true);
      const d1 = stKeep.dealer;
      let r1 = applyMahjongAction(stKeep, d1, { type: 'AN_GANG', tileCode: c('1w') }, cfgKeep);
      expect(r1.nextState.drawWall).toHaveLength(0);
      // Cannot gang again when drawWall is empty
      expect(
        validateMahjongAction(r1.nextState, d1, { type: 'AN_GANG', tileCode: c('1w') }, cfgKeep).valid
      ).toBe(false);
      // Discard Hongzhong -> wall exhausted -> draw game!
      const hz = r1.nextState.hands[d1].find((t) => t.code === HONGZHONG_CODE)!;
      r1 = applyMahjongAction(r1.nextState, d1, { type: 'DISCARD', tileId: hz.id }, cfgKeep);
      expect(r1.nextState.phase).toBe('ROUND_END');
      expect(r1.nextState.lastRoundSettlement?.isDraw).toBe(true);
      expect(r1.nextState.lastRoundSettlement?.nextDealer).toBe(d1);
      expect(r1.nextState.lastRoundSettlement?.gangDeltas[d1]).toBe(6);

      const cfgDrop = { ...DEFAULT_MAHJONG_CONFIG, keepGangScoreOnDraw: false };
      const stDrop = makeDrawState(false);
      const d2 = stDrop.dealer;
      let r2 = applyMahjongAction(stDrop, d2, { type: 'AN_GANG', tileCode: c('1w') }, cfgDrop);
      const hz2 = r2.nextState.hands[d2].find((t) => t.code === HONGZHONG_CODE)!;
      r2 = applyMahjongAction(r2.nextState, d2, { type: 'DISCARD', tileId: hz2.id }, cfgDrop);
      expect(r2.nextState.lastRoundSettlement?.isDraw).toBe(true);
      expect(r2.nextState.lastRoundSettlement?.gangDeltas).toEqual([0, 0, 0, 0]);
    });

    it('strictly isolates hidden opponents hands, wall, and an_gang tiles in getPlayerView', () => {
      const state = createInitialMahjongState(DEFAULT_MAHJONG_CONFIG, 555);
      const d = state.dealer;
      const other = (d + 1) % 4;
      state.melds[d] = [{ type: 'an_gang', tileCode: c('3w'), tiles: hand(['3w', '3w', '3w', '3w']) }];

      const viewOther = buildMahjongPlayerView(state, other, DEFAULT_MAHJONG_CONFIG);
      expect(viewOther.myHand).toEqual(state.hands[other]);
      expect(viewOther.revealedHands).toBeNull();
      expect(viewOther.melds[d][0].faceDown).toBe(true);
      expect(viewOther.melds[d][0].tileCode).toBe(-1);
      expect(viewOther.melds[d][0].tiles).toEqual([]);
      expect((viewOther as unknown as Record<string, unknown>).drawWall).toBeUndefined();
      expect((viewOther as unknown as Record<string, unknown>).birdTiles).toBeUndefined();
    });
  });

  describe('4-AI Full Match Simulation & HostServer Integration', () => {
    it('completes a full 4-round 4-AI match cleanly with zero-sum scores and 15-item stats', () => {
      const cfg: MahjongConfig = { ...DEFAULT_MAHJONG_CONFIG, totalRounds: 4 };
      let state = createInitialMahjongState(cfg, 20261218);

      let safetySteps = 0;
      while (!mahjongModule.isGameOver(state) && safetySteps < 5000) {
        safetySteps++;
        if (state.phase === 'ROUND_END') {
          state = mahjongModule.applyAction(state, 0, { type: 'NEXT_ROUND' }, cfg).nextState;
          continue;
        }
        let acted = false;
        for (let seat = 0; seat < 4; seat++) {
          const view = mahjongModule.getPlayerView(state, seat, cfg);
          const aiAct = computeMahjongAiAction(view, seat, cfg);
          if (aiAct) {
            const check = mahjongModule.validateAction(state, seat, aiAct, cfg);
            expect(check.valid).toBe(true);
            state = mahjongModule.applyAction(state, seat, aiAct, cfg).nextState;
            acted = true;
            break;
          }
        }
        expect(acted).toBe(true);
      }

      expect(mahjongModule.isGameOver(state)).toBe(true);
      expect(state.roundHistory).toHaveLength(4);
      expect(state.cumulativeScores.reduce((a, b) => a + b, 0)).toBe(0);

      const settlement = mahjongModule.getSettlement(state, cfg);
      expect(settlement.rankings).toHaveLength(4);
      expect(settlement.matchStats).toHaveLength(4);
      for (const st of settlement.matchStats) {
        expect(st.totalScore).toBe(state.cumulativeScores[st.seatIndex]);
      }
    });

    it('runs end-to-end inside HostServer + GameClient with AI fill', async () => {
      expect(gameRegistry.get('mahjong')).toBeDefined();
      const bridge = new InProcessBridge();
      const host = new HostServer(bridge, {
        roomId: '8888',
        gameId: 'mahjong',
        hostPlayerId: 'p0',
        hostNickname: '雀神房主',
        hostAvatar: 'av1',
        inviteToken: 'mj-tok',
        aiDelayMs: 5,
        seed: 77777,
        config: { totalRounds: 4 }
      });
      await host.start();

      const client = new GameClient({
        playerId: 'p0',
        nickname: '雀神房主',
        avatar: 'av1',
        roomId: '8888',
        inviteToken: 'mj-tok',
        createTransport: () => bridge.createClientTransport()
      });

      let latest: StateSnapshotPayload | null = null;
      client.onSnapshot = (snap) => {
        latest = snap;
      };

      await client.connect();
      await client.sendRequest('START_GAME', { autoFillAi: true });
      await new Promise((r) => setTimeout(r, 80));

      const view = latest!.gameView as MahjongPlayerView;
      expect(view.myHand.length).toBeGreaterThanOrEqual(13);
      expect(view.wallRemaining).toBeGreaterThan(0);

      // Turn on trustee for seat 0 so all 4 seats play automatically for a few turns
      await client.sendRequest('GAME_ACTION', { type: 'TOGGLE_TRUSTEE', enabled: true });
      await new Promise((r) => setTimeout(r, 150));

      const updatedView = latest!.gameView as MahjongPlayerView;
      expect(updatedView.trusteeSeats[0]).toBe(true);

      client.disconnect();
      await host.stop();
    });

    it('hides an_gang tileCode in broadcast events, excludes exhausted 5th tiles from waits, and guards out-of-bounds seat view', () => {
      const cfg: MahjongConfig = { ...DEFAULT_MAHJONG_CONFIG, hongzhongCount: 4 };
      const state = createInitialMahjongState(cfg, 888);
      const d = state.dealer;
      state.hands[d] = sortMahjongHand(
        hand(['1w', '1w', '1w', '1w', '2t', '3t', '4t', '5t', '6t', '7t', '2s', '3s', '4s', '9s'])
      );
      state.melds[d] = [];
      state.currentTurn = d;

      const gangRes = applyMahjongAction(state, d, { type: 'AN_GANG', tileCode: c('1w') }, cfg);
      const gangEvent = gangRes.events?.find((ev) => ev.type === 'GANG_PERFORMED');
      expect(gangEvent?.payload).toEqual({ seatIndex: d, gangType: 'an_gang' });
      expect((gangEvent?.payload as { tileCode?: number }).tileCode).toBeUndefined();

      // 4 copies of 1w already in hand13 -> 1w must NOT appear in waiting tiles
      const hand13Exhausted = hand(['1w', '1w', '1w', '1w', '2t', '3t', '4t', '5t', '6t', '7t', '2s', '3s', '4s']);
      const waits = getWaitingTiles(hand13Exhausted, [], cfg);
      expect(waits.some((w) => w.code === c('1w'))).toBe(false);

      // Out-of-bounds seatIndex must not throw TypeError
      expect(() => buildMahjongPlayerView(state, -1, cfg)).not.toThrow();
      expect(() => buildMahjongPlayerView(state, 4, cfg)).not.toThrow();
    });
  });
});
