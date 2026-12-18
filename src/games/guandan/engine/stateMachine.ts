import type { ActionValidationResult } from '@/core/game/types';
import { resolvePlayablePattern } from './comparator';
import { createDoubleDeck, dealFourHands, formatRankLabel, getRankPower, isWildCard, shuffleDeck } from './deck';
import type {
  Card,
  GuandanAction,
  GuandanConfig,
  GuandanPlayerView,
  GuandanSettlement,
  GuandanState,
  LevelRank,
  SeatPlaySlot,
  TributeTask
} from '../types';

function nextActiveSeat(fromSeat: number, finishedOrder: number[]): number {
  for (let offset = 1; offset <= 4; offset++) {
    const candidate = (fromSeat + offset) % 4;
    if (!finishedOrder.includes(candidate)) return candidate;
  }
  return fromSeat;
}

export function getMaxNonWildTributePower(hand: Card[], levelRank: LevelRank): number {
  const nonWilds = hand.filter((c) => !isWildCard(c, levelRank));
  if (nonWilds.length === 0) return 0;
  return Math.max(...nonWilds.map((c) => getRankPower(c.rank, levelRank)));
}

export function getValidTributeCards(hand: Card[], levelRank: LevelRank): Card[] {
  const nonWilds = hand.filter((c) => !isWildCard(c, levelRank));
  if (nonWilds.length === 0) return hand;
  const maxPower = Math.max(...nonWilds.map((c) => getRankPower(c.rank, levelRank)));
  return nonWilds.filter((c) => getRankPower(c.rank, levelRank) === maxPower);
}

export function getValidReturnTributeCards(hand: Card[], config: GuandanConfig): Card[] {
  const eligible = hand.filter((c) => c.rank < 15 && c.rank <= config.returnTributeMaxRank);
  if (eligible.length > 0) return eligible;
  const nonJokers = hand.filter((c) => c.rank < 15);
  if (nonJokers.length > 0) {
    const minRank = Math.min(...nonJokers.map((c) => c.rank));
    return nonJokers.filter((c) => c.rank === minRank);
  }
  return hand;
}

export function createInitialGuandanState(config: GuandanConfig, seed?: number): GuandanState {
  const deck = shuffleDeck(createDoubleDeck(), seed);
  const hands = dealFourHands(deck);
  const startLevel = config.startLevel ?? 2;

  return {
    roundNumber: 1,
    phase: 'PLAYING',
    teamLevels: [startLevel, startLevel],
    teamATries: [0, 0],
    declaringTeam: 0,
    levelRank: startLevel,
    hands,
    currentTurn: 0,
    lastPlay: null,
    seatPlays: [null, null, null, null],
    previousTrickSnapshot: null,
    passCount: 0,
    finishedOrder: [],
    pendingJiefengFromSeat: null,
    tributeTasks: [],
    tributeNotice: null,
    roundStartTime: Date.now(),
    turnHistory: [],
    roundHistory: [],
    matchWinnerTeam: null,
    trusteeSeats: [false, false, false, false],
    lastRoundSettlement: null
  };
}

