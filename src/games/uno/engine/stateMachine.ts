import type { ActionValidationResult } from '@/core/game/types';
import { normalizeUnoConfig } from '../rules/config';
import type {
  UnoAction,
  UnoCard,
  UnoColor,
  UnoConfig,
  UnoPlayerView,
  UnoSettlement,
  UnoState
} from '../types';
import {
  calculateHandPoints,
  createStandardUnoDeck,
  formatCardLabel,
  formatColorLabel,
  isNumberCard,
  shuffleCards
} from './deck';

const VALID_COLORS: ReadonlySet<UnoColor> = new Set(['red', 'yellow', 'green', 'blue']);

export function advanceSeat(seat: number, direction: 1 | -1, steps: number, playerCount: number): number {
  const offset = (seat + direction * steps) % playerCount;
  return offset < 0 ? offset + playerCount : offset;
}

export function canPlayCard(
  card: UnoCard,
  topCard: UnoCard,
  activeColor: UnoColor,
  pendingDraw: number,
  pendingDrawKind: 'draw2' | 'wild4' | null,
  stackDrawCards: boolean
): boolean {
  if (pendingDraw > 0) {
    if (!stackDrawCards) return false;
    if (pendingDrawKind === 'draw2') {
      return card.value === 'draw2' || card.value === 'wild4';
    }
    if (pendingDrawKind === 'wild4') {
      return card.value === 'wild4';
    }
    return false;
  }

  if (card.color === 'wild') return true;
  if (card.color === activeColor) return true;
  if (card.value === topCard.value) return true;
  return false;
}

export function getPlayableCardIds(state: UnoState, seatIndex: number, config: UnoConfig): string[] {
  if (state.phase !== 'PLAYING' || seatIndex !== state.currentTurn) return [];
  const topCard = state.discardPile[state.discardPile.length - 1];
  const hand = state.hands[seatIndex] ?? [];
  if (!topCard) return [];

  if (state.drawnCardId !== null) {
    const drawn = hand.find((c) => c.id === state.drawnCardId);
    if (!drawn) return [];
    return canPlayCard(
      drawn,
      topCard,
      state.activeColor,
      state.pendingDraw,
      state.pendingDrawKind,
      config.stackDrawCards
    )
      ? [drawn.id]
      : [];
  }

  return hand
    .filter((card) =>
      canPlayCard(
        card,
        topCard,
        state.activeColor,
        state.pendingDraw,
        state.pendingDrawKind,
        config.stackDrawCards
      )
    )
    .map((card) => card.id);
}

export function createInitialUnoState(rawConfig?: Partial<UnoConfig>, seed?: number): UnoState {
  const config = normalizeUnoConfig(rawConfig);
  const initialSeed = seed ?? Math.floor(Math.random() * 0xffffffff);
  const shuffled = shuffleCards(createStandardUnoDeck(), initialSeed);
  const pool = shuffled.cards.slice();
  let rngState = shuffled.nextSeed;

  const hands: UnoCard[][] = Array.from({ length: config.playerCount }, () => []);
  for (let round = 0; round < config.initialHandSize; round++) {
    for (let seat = 0; seat < config.playerCount; seat++) {
      const card = pool.shift();
      if (card) hands[seat].push(card);
    }
  }

  // Pick the first number card from remaining pool as opening discard so activeColor is unambiguous
  let starterIndex = pool.findIndex((c) => isNumberCard(c));
  if (starterIndex < 0) starterIndex = 0;
  const [starterCard] = pool.splice(starterIndex, 1);

  // Shuffle remaining draw pile once more if starter wasn't at index 0
  let drawPile = pool;
  if (starterIndex > 0) {
    const reshuffled = shuffleCards(pool, rngState);
    drawPile = reshuffled.cards;
    rngState = reshuffled.nextSeed;
  }

  const activeColor: UnoColor = starterCard.color === 'wild' ? 'red' : starterCard.color;

  return {
    playerCount: config.playerCount,
    hands,
    drawPile,
    discardPile: [starterCard],
    activeColor,
    direction: 1,
    currentTurn: 0,
    pendingDraw: 0,
    pendingDrawKind: null,
    drawnCardId: null,
    unoCalled: Array.from({ length: config.playerCount }, () => false),
    unoVulnerableSeat: null,
    lastAction: null,
    turnCount: 0,
    actionSerial: 0,
    rngState,
    phase: 'PLAYING',
    winner: null,
    startedAt: Date.now()
  };
}

