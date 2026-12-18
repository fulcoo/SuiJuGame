import { describe, expect, it } from 'vitest';
import { GameClient } from '@/network/client/GameClient';
import { HostServer } from '@/network/host/HostServer';
import { InProcessBridge } from '@/network/transport/InProcessTransport';
import type { StateSnapshotPayload } from '@/core/protocol/types';
import {
  applyUnoAction,
  buildUnoPlayerView,
  buildUnoSettlement,
  createInitialUnoState,
  createStandardUnoDeck,
  DEFAULT_UNO_CONFIG,
  isNumberCard,
  unoModule,
  validateUnoAction,
  type UnoCard,
  type UnoConfig,
  type UnoPlayerView,
  type UnoState
} from '@/games/uno';

function card(id: string, color: UnoCard['color'], value: UnoCard['value']): UnoCard {
  return { id, color, value };
}

describe('UNO GameModule', () => {
  it('creates a valid 108-card deck and conserves total cards across deal', () => {
    const deck = createStandardUnoDeck();
    expect(deck).toHaveLength(108);
    expect(deck.filter((c) => c.color === 'wild')).toHaveLength(8);
    expect(deck.filter((c) => c.value === '0')).toHaveLength(4);

    const cfg: UnoConfig = { ...DEFAULT_UNO_CONFIG, playerCount: 4, initialHandSize: 7 };
    const state = createInitialUnoState(cfg, 42);
    expect(state.hands).toHaveLength(4);
    for (const hand of state.hands) {
      expect(hand).toHaveLength(7);
    }
    expect(state.discardPile).toHaveLength(1);
    expect(isNumberCard(state.discardPile[0])).toBe(true);
    expect(state.drawPile.length + state.discardPile.length + 28).toBe(108);
  });

  it('validates legal plays, rejects illegal plays, and requires chosenColor for wilds', () => {
    const state: UnoState = {
      ...createInitialUnoState(DEFAULT_UNO_CONFIG, 7),
      hands: [
        [
          card('r5', 'red', '5'),
          card('b7', 'blue', '7'),
          card('w1', 'wild', 'wild'),
          card('g9', 'green', '9')
        ],
        [card('y1', 'yellow', '1')],
        [card('y2', 'yellow', '2')],
        [card('y3', 'yellow', '3')]
      ],
      discardPile: [card('r7', 'red', '7')],
      activeColor: 'red',
      currentTurn: 0
    };

    expect(validateUnoAction(state, 0, { type: 'PLAY_CARD', cardId: 'r5' }, DEFAULT_UNO_CONFIG).valid).toBe(true);
    expect(validateUnoAction(state, 0, { type: 'PLAY_CARD', cardId: 'b7' }, DEFAULT_UNO_CONFIG).valid).toBe(true);
    expect(validateUnoAction(state, 0, { type: 'PLAY_CARD', cardId: 'g9' }, DEFAULT_UNO_CONFIG).valid).toBe(false);
    expect(validateUnoAction(state, 0, { type: 'PLAY_CARD', cardId: 'w1' }, DEFAULT_UNO_CONFIG).valid).toBe(false);
    expect(
      validateUnoAction(state, 0, { type: 'PLAY_CARD', cardId: 'w1', chosenColor: 'green' }, DEFAULT_UNO_CONFIG).valid
    ).toBe(true);
    expect(validateUnoAction(state, 1, { type: 'DRAW_CARD' }, DEFAULT_UNO_CONFIG).valid).toBe(false);
  });

  it('handles skip, 4-player reverse, and 2-player reverse acting as skip', () => {
    const cfg4: UnoConfig = { ...DEFAULT_UNO_CONFIG, playerCount: 4 };
    const base4: UnoState = {
      ...createInitialUnoState(cfg4, 11),
      hands: [
        [card('r_skip', 'red', 'skip'), card('r1', 'red', '1')],
        [card('r2', 'red', '2'), card('r3', 'red', '3')],
        [card('r4', 'red', '4'), card('r5', 'red', '5')],
        [card('r6', 'red', '6'), card('r_rev', 'red', 'reverse')]
      ],
      discardPile: [card('r0', 'red', '0')],
      activeColor: 'red',
      direction: 1,
      currentTurn: 0
    };

    const afterSkip = applyUnoAction(base4, 0, { type: 'PLAY_CARD', cardId: 'r_skip' }, cfg4).nextState;
    expect(afterSkip.currentTurn).toBe(2);

    const revBase: UnoState = { ...base4, currentTurn: 3 };
    const afterRev4 = applyUnoAction(revBase, 3, { type: 'PLAY_CARD', cardId: 'r_rev' }, cfg4).nextState;
    expect(afterRev4.direction).toBe(-1);
    expect(afterRev4.currentTurn).toBe(2);

    const cfg2: UnoConfig = { ...DEFAULT_UNO_CONFIG, playerCount: 2 };
    const base2: UnoState = {
      ...createInitialUnoState(cfg2, 12),
      hands: [
        [card('r_rev2', 'red', 'reverse'), card('r9', 'red', '9')],
        [card('r8', 'red', '8'), card('r7', 'red', '7')]
      ],
      discardPile: [card('r0', 'red', '0')],
      activeColor: 'red',
      direction: 1,
      currentTurn: 0
    };
    const afterRev2 = applyUnoAction(base2, 0, { type: 'PLAY_CARD', cardId: 'r_rev2' }, cfg2).nextState;
    expect(afterRev2.direction).toBe(-1);
    expect(afterRev2.currentTurn).toBe(0);
  });

  it('supports draw2/wild4 stacking when enabled and immediate draw+skip when disabled', () => {
    const stackCfg: UnoConfig = { ...DEFAULT_UNO_CONFIG, playerCount: 3, stackDrawCards: true };
    const state: UnoState = {
      ...createInitialUnoState(stackCfg, 19),
      hands: [
        [card('r_d2', 'red', 'draw2'), card('r1', 'red', '1')],
        [card('b_d2', 'blue', 'draw2'), card('b1', 'blue', '1')],
        [card('w4', 'wild', 'wild4'), card('g1', 'green', '1')]
      ],
      discardPile: [card('r0', 'red', '0')],
      activeColor: 'red',
      currentTurn: 0
    };

    const s1 = applyUnoAction(state, 0, { type: 'PLAY_CARD', cardId: 'r_d2' }, stackCfg).nextState;
    expect(s1.pendingDraw).toBe(2);
    expect(s1.pendingDrawKind).toBe('draw2');
    expect(s1.currentTurn).toBe(1);
    // Non-draw card blocked during penalty
    expect(validateUnoAction(s1, 1, { type: 'PLAY_CARD', cardId: 'b1' }, stackCfg).valid).toBe(false);

    const s2 = applyUnoAction(s1, 1, { type: 'PLAY_CARD', cardId: 'b_d2' }, stackCfg).nextState;
    expect(s2.pendingDraw).toBe(4);
    expect(s2.currentTurn).toBe(2);

    const s3 = applyUnoAction(s2, 2, { type: 'PLAY_CARD', cardId: 'w4', chosenColor: 'green' }, stackCfg).nextState;
    expect(s3.pendingDraw).toBe(8);
    expect(s3.pendingDrawKind).toBe('wild4');
    expect(s3.activeColor).toBe('green');
    expect(s3.currentTurn).toBe(0);

    // Seat 0 draws the accumulated 8 cards
    const s4 = applyUnoAction(s3, 0, { type: 'DRAW_CARD' }, stackCfg).nextState;
    expect(s4.pendingDraw).toBe(0);
    expect(s4.hands[0]).toHaveLength(9);
    expect(s4.currentTurn).toBe(1);

    // With stacking disabled, +2 immediately forces victim to draw 2 and skips their turn
    const noStackCfg: UnoConfig = { ...stackCfg, stackDrawCards: false };
    const ns = applyUnoAction(state, 0, { type: 'PLAY_CARD', cardId: 'r_d2' }, noStackCfg).nextState;
    expect(ns.pendingDraw).toBe(0);
    expect(ns.hands[1]).toHaveLength(4);
    expect(ns.currentTurn).toBe(2);
  });

  it('handles drawing playable vs unplayable cards, drawUntilPlayable, and discard reshuffle', () => {
    const cfg: UnoConfig = { ...DEFAULT_UNO_CONFIG, playerCount: 2, drawUntilPlayable: false };
    const state: UnoState = {
      ...createInitialUnoState(cfg, 21),
      hands: [
        [card('g1', 'green', '1'), card('g2', 'green', '2')],
        [card('y1', 'yellow', '1'), card('y2', 'yellow', '2')]
      ],
      drawPile: [card('r9', 'red', '9')],
      discardPile: [card('b1', 'blue', '1'), card('b2', 'blue', '2'), card('r4', 'red', '4')],
      activeColor: 'red',
      currentTurn: 0
    };

    // Draw playable card r9 -> stays on seat 0 until PLAY_CARD or KEEP_DRAWN
    const drewPlayable = applyUnoAction(state, 0, { type: 'DRAW_CARD' }, cfg).nextState;
    expect(drewPlayable.currentTurn).toBe(0);
    expect(drewPlayable.drawnCardId).toBe('r9');
    const kept = applyUnoAction(drewPlayable, 0, { type: 'KEEP_DRAWN' }, cfg).nextState;
    expect(kept.currentTurn).toBe(1);
    expect(kept.drawnCardId).toBeNull();
    expect(kept.hands[0]).toHaveLength(3);

    // Draw pile empty -> reshuffles discardPile (keeping top card) when drawing
    const untilCfg: UnoConfig = { ...cfg, drawUntilPlayable: true };
    const emptyDrawState: UnoState = {
      ...state,
      hands: [
        [card('g1', 'green', '1'), card('g2', 'green', '2')],
        [card('y1', 'yellow', '1'), card('y2', 'yellow', '2')]
      ],
      drawPile: [],
      discardPile: [card('b8', 'blue', '8'), card('r5', 'red', '5'), card('y9', 'yellow', '9')],
      activeColor: 'red',
      currentTurn: 0
    };
    const res = applyUnoAction(emptyDrawState, 0, { type: 'DRAW_CARD' }, untilCfg).nextState;
    expect(res.discardPile.length).toBeGreaterThanOrEqual(1);
    expect(res.discardPile[res.discardPile.length - 1].id).toBe('y9');
    // r5 was recycled and drawn until playable
    expect(res.hands[0].some((c) => c.id === 'r5')).toBe(true);
  });

  it('enforces UNO call and catch penalty when strictUnoPenalty is enabled', () => {
    const cfg: UnoConfig = { ...DEFAULT_UNO_CONFIG, playerCount: 3, strictUnoPenalty: true };
    const state: UnoState = {
      ...createInitialUnoState(cfg, 33),
      hands: [
        [card('r1', 'red', '1'), card('r2', 'red', '2')],
        [card('g3', 'green', '3'), card('g4', 'green', '4')],
        [card('b5', 'blue', '5'), card('b6', 'blue', '6')]
      ],
      discardPile: [card('r0', 'red', '0')],
      activeColor: 'red',
      currentTurn: 0
    };

    // Forgot to call UNO
    const afterPlay = applyUnoAction(state, 0, { type: 'PLAY_CARD', cardId: 'r1' }, cfg).nextState;
    expect(afterPlay.unoVulnerableSeat).toBe(0);
    expect(validateUnoAction(afterPlay, 1, { type: 'CATCH_UNO', targetSeat: 0 }, cfg).valid).toBe(true);

    // Seat 1 catches Seat 0 -> Seat 0 draws 2 cards
    const afterCatch = applyUnoAction(afterPlay, 1, { type: 'CATCH_UNO', targetSeat: 0 }, cfg).nextState;
    expect(afterCatch.hands[0]).toHaveLength(3);
    expect(afterCatch.unoVulnerableSeat).toBeNull();

    // Calling UNO together with playing penultimate card protects player
    const safePlay = applyUnoAction(state, 0, { type: 'PLAY_CARD', cardId: 'r1', callUno: true }, cfg).nextState;
    expect(safePlay.unoCalled[0]).toBe(true);
    expect(safePlay.unoVulnerableSeat).toBeNull();
    expect(validateUnoAction(safePlay, 1, { type: 'CATCH_UNO' }, cfg).valid).toBe(false);
  });

  it('strictly isolates opponent hands in getPlayerView until GAME_OVER', () => {
    const state = createInitialUnoState(DEFAULT_UNO_CONFIG, 99);
    const view0 = buildUnoPlayerView(state, 0, DEFAULT_UNO_CONFIG);
    const serialized = JSON.stringify(view0);
    expect(view0.revealedHands).toBeNull();
    expect('hands' in view0).toBe(false);
    for (const oppCard of state.hands[1]) {
      expect(serialized).not.toContain(oppCard.id);
    }

    // Finish a 2-player game and verify settlement
    const cfg2: UnoConfig = { ...DEFAULT_UNO_CONFIG, playerCount: 2 };
    const nearEnd: UnoState = {
      ...createInitialUnoState(cfg2, 100),
      hands: [
        [card('r8', 'red', '8')],
        [card('w4', 'wild', 'wild4'), card('b_skip', 'blue', 'skip'), card('g3', 'green', '3')]
      ],
      discardPile: [card('r1', 'red', '1')],
      activeColor: 'red',
      currentTurn: 0
    };
    const over = applyUnoAction(nearEnd, 0, { type: 'PLAY_CARD', cardId: 'r8' }, cfg2).nextState;
    expect(over.phase).toBe('GAME_OVER');
    expect(over.winner).toBe(0);
    const overView = buildUnoPlayerView(over, 1, cfg2);
    expect(overView.revealedHands?.[0]).toEqual([]);
    expect(overView.revealedHands?.[1]).toHaveLength(3);
    const settlement = buildUnoSettlement(over);
    expect(settlement.winnerSeat).toBe(0);
    expect(settlement.winnerPoints).toBe(73); // 50 + 20 + 3
  });

  it('completes full AI-only matches for 2, 3, and 4 players', () => {
    for (const playerCount of [2, 3, 4] as const) {
      const cfg: UnoConfig = { ...DEFAULT_UNO_CONFIG, playerCount, aiLevel: 'hard' };
      let state = unoModule.initState(cfg, 1000 + playerCount);
      let guard = 0;
      while (!unoModule.isGameOver(state) && guard < 1200) {
        const seat = state.currentTurn;
        const view = unoModule.getPlayerView(state, seat, cfg);
        const action = unoModule.computeAiAction(view, seat, cfg);
        expect(action).not.toBeNull();
        const valid = unoModule.validateAction(state, seat, action!, cfg);
        expect(valid.valid).toBe(true);
        state = unoModule.applyAction(state, seat, action!, cfg).nextState;
        guard++;
      }
      expect(unoModule.isGameOver(state)).toBe(true);
      const settlement = unoModule.getSettlement(state, cfg);
      expect(settlement.winners).toHaveLength(1);
    }
  });

  it('runs end-to-end inside HostServer + GameClient with strict hand isolation', async () => {
    const bridge = new InProcessBridge();
    const host = new HostServer(bridge, {
      roomId: '8888',
      gameId: 'uno',
      hostPlayerId: 'p0',
      hostNickname: '房主',
      hostAvatar: 'av1',
      inviteToken: 'tok',
      aiDelayMs: 10,
      seed: 2026,
      config: { playerCount: 3, initialHandSize: 5 }
    });
    await host.start();

    const client = new GameClient({
      playerId: 'p0',
      nickname: '房主',
      avatar: 'av1',
      roomId: '8888',
      inviteToken: 'tok',
      createTransport: () => bridge.createClientTransport()
    });

    let latest: StateSnapshotPayload | null = null;
    client.onSnapshot = (snap) => {
      latest = snap;
    };

    await client.connect('join');
    await client.sendRequest('START_GAME', { autoFillAi: true });
    await new Promise((r) => setTimeout(r, 60));

    const view = latest!.gameView as UnoPlayerView;
    expect(view.playerCount).toBe(3);
    expect(view.myHand).toHaveLength(5);
    expect(view.cardCounts).toEqual([5, 5, 5]);
    expect(view.revealedHands).toBeNull();

    // Perform first legal move as seat 0
    if (view.playableCardIds.length > 0) {
      const cardId = view.playableCardIds[0];
      const played = view.myHand.find((c) => c.id === cardId)!;
      await client.sendRequest('GAME_ACTION', {
        type: 'PLAY_CARD',
        cardId,
        chosenColor: played.color === 'wild' ? 'red' : undefined
      });
    } else {
      await client.sendRequest('GAME_ACTION', { type: 'DRAW_CARD' });
    }
    await new Promise((r) => setTimeout(r, 120));

    const nextView = latest!.gameView as UnoPlayerView;
    expect(nextView.turnCount).toBeGreaterThanOrEqual(1);

    client.disconnect();
    await host.stop();
  });

  it('clears stale unoCalled on KEEP_DRAWN, rejects duplicate pre-CALL_UNO, and clears unoVulnerableSeat on 2-player self-draw', () => {
    const cfg2: UnoConfig = { ...DEFAULT_UNO_CONFIG, playerCount: 2, strictUnoPenalty: true };
    const state: UnoState = {
      ...createInitialUnoState(cfg2, 303),
      hands: [
        [card('b_skip', 'blue', 'skip'), card('r1', 'red', '1')],
        [card('g5', 'green', '5'), card('y7', 'yellow', '7')]
      ],
      drawPile: [card('b9', 'blue', '9'), card('g3', 'green', '3')],
      discardPile: [card('b2', 'blue', '2')],
      activeColor: 'blue',
      currentTurn: 0
    };

    // 1. Pre-call UNO, duplicate pre-call must fail
    const afterPreCall = applyUnoAction(state, 0, { type: 'CALL_UNO' }, cfg2).nextState;
    expect(afterPreCall.unoCalled[0]).toBe(true);
    expect(validateUnoAction(afterPreCall, 0, { type: 'CALL_UNO' }, cfg2).valid).toBe(false);

    // 2. Simulate drawing a playable card after pre-calling, then KEEP_DRAWN -> unoCalled must reset to false
    const withDrawn = {
      ...afterPreCall,
      hands: [
        [card('b_skip', 'blue', 'skip'), card('r1', 'red', '1'), card('b9', 'blue', '9')],
        afterPreCall.hands[1]
      ],
      drawnCardId: 'b9'
    };
    const afterKeep = applyUnoAction(withDrawn, 0, { type: 'KEEP_DRAWN' }, cfg2).nextState;
    expect(afterKeep.unoCalled[0]).toBe(false);

    // 3. 2-player vulnerable seat keeps turn via skip, then draws -> unoVulnerableSeat clears
    const afterSkip = applyUnoAction(state, 0, { type: 'PLAY_CARD', cardId: 'b_skip', callUno: false }, cfg2).nextState;
    expect(afterSkip.currentTurn).toBe(0);
    expect(afterSkip.unoVulnerableSeat).toBe(0);
    const afterDraw = applyUnoAction(afterSkip, 0, { type: 'DRAW_CARD' }, cfg2).nextState;
    expect(afterDraw.hands[0]).toHaveLength(2);
    expect(afterDraw.unoVulnerableSeat).toBeNull();
  });
});