export function validateGuandanAction(
  state: GuandanState,
  seatIndex: number,
  action: GuandanAction,
  config: GuandanConfig
): ActionValidationResult {
  if (seatIndex < 0 || seatIndex > 3) {
    return { valid: false, code: 'INVALID_SEAT', reason: '无效座位号' };
  }

  if (action.type === 'TOGGLE_TRUSTEE') {
    return { valid: true };
  }

  if (action.type === 'NEXT_ROUND') {
    if (state.phase !== 'ROUND_END') {
      return { valid: false, code: 'INVALID_PHASE', reason: '当前不在小局结算阶段' };
    }
    return { valid: true };
  }

  if (state.phase === 'TRIBUTE') {
    const task = state.tributeTasks.find((t) => t.fromSeat === seatIndex && t.tributeCard === null);
    if (!task) {
      return { valid: false, code: 'NOT_YOUR_TURN', reason: '当前无需您进贡' };
    }
    if (action.type !== 'TRIBUTE') {
      return { valid: false, code: 'INVALID_ACTION', reason: '进贡阶段请提交进贡牌' };
    }
    const card = state.hands[seatIndex].find((c) => c.id === action.cardId);
    if (!card) {
      return { valid: false, code: 'CARD_NOT_OWNED', reason: '手牌中不存在该牌' };
    }
    const validCards = getValidTributeCards(state.hands[seatIndex], state.levelRank);
    if (!validCards.some((c) => c.id === card.id)) {
      return { valid: false, code: 'INVALID_TRIBUTE', reason: '必须进贡除癞子外最大的牌' };
    }
    return { valid: true };
  }

  if (state.phase === 'RETURN_TRIBUTE') {
    const task = state.tributeTasks.find((t) => t.toSeat === seatIndex && t.returnedCard === null);
    if (!task) {
      return { valid: false, code: 'NOT_YOUR_TURN', reason: '当前无需您还贡' };
    }
    if (action.type !== 'RETURN_TRIBUTE') {
      return { valid: false, code: 'INVALID_ACTION', reason: '还贡阶段请提交还贡牌' };
    }
    const card = state.hands[seatIndex].find((c) => c.id === action.cardId);
    if (!card) {
      return { valid: false, code: 'CARD_NOT_OWNED', reason: '手牌中不存在该牌' };
    }
    const validCards = getValidReturnTributeCards(state.hands[seatIndex], config);
    if (!validCards.some((c) => c.id === card.id)) {
      return {
        valid: false,
        code: 'INVALID_RETURN_TRIBUTE',
        reason: `还贡牌必须是不超过 ${formatRankLabel(config.returnTributeMaxRank)} 的非王牌`
      };
    }
    return { valid: true };
  }

  if (state.phase !== 'PLAYING') {
    return { valid: false, code: 'INVALID_PHASE', reason: '当前阶段不可出牌' };
  }

  if (state.currentTurn !== seatIndex) {
    return { valid: false, code: 'NOT_YOUR_TURN', reason: '还没轮到您出牌' };
  }

  if (action.type === 'PASS') {
    if (!state.lastPlay || state.lastPlay.seatIndex === seatIndex) {
      return { valid: false, code: 'CANNOT_PASS_FREE_LEAD', reason: '您拥有首出权，不能不出' };
    }
    return { valid: true };
  }

  if (action.type === 'PLAY') {
    if (!action.cardIds || action.cardIds.length === 0) {
      return { valid: false, code: 'EMPTY_PLAY', reason: '请选择要出的牌' };
    }
    const uniqueIds = new Set(action.cardIds);
    if (uniqueIds.size !== action.cardIds.length) {
      return { valid: false, code: 'DUPLICATE_CARDS', reason: '存在重复手牌 ID' };
    }
    const hand = state.hands[seatIndex];
    const selectedCards: Card[] = [];
    for (const id of action.cardIds) {
      const found = hand.find((c) => c.id === id);
      if (!found) {
        return { valid: false, code: 'CARD_NOT_OWNED', reason: '所选牌不属于当前玩家手牌' };
      }
      selectedCards.push(found);
    }

    const target = state.lastPlay && state.lastPlay.seatIndex !== seatIndex ? state.lastPlay.pattern : null;
    const matched = resolvePlayablePattern(
      selectedCards,
      target,
      state.levelRank,
      config,
      action.preferredPatternType
    );
    if (!matched) {
      return {
        valid: false,
        code: 'INVALID_PATTERN',
        reason: target ? '所选牌型不合法或管不上当前桌面牌型' : '所选牌型不合法'
      };
    }
    return { valid: true };
  }

  return { valid: false, code: 'UNKNOWN_ACTION', reason: '不支持的操作' };
}