function drawCardsFromPile(
  drawPile: UnoCard[],
  discardPile: UnoCard[],
  rngState: number,
  count: number
): { drawn: UnoCard[]; drawPile: UnoCard[]; discardPile: UnoCard[]; rngState: number; reshuffled: boolean } {
  const nextDraw = drawPile.slice();
  let nextDiscard = discardPile.slice();
  let nextRngState = rngState;
  let reshuffled = false;
  const drawn: UnoCard[] = [];

  for (let i = 0; i < count; i++) {
    if (nextDraw.length === 0) {
      if (nextDiscard.length <= 1) break;
      const top = nextDiscard[nextDiscard.length - 1];
      const recyclable = nextDiscard.slice(0, nextDiscard.length - 1);
      const shuffled = shuffleCards(recyclable, nextRngState);
      nextDraw.push(...shuffled.cards);
      nextDiscard = [top];
      nextRngState = shuffled.nextSeed;
      reshuffled = true;
    }
    const card = nextDraw.shift();
    if (!card) break;
    drawn.push(card);
  }

  return {
    drawn,
    drawPile: nextDraw,
    discardPile: nextDiscard,
    rngState: nextRngState,
    reshuffled
  };
}

export function validateUnoAction(
  state: UnoState,
  seatIndex: number,
  action: UnoAction,
  rawConfig?: Partial<UnoConfig>
): ActionValidationResult {
  const config = normalizeUnoConfig(rawConfig);
  if (seatIndex < 0 || seatIndex >= state.playerCount) {
    return { valid: false, code: 'INVALID_SEAT', reason: '无效座位' };
  }
  if (!action || typeof action !== 'object' || !('type' in action)) {
    return { valid: false, code: 'INVALID_ACTION', reason: '无效操作格式' };
  }

  if (action.type === 'TOGGLE_TRUSTEE') {
    return { valid: true };
  }

  if (state.phase !== 'PLAYING') {
    return { valid: false, code: 'GAME_OVER', reason: '本局游戏已结束' };
  }

  if (action.type === 'CALL_UNO') {
    const hand = state.hands[seatIndex] ?? [];
    const playable = getPlayableCardIds(state, seatIndex, config);
    const canPreCall =
      seatIndex === state.currentTurn &&
      hand.length === 2 &&
      !state.unoCalled[seatIndex] &&
      playable.length > 0;
    const canPostCall = hand.length === 1 && !state.unoCalled[seatIndex];
    if (!canPreCall && !canPostCall) {
      return { valid: false, code: 'CANNOT_CALL_UNO', reason: '仅在剩 1 张牌或即将打出倒数第 2 张牌时可喊 UNO' };
    }
    return { valid: true };
  }

  if (action.type === 'CATCH_UNO') {
    if (!config.strictUnoPenalty) {
      return { valid: false, code: 'PENALTY_DISABLED', reason: '当前规则未开启忘喊 UNO 惩罚' };
    }
    const target = action.targetSeat ?? state.unoVulnerableSeat;
    if (
      target === null ||
      target === undefined ||
      target !== state.unoVulnerableSeat ||
      target === seatIndex ||
      (state.hands[target]?.length ?? 0) !== 1
    ) {
      return { valid: false, code: 'NO_VULNERABLE_PLAYER', reason: '当前没有忘喊 UNO 的玩家可举报' };
    }
    return { valid: true };
  }

  if (seatIndex !== state.currentTurn) {
    return { valid: false, code: 'NOT_YOUR_TURN', reason: '还没轮到您的回合' };
  }

  if (action.type === 'KEEP_DRAWN') {
    if (state.drawnCardId === null) {
      return { valid: false, code: 'NO_DRAWN_CARD', reason: '当前没有待保留的刚摸之牌' };
    }
    return { valid: true };
  }

  if (action.type === 'DRAW_CARD') {
    if (state.drawnCardId !== null) {
      return { valid: false, code: 'MUST_DECIDE_DRAWN', reason: '请先决定打出或保留刚摸到的牌' };
    }
    return { valid: true };
  }

  if (action.type === 'PLAY_CARD') {
    const playable = getPlayableCardIds(state, seatIndex, config);
    if (!playable.includes(action.cardId)) {
      return { valid: false, code: 'CARD_NOT_PLAYABLE', reason: '该牌不符合当前颜色、数字或叠加规则' };
    }
    const card = state.hands[seatIndex].find((c) => c.id === action.cardId);
    if (!card) {
      return { valid: false, code: 'CARD_NOT_FOUND', reason: '手牌中未找到该牌' };
    }
    if (card.color === 'wild' && (!action.chosenColor || !VALID_COLORS.has(action.chosenColor))) {
      return { valid: false, code: 'MISSING_WILD_COLOR', reason: '万能牌必须指定下一轮颜色' };
    }
    return { valid: true };
  }

  return { valid: false, code: 'UNKNOWN_ACTION', reason: '未知操作类型' };
}