function finalizeRound(state: GuandanState, config: GuandanConfig): GuandanState {
  const rankings = [...state.finishedOrder];
  // Fill remaining seats in clockwise order if double win occurred
  for (let offset = 1; offset <= 4 && rankings.length < 4; offset++) {
    const s = ((rankings[rankings.length - 1] ?? 0) + offset) % 4;
    if (!rankings.includes(s)) rankings.push(s);
  }

  const first = rankings[0];
  const winningTeam = (first % 2) as 0 | 1;
  const losingTeam = (1 - winningTeam) as 0 | 1;
  const teammate = (first + 2) % 4;
  const teammateRankIdx = rankings.indexOf(teammate); // 1=双上, 2=单下, 3=末游保级

  const upgradeDelta = teammateRankIdx === 1 ? 3 : teammateRankIdx === 2 ? 2 : 1;
  const newLevels: [LevelRank, LevelRank] = [...state.teamLevels] as [LevelRank, LevelRank];
  const newTries: [number, number] = [...state.teamATries] as [number, number];

  let passedA = false;
  let resetToTwo = false;

  // If the losing team was declaring A, record a failed A attempt
  if (state.teamLevels[losingTeam] === 14 && state.declaringTeam === losingTeam) {
    newTries[losingTeam] += 1;
    if (config.mustPassAMaxTries > 0 && newTries[losingTeam] >= config.mustPassAMaxTries) {
      newLevels[losingTeam] = 2;
      newTries[losingTeam] = 0;
      resetToTwo = true;
    }
  }

  if (state.teamLevels[winningTeam] === 14) {
    // Winning team can only pass A when it was declaring A
    if (state.declaringTeam === winningTeam) {
      const ok =
        config.passACondition === 'doubleWinOnly' ? teammateRankIdx === 1 : teammateRankIdx !== 3;
      if (ok) {
        passedA = true;
      } else {
        newTries[winningTeam] += 1;
        if (config.mustPassAMaxTries > 0 && newTries[winningTeam] >= config.mustPassAMaxTries) {
          newLevels[winningTeam] = 2;
          newTries[winningTeam] = 0;
          resetToTwo = true;
        }
      }
    }
  } else {
    const nextLvl = Math.min(14, state.teamLevels[winningTeam] + upgradeDelta) as LevelRank;
    newLevels[winningTeam] = nextLvl;
  }

  // If a team is already at A (and hasn't dropped to 2), continue their A-attempt round
  // unless the winning team also reached A and takes over declaring.
  let nextDeclaringTeam: 0 | 1 = winningTeam;
  if (newLevels[winningTeam] < 14 && newLevels[losingTeam] === 14) {
    nextDeclaringTeam = losingTeam;
  }
  const durationMs = Math.max(1000, Date.now() - state.roundStartTime);
  const rankLabels = ['头游', '二游', '三游', '末游'];
  const tributePreview =
    teammateRankIdx === 1
      ? '下局双上：三游、末游须向头游、二游进贡（双大王可抗贡）'
      : teammateRankIdx === 2
        ? '下局单下：末游须向头游进贡最大牌（双大王可抗贡）'
        : '下局打平（1+4保级）：无需进贡，头游先出';

  const teamName = winningTeam === 0 ? '南北队(座位1&3)' : '东西队(座位2&4)';
  const summary = passedA
    ? `${teamName} 成功过 A，夺得整场胜利！`
    : resetToTwo
      ? `打 A 未过关达到上限，退回打 2 重来`
      : `${teamName} 获胜（${teammateRankIdx === 1 ? '双上 +3' : teammateRankIdx === 2 ? '单下 +2' : '保级 +1'}），下局打 ${formatRankLabel(newLevels[nextDeclaringTeam])}`;

  const settlement: GuandanSettlement = {
    summary,
    winners: [winningTeam === 0 ? 0 : 1, winningTeam === 0 ? 2 : 3],
    rankings: rankings.map((seat, idx) => ({
      seatIndex: seat,
      rank: idx + 1,
      label: rankLabels[idx]
    })),
    roundOverOnly: !passedA,
    roundNumber: state.roundNumber,
    winningTeam,
    upgradeDelta,
    teamLevels: newLevels,
    teamATries: newTries,
    passedA,
    resetToTwo,
    durationMs,
    nextRoundPreview: passedA ? '整场比赛已结束' : tributePreview
  };

  const entry = {
    roundNumber: state.roundNumber,
    levelRank: state.levelRank,
    teamPlayed: state.declaringTeam,
    rankings,
    winningTeam,
    upgradeDelta,
    team0LevelAfter: newLevels[0],
    team1LevelAfter: newLevels[1],
    durationMs,
    passedA,
    resetToTwo,
    tributeSummary: tributePreview
  };

  return {
    ...state,
    phase: passedA ? 'MATCH_END' : 'ROUND_END',
    teamLevels: newLevels,
    teamATries: newTries,
    declaringTeam: nextDeclaringTeam,
    finishedOrder: rankings,
    matchWinnerTeam: passedA ? winningTeam : null,
    roundHistory: [...state.roundHistory, entry],
    lastRoundSettlement: settlement
  };
}

function startNextRound(state: GuandanState, config: GuandanConfig, seed?: number): GuandanState {
  const prev = state.roundHistory[state.roundHistory.length - 1];
  const levelRank = state.teamLevels[state.declaringTeam];
  const hands = dealFourHands(shuffleDeck(createDoubleDeck(), seed));

  const rankings = prev ? prev.rankings : [0, 1, 2, 3];
  const [r0, r1, r2, r3] = rankings;
  const isDoubleWin = r0 % 2 === r1 % 2;
  const isSingleDown = r0 % 2 === r2 % 2;

  let phase: GuandanState['phase'] = 'PLAYING';
  let tributeTasks: TributeTask[] = [];
  let tributeNotice: GuandanState['tributeNotice'] = null;
  let currentTurn = r0;

  if (isDoubleWin || isSingleDown) {
    const losers = isDoubleWin ? [r2, r3] : [r3];
    const bigJokerCounts = losers.map(
      (s) => hands[s].filter((c) => c.rank === 16).length
    );
    const totalBigJokers = bigJokerCounts.reduce((a, b) => a + b, 0);

    let antiTribute = false;
    const antiSeats: number[] = [];
    if (config.antiTributeMode === 'doubleBigJoker' && totalBigJokers >= 2) {
      antiTribute = true;
      losers.forEach((s, i) => {
        if (bigJokerCounts[i] > 0) antiSeats.push(s);
      });
    } else if (config.antiTributeMode === 'singlePlayerDoubleBigJoker') {
      const idx = bigJokerCounts.findIndex((cnt) => cnt >= 2);
      if (idx !== -1) {
        antiTribute = true;
        antiSeats.push(losers[idx]);
      }
    }

    if (antiTribute) {
      tributeNotice = {
        antiTribute: true,
        antiTributeSeats: antiSeats,
        reason: '进贡方摸到双大王，触发抗贡！本局免于进贡，由上局头游先出牌。',
        tasks: []
      };
      phase = 'PLAYING';
      currentTurn = r0;
    } else {
      phase = 'TRIBUTE';
      tributeTasks = isDoubleWin
        ? [
            { fromSeat: r2, toSeat: r0, tributeCard: null, returnedCard: null },
            { fromSeat: r3, toSeat: r1, tributeCard: null, returnedCard: null }
          ]
        : [{ fromSeat: r3, toSeat: r0, tributeCard: null, returnedCard: null }];
      currentTurn = tributeTasks[0].fromSeat;
    }
  } else {
    tributeNotice = {
      antiTribute: false,
      antiTributeSeats: [],
      reason: '上局打平（1+4保级），本局无需进贡，由上局头游先出牌。',
      tasks: []
    };
  }

  return {
    ...state,
    roundNumber: state.roundNumber + 1,
    phase,
    levelRank,
    hands,
    currentTurn,
    lastPlay: null,
    seatPlays: [null, null, null, null],
    previousTrickSnapshot: null,
    passCount: 0,
    finishedOrder: [],
    pendingJiefengFromSeat: null,
    tributeTasks,
    tributeNotice,
    roundStartTime: Date.now(),
    turnHistory: [],
    lastRoundSettlement: null
  };
}