export function applyUnoAction(
  state: UnoState,
  seatIndex: number,
  action: UnoAction,
  rawConfig?: Partial<UnoConfig>
): { nextState: UnoState; events?: Array<{ type: string; payload?: unknown }> } {
  const config = normalizeUnoConfig(rawConfig);

  if (action.type === 'TOGGLE_TRUSTEE') {
    return { nextState: state };
  }

  const events: Array<{ type: string; payload?: unknown }> = [];
  const hands = state.hands.map((h) => h.slice());
  const unoCalled = state.unoCalled.slice();
  let drawPile = state.drawPile.slice();
  let discardPile = state.discardPile.slice();
  let rngState = state.rngState;
  let activeColor = state.activeColor;
  let direction = state.direction;
  let currentTurn = state.currentTurn;
  let pendingDraw = state.pendingDraw;
  let pendingDrawKind = state.pendingDrawKind;
  let drawnCardId = state.drawnCardId;
  let unoVulnerableSeat = state.unoVulnerableSeat;
  let turnCount = state.turnCount;
  const nextSerial = state.actionSerial + 1;
  let lastAction = state.lastAction;
  let phase = state.phase;
  let winner = state.winner;

  if (action.type === 'CALL_UNO') {
    unoCalled[seatIndex] = true;
    if (unoVulnerableSeat === seatIndex) {
      unoVulnerableSeat = null;
    }
    lastAction = {
      seatIndex,
      kind: 'UNO',
      text: `${seatIndex + 1} 号位喊出 UNO!`,
      serial: nextSerial
    };
    events.push({ type: 'CALL_UNO', payload: { seatIndex } });
  } else if (action.type === 'CATCH_UNO') {
    const target = action.targetSeat ?? state.unoVulnerableSeat!;
    const drawRes = drawCardsFromPile(drawPile, discardPile, rngState, 2);
    drawPile = drawRes.drawPile;
    discardPile = drawRes.discardPile;
    rngState = drawRes.rngState;
    hands[target].push(...drawRes.drawn);
    unoCalled[target] = false;
    unoVulnerableSeat = null;
    lastAction = {
      seatIndex,
      kind: 'CATCH_UNO',
      targetSeat: target,
      drawCount: drawRes.drawn.length,
      text: `忘喊 UNO 被举报！罚摸 ${drawRes.drawn.length} 张`,
      serial: nextSerial
    };
    events.push({ type: 'CATCH_UNO', payload: { catcher: seatIndex, target, count: drawRes.drawn.length } });
  } else if (action.type === 'KEEP_DRAWN') {
    drawnCardId = null;
    if (hands[seatIndex].length !== 1) unoCalled[seatIndex] = false;
    if (unoVulnerableSeat !== seatIndex || hands[seatIndex].length !== 1) {
      unoVulnerableSeat = null;
    }
    turnCount += 1;
    currentTurn = advanceSeat(seatIndex, direction, 1, state.playerCount);
    lastAction = {
      seatIndex,
      kind: 'KEEP',
      text: '保留手牌并过牌',
      serial: nextSerial
    };
    events.push({ type: 'KEEP_DRAWN', payload: { seatIndex } });
  } else if (action.type === 'DRAW_CARD') {
    if (unoVulnerableSeat !== seatIndex) unoVulnerableSeat = null;
    const topCard = discardPile[discardPile.length - 1];

    if (pendingDraw > 0) {
      const penaltyCount = pendingDraw;
      const drawRes = drawCardsFromPile(drawPile, discardPile, rngState, penaltyCount);
      drawPile = drawRes.drawPile;
      discardPile = drawRes.discardPile;
      rngState = drawRes.rngState;
      hands[seatIndex].push(...drawRes.drawn);
      pendingDraw = 0;
      pendingDrawKind = null;
      unoCalled[seatIndex] = false;
      turnCount += 1;
      currentTurn = advanceSeat(seatIndex, direction, 1, state.playerCount);
      lastAction = {
        seatIndex,
        kind: 'DRAW',
        drawCount: drawRes.drawn.length,
        text: `受罚摸 ${drawRes.drawn.length} 张`,
        serial: nextSerial
      };
      events.push({ type: 'PENALTY_DRAW', payload: { seatIndex, count: drawRes.drawn.length } });
    } else if (!config.drawUntilPlayable) {
      const drawRes = drawCardsFromPile(drawPile, discardPile, rngState, 1);
      drawPile = drawRes.drawPile;
      discardPile = drawRes.discardPile;
      rngState = drawRes.rngState;
      const drawn = drawRes.drawn[0];
      if (drawn) {
        hands[seatIndex].push(drawn);
        unoCalled[seatIndex] = false;
        const canImmediatePlay =
          topCard && canPlayCard(drawn, topCard, activeColor, 0, null, config.stackDrawCards);
        if (canImmediatePlay) {
          drawnCardId = drawn.id;
          lastAction = {
            seatIndex,
            kind: 'DRAW',
            drawCount: 1,
            text: '摸到可出牌，选择打出或保留',
            serial: nextSerial
          };
        } else {
          turnCount += 1;
          currentTurn = advanceSeat(seatIndex, direction, 1, state.playerCount);
          lastAction = {
            seatIndex,
            kind: 'DRAW',
            drawCount: 1,
            text: '摸 1 张牌',
            serial: nextSerial
          };
        }
      } else {
        if (hands[seatIndex].length !== 1) unoCalled[seatIndex] = false;
        turnCount += 1;
        currentTurn = advanceSeat(seatIndex, direction, 1, state.playerCount);
        lastAction = {
          seatIndex,
          kind: 'DRAW',
          drawCount: 0,
          text: '牌库已空，过牌',
          serial: nextSerial
        };
      }
      events.push({ type: 'DRAW_CARD', payload: { seatIndex, count: drawRes.drawn.length } });
    } else {
      // Draw until playable or deck exhausted
      let drawnTotal = 0;
      let playableDrawn: UnoCard | null = null;
      while (true) {
        const drawRes = drawCardsFromPile(drawPile, discardPile, rngState, 1);
        drawPile = drawRes.drawPile;
        discardPile = drawRes.discardPile;
        rngState = drawRes.rngState;
        const card = drawRes.drawn[0];
        if (!card) break;
        drawnTotal += 1;
        hands[seatIndex].push(card);
        if (topCard && canPlayCard(card, topCard, activeColor, 0, null, config.stackDrawCards)) {
          playableDrawn = card;
          break;
        }
      }
      if (drawnTotal > 0 || hands[seatIndex].length !== 1) unoCalled[seatIndex] = false;
      if (playableDrawn) {
        drawnCardId = playableDrawn.id;
        lastAction = {
          seatIndex,
          kind: 'DRAW',
          drawCount: drawnTotal,
          text: `连摸 ${drawnTotal} 张后摸到可出牌`,
          serial: nextSerial
        };
      } else {
        turnCount += 1;
        currentTurn = advanceSeat(seatIndex, direction, 1, state.playerCount);
        lastAction = {
          seatIndex,
          kind: 'DRAW',
          drawCount: drawnTotal,
          text: drawnTotal > 0 ? `摸 ${drawnTotal} 张无牌可出` : '牌库已空，过牌',
          serial: nextSerial
        };
      }
      events.push({ type: 'DRAW_CARD', payload: { seatIndex, count: drawnTotal } });
    }
    if (unoVulnerableSeat === seatIndex && hands[seatIndex].length !== 1) {
      unoVulnerableSeat = null;
    }
  } else if (action.type === 'PLAY_CARD') {
    const hand = hands[seatIndex];
    const cardIdx = hand.findIndex((c) => c.id === action.cardId);
    const [card] = hand.splice(cardIdx, 1);
    discardPile.push(card);
    drawnCardId = null;
    if (unoVulnerableSeat !== seatIndex) unoVulnerableSeat = null;

    const chosenColor = card.color === 'wild' ? action.chosenColor! : card.color;
    activeColor = chosenColor;

    // Evaluate UNO state after removing card
    if (hand.length === 0) {
      phase = 'GAME_OVER';
      winner = seatIndex;
      pendingDraw = 0;
      pendingDrawKind = null;
      unoVulnerableSeat = null;
      unoCalled[seatIndex] = true;
      turnCount += 1;
      lastAction = {
        seatIndex,
        kind: 'PLAY',
        card,
        chosenColor: card.color === 'wild' ? chosenColor : undefined,
        text: `打出 ${formatCardLabel(card)} 并清空手牌获胜！`,
        serial: nextSerial
      };
      events.push({ type: 'PLAY_CARD', payload: { seatIndex, card, chosenColor } });
      events.push({ type: 'GAME_OVER', payload: { winner: seatIndex } });
    } else {
      if (hand.length === 1) {
        if (action.callUno || unoCalled[seatIndex] || !config.strictUnoPenalty) {
          unoCalled[seatIndex] = true;
          unoVulnerableSeat = null;
        } else {
          unoCalled[seatIndex] = false;
          unoVulnerableSeat = seatIndex;
        }
      } else {
        unoCalled[seatIndex] = false;
      }

      turnCount += 1;
      let skippedSeat: number | undefined;
      let text = `打出 ${formatCardLabel(card)}`;
      if (card.color === 'wild') {
        text += ` → 变${formatColorLabel(chosenColor)}`;
      }

      if (card.value === 'reverse') {
        direction = (direction * -1) as 1 | -1;
        if (state.playerCount === 2) {
          skippedSeat = advanceSeat(seatIndex, direction, 1, state.playerCount);
          currentTurn = seatIndex;
          text += '（2人反转跳过）';
        } else {
          currentTurn = advanceSeat(seatIndex, direction, 1, state.playerCount);
          text += direction === 1 ? '（顺时针）' : '（逆时针）';
        }
      } else if (card.value === 'skip') {
        skippedSeat = advanceSeat(seatIndex, direction, 1, state.playerCount);
        currentTurn = advanceSeat(seatIndex, direction, 2, state.playerCount);
      } else if (card.value === 'draw2' || card.value === 'wild4') {
        const add = card.value === 'draw2' ? 2 : 4;
        if (config.stackDrawCards) {
          pendingDraw += add;
          pendingDrawKind = card.value;
          currentTurn = advanceSeat(seatIndex, direction, 1, state.playerCount);
          text += `（累计 +${pendingDraw}）`;
        } else {
          const victim = advanceSeat(seatIndex, direction, 1, state.playerCount);
          const drawRes = drawCardsFromPile(drawPile, discardPile, rngState, add);
          drawPile = drawRes.drawPile;
          discardPile = drawRes.discardPile;
          rngState = drawRes.rngState;
          hands[victim].push(...drawRes.drawn);
          unoCalled[victim] = false;
          skippedSeat = victim;
          currentTurn = advanceSeat(seatIndex, direction, 2, state.playerCount);
        }
      } else {
        currentTurn = advanceSeat(seatIndex, direction, 1, state.playerCount);
      }

      lastAction = {
        seatIndex,
        kind: 'PLAY',
        card,
        chosenColor: card.color === 'wild' ? chosenColor : undefined,
        skippedSeat,
        text,
        serial: nextSerial
      };
      events.push({ type: 'PLAY_CARD', payload: { seatIndex, card, chosenColor, skippedSeat } });
    }
  }

  return {
    nextState: {
      ...state,
      hands,
      drawPile,
      discardPile,
      activeColor,
      direction,
      currentTurn,
      pendingDraw,
      pendingDrawKind,
      drawnCardId,
      unoCalled,
      unoVulnerableSeat,
      lastAction,
      turnCount,
      actionSerial: nextSerial,
      rngState,
      phase,
      winner
    },
    events
  };
}