export function applyGuandanAction(
  state: GuandanState,
  seatIndex: number,
  action: GuandanAction,
  config: GuandanConfig,
  nextSeed?: number
): {
  nextState: GuandanState;
  events: Array<{ type: string; payload?: unknown }>;
} {
  const events: Array<{ type: string; payload?: unknown }> = [];

  if (action.type === 'TOGGLE_TRUSTEE') {
    const trusteeSeats = [...state.trusteeSeats] as [boolean, boolean, boolean, boolean];
    trusteeSeats[seatIndex] = action.enabled;
    return {
      nextState: { ...state, trusteeSeats },
      events: [{ type: 'TRUSTEE_CHANGED', payload: { seatIndex, enabled: action.enabled } }]
    };
  }

  if (action.type === 'NEXT_ROUND') {
    const nextState = startNextRound(state, config, nextSeed);
    events.push({ type: 'ROUND_STARTED', payload: { roundNumber: nextState.roundNumber, levelRank: nextState.levelRank } });
    return { nextState, events };
  }

  if (action.type === 'TRIBUTE') {
    const card = state.hands[seatIndex].find((c) => c.id === action.cardId)!;
    const newHands = state.hands.map((h, idx) =>
      idx === seatIndex ? h.filter((c) => c.id !== card.id) : [...h]
    ) as [Card[], Card[], Card[], Card[]];

    const newTasks = state.tributeTasks.map((t) =>
      t.fromSeat === seatIndex && t.tributeCard === null ? { ...t, tributeCard: card } : { ...t }
    );

    const remaining = newTasks.find((t) => t.tributeCard === null);
    if (remaining) {
      return {
        nextState: {
          ...state,
          hands: newHands,
          tributeTasks: newTasks,
          currentTurn: remaining.fromSeat,
          turnHistory: [...state.turnHistory, { seatIndex, action: 'TRIBUTE' as const, cards: [card], label: '进贡' }].slice(-24)
        },
        events: [{ type: 'TRIBUTE_SUBMITTED', payload: { fromSeat: seatIndex, card } }]
      };
    }

    // All tributes submitted! If 2 tasks, ensure 1st place gets the higher-ranked tribute card
    if (newTasks.length === 2 && newTasks[0].tributeCard && newTasks[1].tributeCard) {
      const p0 = getRankPower(newTasks[0].tributeCard.rank, state.levelRank);
      const p1 = getRankPower(newTasks[1].tributeCard.rank, state.levelRank);
      if (p1 > p0) {
        const prevFirst = newTasks[0].toSeat;
        const prevSecond = newTasks[1].toSeat;
        newTasks[0].toSeat = prevSecond;
        newTasks[1].toSeat = prevFirst;
      }
    }

    for (const t of newTasks) {
      if (t.tributeCard) {
        newHands[t.toSeat].push(t.tributeCard);
      }
    }

    return {
      nextState: {
        ...state,
        phase: 'RETURN_TRIBUTE',
        hands: newHands,
        tributeTasks: newTasks,
        currentTurn: newTasks[0].toSeat,
        turnHistory: [...state.turnHistory, { seatIndex, action: 'TRIBUTE' as const, cards: [card], label: '进贡' }].slice(-24)
      },
      events: [{ type: 'TRIBUTE_COMPLETED', payload: { tasks: newTasks } }]
    };
  }

  if (action.type === 'RETURN_TRIBUTE') {
    const card = state.hands[seatIndex].find((c) => c.id === action.cardId)!;
    const newHands = state.hands.map((h, idx) =>
      idx === seatIndex ? h.filter((c) => c.id !== card.id) : [...h]
    ) as [Card[], Card[], Card[], Card[]];

    const newTasks = state.tributeTasks.map((t) =>
      t.toSeat === seatIndex && t.returnedCard === null ? { ...t, returnedCard: card } : { ...t }
    );

    const remaining = newTasks.find((t) => t.returnedCard === null);
    if (remaining) {
      return {
        nextState: {
          ...state,
          hands: newHands,
          tributeTasks: newTasks,
          currentTurn: remaining.toSeat,
          turnHistory: [...state.turnHistory, { seatIndex, action: 'RETURN_TRIBUTE' as const, label: '还贡' }].slice(-24)
        },
        events: [{ type: 'RETURN_TRIBUTE_SUBMITTED', payload: { toSeat: seatIndex } }]
      };
    }

    // Deliver returned cards & determine first player (highest tribute giver)
    let firstLeader = newTasks[0].fromSeat;
    let bestPower = -1;
    for (const t of newTasks) {
      if (t.returnedCard) {
        newHands[t.fromSeat].push(t.returnedCard);
      }
      if (t.tributeCard) {
        const p = getRankPower(t.tributeCard.rank, state.levelRank);
        if (p > bestPower) {
          bestPower = p;
          firstLeader = t.fromSeat;
        }
      }
    }

    const notice = {
      antiTribute: false,
      antiTributeSeats: [],
      reason: `进贡还贡完成，由进贡最大者（座位 ${firstLeader + 1}）率先出牌。`,
      tasks: newTasks
    };

    return {
      nextState: {
        ...state,
        phase: 'PLAYING',
        hands: newHands,
        tributeTasks: newTasks,
        tributeNotice: notice,
        currentTurn: firstLeader,
        turnHistory: [...state.turnHistory, { seatIndex, action: 'RETURN_TRIBUTE' as const, label: '还贡' }].slice(-24)
      },
      events: [{ type: 'RETURN_TRIBUTE_COMPLETED', payload: { firstLeader } }]
    };
  }

  if (action.type === 'PASS') {
    const newPassCount = state.passCount + 1;
    const nextSeat = nextActiveSeat(seatIndex, state.finishedOrder);
    const activeRemaining = 4 - state.finishedOrder.length;
    const newHistory = [...state.turnHistory, { seatIndex, action: 'PASS' as const, label: '不出' }].slice(-24);
    const nextSeatPlays = [...state.seatPlays] as [SeatPlaySlot, SeatPlaySlot, SeatPlaySlot, SeatPlaySlot];
    nextSeatPlays[seatIndex] = { type: 'PASS' };

    // Check Jiefeng (when trick winner already finished)
    if (state.pendingJiefengFromSeat !== null && newPassCount >= activeRemaining) {
      const winnerSeat = state.pendingJiefengFromSeat;
      const teammate = (winnerSeat + 2) % 4;
      let jiefengSeat: number;
      if (config.jiefengTarget === 'teammate' && !state.finishedOrder.includes(teammate)) {
        jiefengSeat = teammate;
      } else {
        jiefengSeat = nextActiveSeat(winnerSeat, state.finishedOrder);
      }

      events.push({ type: 'JIEFENG', payload: { fromSeat: winnerSeat, toSeat: jiefengSeat } });

      return {
        nextState: {
          ...state,
          currentTurn: jiefengSeat,
          previousTrickSnapshot: state.lastPlay,
          lastPlay: null,
          seatPlays: nextSeatPlays,
          passCount: 0,
          pendingJiefengFromSeat: null,
          turnHistory: newHistory
        },
        events
      };
    }

    // Normal trick return to lastPlay owner
    if (state.pendingJiefengFromSeat === null && state.lastPlay && nextSeat === state.lastPlay.seatIndex) {
      return {
        nextState: {
          ...state,
          currentTurn: nextSeat,
          previousTrickSnapshot: state.lastPlay,
          lastPlay: null,
          seatPlays: nextSeatPlays,
          passCount: 0,
          turnHistory: newHistory
        },
        events
      };
    }

    return {
      nextState: {
        ...state,
        currentTurn: nextSeat,
        seatPlays: nextSeatPlays,
        passCount: newPassCount,
        turnHistory: newHistory
      },
      events
    };
  }

  // PLAY action
  const hand = state.hands[seatIndex];
  const playedCards = action.cardIds.map((id) => hand.find((c) => c.id === id)!);
  const target = state.lastPlay && state.lastPlay.seatIndex !== seatIndex ? state.lastPlay.pattern : null;
  const pattern = resolvePlayablePattern(
    playedCards,
    target,
    state.levelRank,
    config,
    action.preferredPatternType
  )!;

  const newHands = state.hands.map((h, idx) =>
    idx === seatIndex ? h.filter((c) => !action.cardIds.includes(c.id)) : [...h]
  ) as [Card[], Card[], Card[], Card[]];

  const newFinishedOrder = [...state.finishedOrder];
  let pendingJiefengFromSeat: number | null = null;
  const remainingCount = newHands[seatIndex].length;

  if (remainingCount === 0) {
    newFinishedOrder.push(seatIndex);
    pendingJiefengFromSeat = seatIndex;
    events.push({ type: 'PLAYER_FINISHED', payload: { seatIndex, order: newFinishedOrder.length } });
  }

  const playNotice = { seatIndex, label: pattern.label, remainingCount };
  if (pattern.type === 'BOMB' || pattern.type === 'FOUR_JOKERS') {
    events.push({ type: 'BOMB_PLAYED', payload: playNotice });
  } else if (pattern.type === 'STRAIGHT_FLUSH') {
    events.push({ type: 'STRAIGHT_FLUSH_PLAYED', payload: playNotice });
  } else if (remainingCount <= 10) {
    events.push({ type: 'CARDS_REMAINING', payload: playNotice });
  }

  const isDoubleWinNow =
    newFinishedOrder.length === 2 && newFinishedOrder[0] % 2 === newFinishedOrder[1] % 2;
  const isRoundDone = isDoubleWinNow || newFinishedOrder.length >= 3;

  const nextSeatPlays: [SeatPlaySlot, SeatPlaySlot, SeatPlaySlot, SeatPlaySlot] =
    state.lastPlay === null
      ? [null, null, null, null]
      : ([...state.seatPlays] as [SeatPlaySlot, SeatPlaySlot, SeatPlaySlot, SeatPlaySlot]);
  nextSeatPlays[seatIndex] = { type: 'PLAY', cards: playedCards, pattern };

  const updatedState: GuandanState = {
    ...state,
    hands: newHands,
    lastPlay: {
      seatIndex,
      cards: playedCards,
      pattern
    },
    seatPlays: nextSeatPlays,
    passCount: 0,
    finishedOrder: newFinishedOrder,
    pendingJiefengFromSeat,
    currentTurn: isRoundDone ? seatIndex : nextActiveSeat(seatIndex, newFinishedOrder),
    turnHistory: [
      ...state.turnHistory,
      { seatIndex, action: 'PLAY' as const, cards: playedCards, label: pattern.label }
    ].slice(-24)
  };

  if (isRoundDone) {
    const settled = finalizeRound(updatedState, config);
    events.push({ type: 'ROUND_ENDED', payload: settled.lastRoundSettlement });
    return { nextState: settled, events };
  }

  return { nextState: updatedState, events };
}

/**
 * Generates a strictly isolated player view.
 * NEVER exposes other seats' cards.
 */
export function buildGuandanPlayerView(
  state: GuandanState,
  seatIndex: number
): GuandanPlayerView {
  const safeSeat = seatIndex >= 0 && seatIndex <= 3 ? seatIndex : 0;
  return {
    mySeat: safeSeat,
    roundNumber: state.roundNumber,
    phase: state.phase,
    teamLevels: state.teamLevels,
    teamATries: state.teamATries,
    declaringTeam: state.declaringTeam,
    levelRank: state.levelRank,
    myHand: seatIndex >= 0 && seatIndex <= 3 ? state.hands[seatIndex] : [],
    cardCounts: [
      state.hands[0].length,
      state.hands[1].length,
      state.hands[2].length,
      state.hands[3].length
    ],
    currentTurn: state.currentTurn,
    lastPlay: state.lastPlay,
    seatPlays: state.seatPlays,
    previousTrickSnapshot: state.previousTrickSnapshot,
    passCount: state.passCount,
    finishedOrder: state.finishedOrder,
    tributeTasks: state.tributeTasks.map((t) => ({
      fromSeat: t.fromSeat,
      toSeat: t.toSeat,
      hasTributed: t.tributeCard !== null,
      hasReturned: t.returnedCard !== null,
      tributeCard: t.tributeCard,
      returnedCardVisibleToMe: t.returnedCard
    })),
    tributeNotice: state.tributeNotice,
    recentLog: state.turnHistory.slice(-10),
    roundHistory: state.roundHistory,
    matchWinnerTeam: state.matchWinnerTeam,
    trusteeSeats: state.trusteeSeats,
    lastRoundSettlement: state.lastRoundSettlement
  };
}