export function buildUnoPlayerView(
  state: UnoState,
  seatIndex: number,
  rawConfig?: Partial<UnoConfig>
): UnoPlayerView {
  const config = normalizeUnoConfig(rawConfig);
  const myHand = (state.hands[seatIndex] ?? []).slice();
  const playableCardIds = getPlayableCardIds(state, seatIndex, config);
  const isMyTurn = state.phase === 'PLAYING' && state.currentTurn === seatIndex;
  const canKeepDrawn = isMyTurn && state.drawnCardId !== null;
  const canDraw = isMyTurn && state.drawnCardId === null;
  const canCallUno =
    state.phase === 'PLAYING' &&
    ((myHand.length === 1 && !state.unoCalled[seatIndex]) ||
      (isMyTurn && myHand.length === 2 && playableCardIds.length > 0 && !state.unoCalled[seatIndex]));
  const canCatchUno =
    state.phase === 'PLAYING' &&
    config.strictUnoPenalty &&
    state.unoVulnerableSeat !== null &&
    state.unoVulnerableSeat !== seatIndex &&
    (state.hands[state.unoVulnerableSeat]?.length ?? 0) === 1;

  const revealedHands: Record<number, UnoCard[]> | null =
    state.phase === 'GAME_OVER'
      ? Object.fromEntries(state.hands.map((hand, idx) => [idx, hand.slice()]))
      : null;

  return {
    mySeat: seatIndex,
    playerCount: state.playerCount,
    myHand,
    cardCounts: state.hands.map((h) => h.length),
    discardTop: state.discardPile[state.discardPile.length - 1],
    recentDiscards: state.discardPile.slice(-4),
    drawPileCount: state.drawPile.length,
    activeColor: state.activeColor,
    direction: state.direction,
    currentTurn: state.currentTurn,
    pendingDraw: state.pendingDraw,
    pendingDrawKind: state.pendingDrawKind,
    drawnPlayableCardId: isMyTurn ? state.drawnCardId : null,
    unoCalled: state.unoCalled.slice(),
    unoVulnerableSeat: state.unoVulnerableSeat,
    lastAction: state.lastAction,
    turnCount: state.turnCount,
    phase: state.phase,
    winner: state.winner,
    playableCardIds,
    canDraw,
    canKeepDrawn,
    canCallUno,
    canCatchUno,
    revealedHands
  };
}

export function isUnoGameOver(state: UnoState): boolean {
  return state.phase === 'GAME_OVER';
}

export function buildUnoSettlement(state: UnoState): UnoSettlement {
  const winnerSeat = state.winner ?? 0;
  const seatScores = state.hands.map((hand, seatIndex) => ({
    seatIndex,
    cardsLeft: hand.length,
    handPoints: calculateHandPoints(hand)
  }));

  const winnerPoints = seatScores.reduce(
    (sum, item) => (item.seatIndex === winnerSeat ? sum : sum + item.handPoints),
    0
  );

  const sorted = seatScores.slice().sort((a, b) => {
    if (a.seatIndex === winnerSeat) return -1;
    if (b.seatIndex === winnerSeat) return 1;
    if (a.cardsLeft !== b.cardsLeft) return a.cardsLeft - b.cardsLeft;
    return a.handPoints - b.handPoints;
  });

  return {
    summary: `${winnerSeat + 1} 号位获胜 · 本局赢得 ${winnerPoints} 分`,
    winners: [winnerSeat],
    rankings: sorted.map((item, idx) => ({
      seatIndex: item.seatIndex,
      rank: idx + 1,
      label:
        item.seatIndex === winnerSeat
          ? `胜出 (+${winnerPoints} 分)`
          : `余 ${item.cardsLeft} 张 (${item.handPoints} 分)`
    })),
    winnerSeat,
    winnerPoints,
    seatScores,
    turnCount: state.turnCount,
    durationMs: Math.max(0, Date.now() - state.startedAt)
  };
}
