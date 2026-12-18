import { findStraightFlushes } from '@/games/guandan/engine/hints';
import { describe, expect, it } from 'vitest';
import {
  applyGuandanAction,
  buildGuandanPlayerView,
  canBeatPattern,
  computeGuandanAiAction,
  createDoubleDeck,
  createInitialGuandanState,
  dealFourHands,
  DEFAULT_GUANDAN_CONFIG,
  evaluateBestPattern,
  evaluateCandidates,
  getPlayHints,
  shuffleDeck,
  sortHand,
  validateGuandanAction,
  type Card,
  type GuandanConfig,
  type LevelRank,
  type Rank,
  type Suit
} from '@/games/guandan';

function c(suit: Suit, rank: Rank, deckIndex: 0 | 1 = 0): Card {
  return { id: `${deckIndex}_${suit}_${rank}`, suit, rank, deckIndex };
}

describe('Guandan Deck & Dealing', () => {
  it('creates 108 unique cards and deals 27 per player', () => {
    const deck = createDoubleDeck();
    expect(deck).toHaveLength(108);
    expect(new Set(deck.map((x) => x.id)).size).toBe(108);

    const shuffled = shuffleDeck(deck, 42);
    const hands = dealFourHands(shuffled);
    expect(hands.map((h) => h.length)).toEqual([27, 27, 27, 27]);
  });
});

describe('Guandan Pattern Evaluation & Wildcards (癞子)', () => {
  const cfg: GuandanConfig = { ...DEFAULT_GUANDAN_CONFIG };
  const lvl: LevelRank = 5; // 红桃5为癞子

  it('recognizes single, pair, triple, full house, straight, tube, plate, bombs, straight flush, four jokers', () => {
    expect(evaluateBestPattern([c('spades', 14)], lvl, cfg)?.type).toBe('SINGLE');
    expect(evaluateBestPattern([c('spades', 9), c('clubs', 9)], lvl, cfg)?.type).toBe('PAIR');
    expect(evaluateBestPattern([c('spades', 8), c('clubs', 8), c('diamonds', 8)], lvl, cfg)?.type).toBe('TRIPLE');
    expect(
      evaluateBestPattern([c('spades', 7), c('clubs', 7), c('diamonds', 7), c('spades', 3), c('clubs', 3)], lvl, cfg)
        ?.type
    ).toBe('FULL_HOUSE');
    expect(
      evaluateBestPattern(
        [c('spades', 14), c('clubs', 2), c('diamonds', 3), c('spades', 4), c('clubs', 6)],
        lvl,
        cfg
      )
    ).toBeNull();
    expect(
      evaluateBestPattern(
        [c('spades', 14), c('clubs', 2), c('diamonds', 3), c('spades', 4), c('clubs', 5)],
        lvl,
        cfg
      )?.type
    ).toBe('STRAIGHT');
    expect(
      evaluateBestPattern(
        [c('spades', 12), c('clubs', 13), c('diamonds', 14), c('spades', 2), c('clubs', 3)],
        lvl,
        cfg
      )
    ).toBeNull(); // QKA23 is illegal
    expect(
      evaluateBestPattern(
        [c('spades', 3), c('clubs', 3), c('spades', 4), c('clubs', 4), c('spades', 6), c('clubs', 6)],
        lvl,
        cfg
      )
    ).toBeNull();
    expect(
      evaluateBestPattern(
        [c('spades', 3), c('clubs', 3), c('spades', 4), c('clubs', 4), c('spades', 5), c('clubs', 5)],
        2,
        cfg
      )?.type
    ).toBe('TUBE');
    expect(
      evaluateBestPattern(
        [c('spades', 7), c('clubs', 7), c('diamonds', 7), c('spades', 8), c('clubs', 8), c('diamonds', 8)],
        lvl,
        cfg
      )?.type
    ).toBe('PLATE');
    expect(
      evaluateBestPattern(
        [c('spades', 10), c('spades', 11), c('spades', 12), c('spades', 13), c('spades', 14)],
        lvl,
        cfg
      )?.type
    ).toBe('STRAIGHT_FLUSH');
    expect(
      evaluateBestPattern(
        [c('joker', 15, 0), c('joker', 15, 1), c('joker', 16, 0), c('joker', 16, 1)],
        lvl,
        cfg
      )?.type
    ).toBe('FOUR_JOKERS');
  });

  it('uses wildcards (癞子) properly and forbids pairing wildcards with jokers', () => {
    const wild = c('hearts', 5);
    // Wild + single K -> Pair of K
    const pairK = evaluateBestPattern([c('spades', 13), wild], lvl, cfg);
    expect(pairK?.type).toBe('PAIR');
    expect(pairK?.primaryRank).toBe(13);

    // Wild + Red Joker -> INVALID
    expect(evaluateBestPattern([c('joker', 16), wild], lvl, cfg)).toBeNull();

    // Wild completes Spades Straight Flush (7♠ 8♠ 9♠ 10♠ + ♥5 -> 7..J♠)
    const sf = evaluateBestPattern(
      [c('spades', 7), c('spades', 8), c('spades', 9), c('spades', 10), wild],
      lvl,
      cfg
    );
    expect(sf?.type).toBe('STRAIGHT_FLUSH');
    expect(sf?.primaryRank).toBe(7); // 7-8-9-10-J

    // Wild + 8,8,9,9 -> Full house chooses 99988 over 88899
    const fh = evaluateBestPattern(
      [c('spades', 8), c('clubs', 8), c('spades', 9), c('clubs', 9), wild],
      lvl,
      cfg
    );
    expect(fh?.type).toBe('FULL_HOUSE');
    expect(fh?.primaryRank).toBe(9);

    // Level 5 wild + 5,5,8,8 -> 5 is levelRank (power 90 > 8), so triple 5 beats triple 8
    const fhLevel = evaluateCandidates(
      [c('spades', 5), c('clubs', 5), c('spades', 8), c('clubs', 8), wild],
      5,
      cfg
    );
    expect(fhLevel[0]?.type).toBe('FULL_HOUSE');
    expect(fhLevel[0]?.primaryRank).toBe(90);

    // 4-bomb + wild -> 5-bomb
    const bomb5 = evaluateBestPattern(
      [c('spades', 4), c('clubs', 4), c('diamonds', 4), c('hearts', 4), wild],
      lvl,
      cfg
    );
    expect(bomb5?.type).toBe('BOMB');
    expect(bomb5?.bombPower).toBe(5);
  });

  it('enforces exact bomb hierarchy: Four Jokers > 6-bomb > Straight Flush > 5-bomb > 4-bomb > level card > A', () => {
    const fourJokers = evaluateBestPattern(
      [c('joker', 15, 0), c('joker', 15, 1), c('joker', 16, 0), c('joker', 16, 1)],
      lvl,
      cfg
    )!;
    const bomb6 = evaluateBestPattern(
      [c('spades', 2, 0), c('clubs', 2, 0), c('diamonds', 2, 0), c('hearts', 2, 0), c('spades', 2, 1), c('clubs', 2, 1)],
      lvl,
      cfg
    )!;
    const sf = evaluateBestPattern(
      [c('spades', 2), c('spades', 3), c('spades', 4), c('spades', 5), c('spades', 6)],
      lvl,
      cfg
    )!;
    const bomb5 = evaluateBestPattern(
      [c('spades', 14, 0), c('clubs', 14, 0), c('diamonds', 14, 0), c('hearts', 14, 0), c('spades', 14, 1)],
      lvl,
      cfg
    )!;
    const bomb4 = evaluateBestPattern(
      [c('spades', 5, 0), c('clubs', 5, 0), c('diamonds', 5, 0), c('spades', 5, 1)],
      lvl,
      cfg
    )!;
    const bomb4Ace = evaluateBestPattern(
      [c('spades', 14, 0), c('clubs', 14, 0), c('diamonds', 14, 0), c('hearts', 14, 0)],
      lvl,
      cfg
    )!;

    expect(canBeatPattern(fourJokers, bomb6)).toBe(true);
    expect(canBeatPattern(bomb6, sf)).toBe(true);
    expect(canBeatPattern(sf, bomb5)).toBe(true);
    expect(canBeatPattern(bomb5, bomb4)).toBe(true);
    expect(canBeatPattern(bomb4, bomb4Ace)).toBe(true); // levelRank 5 > A
    expect(canBeatPattern(bomb4Ace, bomb4)).toBe(false);
  });

  it('supports extended straight only when configured', () => {
    const sixStraight = [
      c('spades', 3),
      c('clubs', 4),
      c('diamonds', 5),
      c('hearts', 6),
      c('spades', 7),
      c('clubs', 8)
    ];
    expect(evaluateBestPattern(sixStraight, 2, { ...cfg, allowExtendedStraight: false })).toBeNull();
    expect(evaluateBestPattern(sixStraight, 2, { ...cfg, allowExtendedStraight: true })?.type).toBe('STRAIGHT');
  });
});

describe('Guandan Hints, Sorting, State Machine, Jiefeng, Tribute & Pass A', () => {
  it('computes accurate play hints including wildcards and bombs', () => {
    const hand = [
      c('spades', 4),
      c('clubs', 9),
      c('hearts', 5), // wild
      c('spades', 10),
      c('clubs', 10),
      c('diamonds', 10),
      c('hearts', 10)
    ];
    const target = evaluateBestPattern([c('spades', 7), c('clubs', 7)], 5, DEFAULT_GUANDAN_CONFIG)!;
    const hints = getPlayHints(hand, target, 5, DEFAULT_GUANDAN_CONFIG);
    // Should suggest Pair 9 (via 9 + wild) and Bomb 10
    expect(hints.some((h) => h.pattern.type === 'PAIR' && h.pattern.primaryRank === 9)).toBe(true);
    expect(hints.some((h) => h.pattern.type === 'BOMB')).toBe(true);

    const sorted = sortHand(hand, 'smart', 5);
    expect(sorted).toHaveLength(7);
  });

  it.each([
    { startingCount: 12, remainingCount: 11, reports: false },
    { startingCount: 11, remainingCount: 10, reports: true },
    { startingCount: 10, remainingCount: 9, reports: true },
    { startingCount: 1, remainingCount: 0, reports: true }
  ])('checks the card count after a play ($startingCount to $remainingCount)', ({ startingCount, remainingCount, reports }) => {
    const state = createInitialGuandanState(DEFAULT_GUANDAN_CONFIG, 100);
    state.currentTurn = 0;
    state.hands[0] = state.hands[0].slice(0, startingCount);
    const result = applyGuandanAction(state, 0, { type: 'PLAY', cardIds: [state.hands[0][0].id] }, DEFAULT_GUANDAN_CONFIG);
    const notice = result.events.find((event) => event.type === 'CARDS_REMAINING');
    if (reports) {
      expect(notice?.payload).toMatchObject({ seatIndex: 0, remainingCount });
    } else {
      expect(notice).toBeUndefined();
    }
  });

  it('includes the remaining card count in a bomb announcement', () => {
    const state = createInitialGuandanState(DEFAULT_GUANDAN_CONFIG, 100);
    const bomb = [c('spades', 9), c('clubs', 9), c('diamonds', 9), c('hearts', 9)];
    state.hands[0] = [...bomb, c('spades', 5)];
    state.currentTurn = 0;
    const result = applyGuandanAction(state, 0, { type: 'PLAY', cardIds: bomb.map((card) => card.id) }, DEFAULT_GUANDAN_CONFIG);
    expect(result.events).toEqual([
      { type: 'BOMB_PLAYED', payload: expect.objectContaining({ seatIndex: 0, remainingCount: 1 }) }
    ]);
  });

  it('handles teammate Jiefeng when finishing player leads and all others pass', () => {
    const cfg = { ...DEFAULT_GUANDAN_CONFIG };
    const state = createInitialGuandanState(cfg, 100);
    // Give seat 0 just one card; give seats 1,2,3 cards so round does not end yet
    state.hands = [
      [c('spades', 14)],
      [c('spades', 3), c('clubs', 4)],
      [c('spades', 6), c('clubs', 7)],
      [c('spades', 8), c('clubs', 9)]
    ];
    state.currentTurn = 0;
    state.lastPlay = null;

    let res = applyGuandanAction(state, 0, { type: 'PLAY', cardIds: ['0_spades_14'] }, cfg);
    expect(res.nextState.finishedOrder).toEqual([0]);
    expect(res.nextState.currentTurn).toBe(1);

    res = applyGuandanAction(res.nextState, 1, { type: 'PASS' }, cfg);
    res = applyGuandanAction(res.nextState, 2, { type: 'PASS' }, cfg);
    res = applyGuandanAction(res.nextState, 3, { type: 'PASS' }, cfg);
    // Teammate of seat 0 is seat 2 -> seat 2 should receive Jiefeng lead
    expect(res.nextState.currentTurn).toBe(2);
    expect(res.nextState.lastPlay).toBeNull();
  });

  it('handles Pass A and resets to 2 after 3 failed A attempts', () => {
    const cfg: GuandanConfig = { ...DEFAULT_GUANDAN_CONFIG, startLevel: 14, mustPassAMaxTries: 3 };
    let state = createInitialGuandanState(cfg, 7);
    state.declaringTeam = 0;
    state.teamLevels = [14, 4];

    // Simulate 3 failed A attempts (team 0 wins 1+4 draw -> cannot pass A under 'notLast')
    for (let attempt = 1; attempt <= 3; attempt++) {
      state.phase = 'PLAYING';
      state.finishedOrder = [];
      state.hands = [
        [c('spades', 3)],
        [c('spades', 4)],
        [c('spades', 2), c('clubs', 2)],
        [c('spades', 5)]
      ];
      state.currentTurn = 0;
      state.lastPlay = null;
      // Seat 0 finishes 1st, then seat 1 finishes 2nd, seat 2 passes, seat 3 finishes 3rd -> seat 2 is 4th (1+4 draw)
      let r = applyGuandanAction(state, 0, { type: 'PLAY', cardIds: ['0_spades_3'] }, cfg);
      r = applyGuandanAction(r.nextState, 1, { type: 'PLAY', cardIds: ['0_spades_4'] }, cfg);
      r = applyGuandanAction(r.nextState, 2, { type: 'PASS' }, cfg);
      r = applyGuandanAction(r.nextState, 3, { type: 'PLAY', cardIds: ['0_spades_5'] }, cfg);
      state = r.nextState;
      if (attempt < 3) {
        expect(state.teamLevels[0]).toBe(14);
        expect(state.teamATries[0]).toBe(attempt);
      } else {
        expect(state.teamLevels[0]).toBe(2);
        expect(state.teamATries[0]).toBe(0);
        expect(state.lastRoundSettlement?.resetToTwo).toBe(true);
      }
    }
  });

  it('enforces tribute, return tribute, and anti-tribute rules', () => {
    const cfg: GuandanConfig = { ...DEFAULT_GUANDAN_CONFIG };
    let state = createInitialGuandanState(cfg, 123);
    // Force round 1 end as Single Down (0 finishes 1st, 1 finishes 2nd, 2 finishes 3rd -> 3 is 4th)
    state.hands = [
      [c('spades', 10)],
      [c('spades', 11)],
      [c('spades', 12)],
      [c('spades', 3), c('clubs', 3)]
    ];
    state.currentTurn = 0;
    let res = applyGuandanAction(state, 0, { type: 'PLAY', cardIds: ['0_spades_10'] }, cfg);
    res = applyGuandanAction(res.nextState, 1, { type: 'PLAY', cardIds: ['0_spades_11'] }, cfg);
    res = applyGuandanAction(res.nextState, 2, { type: 'PLAY', cardIds: ['0_spades_12'] }, cfg);
    expect(res.nextState.phase).toBe('ROUND_END');
    expect(res.nextState.teamLevels).toEqual([4, 2]); // Single Down +2

    // Start round 2 with seed where seat 3 does not have 2 big jokers
    res = applyGuandanAction(res.nextState, 0, { type: 'NEXT_ROUND' }, cfg, 555);
    if (res.nextState.phase === 'TRIBUTE') {
      const giver = res.nextState.currentTurn;
      expect(giver).toBe(3);
      // Giving a small card should be rejected
      const nonWilds = res.nextState.hands[giver].filter(
        (card) => !(card.suit === 'hearts' && card.rank === res.nextState.levelRank)
      );
      const minCard = nonWilds.reduce((a, b) => (a.rank < b.rank ? a : b));
      const badCheck = validateGuandanAction(res.nextState, giver, { type: 'TRIBUTE', cardId: minCard.id }, cfg);
      if (minCard.rank < 14) {
        expect(badCheck.valid).toBe(false);
      }
      // AI tribute & return tribute completes cleanly
      const tribAct = computeGuandanAiAction(buildGuandanPlayerView(res.nextState, giver), giver, cfg)!;
      expect(validateGuandanAction(res.nextState, giver, tribAct, cfg).valid).toBe(true);
      res = applyGuandanAction(res.nextState, giver, tribAct, cfg);
      expect(res.nextState.phase).toBe('RETURN_TRIBUTE');
      const receiver = res.nextState.currentTurn;
      const retAct = computeGuandanAiAction(buildGuandanPlayerView(res.nextState, receiver), receiver, cfg)!;
      expect(validateGuandanAction(res.nextState, receiver, retAct, cfg).valid).toBe(true);
      res = applyGuandanAction(res.nextState, receiver, retAct, cfg);
      expect(res.nextState.phase).toBe('PLAYING');
    }
  });

  it('never leaks other players hidden cards in getPlayerView and AI only uses playerView', () => {
    const cfg = { ...DEFAULT_GUANDAN_CONFIG };
    const state = createInitialGuandanState(cfg, 2026);
    const view0 = buildGuandanPlayerView(state, 0);
    const serialized = JSON.stringify(view0);

    for (const card of state.hands[1]) expect(serialized).not.toContain(card.id);
    for (const card of state.hands[2]) expect(serialized).not.toContain(card.id);
    for (const card of state.hands[3]) expect(serialized).not.toContain(card.id);

    const aiAction = computeGuandanAiAction(view0, 0, cfg);
    expect(aiAction).not.toBeNull();
    expect(validateGuandanAction(state, 0, aiAction!, cfg).valid).toBe(true);
  });

  it('plays a complete full game with 4 local rule-based AIs without stalling or invalid moves', () => {
    const cfg = { ...DEFAULT_GUANDAN_CONFIG };
    let state = createInitialGuandanState(cfg, 999);
    let steps = 0;

    while (state.phase !== 'MATCH_END' && steps < 4000) {
      if (state.phase === 'ROUND_END') {
        const res = applyGuandanAction(state, 0, { type: 'NEXT_ROUND' }, cfg, 999 + steps);
        state = res.nextState;
        steps++;
        continue;
      }

      const actor = state.currentTurn;
      const view = buildGuandanPlayerView(state, actor);
      const action = computeGuandanAiAction(view, actor, cfg);
      expect(action).not.toBeNull();
      const check = validateGuandanAction(state, actor, action!, cfg);
      expect(check.valid).toBe(true);
      const res = applyGuandanAction(state, actor, action!, cfg);
      state = res.nextState;
      steps++;
    }

    expect(state.phase).toBe('MATCH_END');
    expect(state.matchWinnerTeam).not.toBeNull();
    expect(state.roundHistory.length).toBeGreaterThan(0);
  });

  it('tracks independent per-seat play slots during a trick and resets on a new lead', () => {
    const cfg = { ...DEFAULT_GUANDAN_CONFIG };
    const state = createInitialGuandanState(cfg, 101);
    state.hands = [
      [c('spades', 3), c('clubs', 9)],
      [c('spades', 5), c('clubs', 6)],
      [c('spades', 7), c('clubs', 8)],
      [c('spades', 10), c('clubs', 11)]
    ];
    state.currentTurn = 0;
    state.lastPlay = null;
    state.seatPlays = [null, null, null, null];

    let res = applyGuandanAction(state, 0, { type: 'PLAY', cardIds: ['0_spades_3'] }, cfg);
    expect(res.nextState.seatPlays[0]).toMatchObject({ type: 'PLAY' });
    expect(res.nextState.seatPlays[1]).toBeNull();

    res = applyGuandanAction(res.nextState, 1, { type: 'PLAY', cardIds: ['0_spades_5'] }, cfg);
    expect(res.nextState.seatPlays[0]).toMatchObject({ type: 'PLAY' });
    expect(res.nextState.seatPlays[1]).toMatchObject({ type: 'PLAY' });

    res = applyGuandanAction(res.nextState, 2, { type: 'PASS' }, cfg);
    res = applyGuandanAction(res.nextState, 3, { type: 'PASS' }, cfg);
    expect(res.nextState.seatPlays[2]).toEqual({ type: 'PASS' });
    expect(res.nextState.seatPlays[3]).toEqual({ type: 'PASS' });

    // Seat 1 won the trick; Seat 0 passes to return lead to Seat 1
    res = applyGuandanAction(res.nextState, 0, { type: 'PASS' }, cfg);
    expect(res.nextState.lastPlay).toBeNull();
    expect(res.nextState.currentTurn).toBe(1);
    // Previous trick slots stay visible until Seat 1 leads the next trick
    expect(res.nextState.seatPlays[0]).toEqual({ type: 'PASS' });
    expect(res.nextState.seatPlays[1]).toMatchObject({ type: 'PLAY' });

    // When Seat 1 leads the new trick, other seats' slots clear
    res = applyGuandanAction(res.nextState, 1, { type: 'PLAY', cardIds: ['0_clubs_6'] }, cfg);
    expect(res.nextState.seatPlays[0]).toBeNull();
    expect(res.nextState.seatPlays[1]).toMatchObject({ type: 'PLAY' });
    expect(res.nextState.seatPlays[2]).toBeNull();
    expect(res.nextState.seatPlays[3]).toBeNull();
  });
});

describe('Straight flush arrangement', () => {
  it('finds overlapping windows and can reuse the second deck after grouping', () => {
    const run = ([3,4,5,6,7,8] as Rank[]).map(r => c('clubs', r));
    const other = run.slice(0,5).map(card => c('clubs', card.rank, 1));
    const hand = [...run, ...other];
    const matches = findStraightFlushes(hand, 2, DEFAULT_GUANDAN_CONFIG);
    expect(matches).toEqual([run.slice(0,5), run.slice(1)]);
    expect(findStraightFlushes(hand.filter(card => !matches[0].includes(card)), 2, DEFAULT_GUANDAN_CONFIG)[0]).toEqual(other);
  });

  it('shows a wild completion only once even when it fits multiple windows', () => {
    const hand = [c('clubs', 4), c('clubs', 5), c('clubs', 6), c('clubs', 7), c('hearts', 2)];
    expect(findStraightFlushes(hand, 2, DEFAULT_GUANDAN_CONFIG)).toEqual([hand]);
    expect(findStraightFlushes(hand.slice(0,4), 2, DEFAULT_GUANDAN_CONFIG)).toEqual([]);
  });
});

describe('Guandan Pass-A Declaring Team & Public Tribute Visibility', () => {
  it('keeps the A-attempt active when declaring team loses to a sub-A opponent and demotes after 3 failures', () => {
    const cfg: GuandanConfig = { ...DEFAULT_GUANDAN_CONFIG, mustPassAMaxTries: 3 };
    let state = createInitialGuandanState(cfg, 10);
    state.teamLevels = [14, 7];
    state.declaringTeam = 0;
    state.levelRank = 14;

    // Round 1 & 2: Team 1 wins 1+2 (+3 each time -> 10 -> 13), Team 0 fails A twice but stays declaring A
    for (let attempt = 1; attempt <= 2; attempt++) {
      state.phase = 'PLAYING';
      state.finishedOrder = [];
      state.hands = [
        [c('spades', 4), c('clubs', 4)],
        [c('spades', 3)],
        [c('spades', 5), c('clubs', 5)],
        [c('spades', 6)]
      ];
      state.currentTurn = 1;
      state.lastPlay = null;
      let r = applyGuandanAction(state, 1, { type: 'PLAY', cardIds: ['0_spades_3'] }, cfg);
      r = applyGuandanAction(r.nextState, 2, { type: 'PASS' }, cfg);
      r = applyGuandanAction(r.nextState, 3, { type: 'PLAY', cardIds: ['0_spades_6'] }, cfg);
      state = r.nextState;
      expect(state.phase).toBe('ROUND_END');
      expect(state.teamLevels[0]).toBe(14);
      expect(state.teamATries[0]).toBe(attempt);
      expect(state.declaringTeam).toBe(0);
      expect(state.lastRoundSettlement?.passedA).toBe(false);
    }

    // Round 3: Team 1 (at 13) wins 1+4 (+1 -> 14), Team 0 reaches 3 failed A attempts -> demotes to 2 and Team 1 takes over A
    state.phase = 'PLAYING';
    state.finishedOrder = [];
    state.hands = [
      [c('spades', 9)],
      [c('spades', 3)],
      [c('spades', 5)],
      [c('spades', 6), c('clubs', 6)]
    ];
    state.currentTurn = 1;
    state.lastPlay = null;
    let r = applyGuandanAction(state, 1, { type: 'PLAY', cardIds: ['0_spades_3'] }, cfg);
    r = applyGuandanAction(r.nextState, 2, { type: 'PLAY', cardIds: ['0_spades_5'] }, cfg);
    r = applyGuandanAction(r.nextState, 3, { type: 'PASS' }, cfg);
    r = applyGuandanAction(r.nextState, 0, { type: 'PLAY', cardIds: ['0_spades_9'] }, cfg);
    expect(r.nextState.teamLevels).toEqual([2, 14]);
    expect(r.nextState.teamATries).toEqual([0, 0]);
    expect(r.nextState.declaringTeam).toBe(1);
    expect(r.nextState.lastRoundSettlement?.resetToTwo).toBe(true);
    expect(r.nextState.lastRoundSettlement?.passedA).toBe(false);
  });

  it('does not penalize or falsely crown non-declaring team when both teams are at A', () => {
    const cfg: GuandanConfig = { ...DEFAULT_GUANDAN_CONFIG, mustPassAMaxTries: 1 };
    const state = createInitialGuandanState(cfg, 11);
    state.teamLevels = [14, 14];
    state.declaringTeam = 0;
    state.levelRank = 14;
    state.hands = [
      [c('spades', 9)],
      [c('spades', 3)],
      [c('spades', 5)],
      [c('spades', 6), c('clubs', 6)]
    ];
    state.currentTurn = 1;
    state.lastPlay = null;

    // Team 1 wins 1+4 while Team 0 was declaring A -> Team 0 fails A & drops to 2, Team 1 neither wins match nor gets penalized
    let r = applyGuandanAction(state, 1, { type: 'PLAY', cardIds: ['0_spades_3'] }, cfg);
    r = applyGuandanAction(r.nextState, 2, { type: 'PLAY', cardIds: ['0_spades_5'] }, cfg);
    r = applyGuandanAction(r.nextState, 3, { type: 'PASS' }, cfg);
    r = applyGuandanAction(r.nextState, 0, { type: 'PLAY', cardIds: ['0_spades_9'] }, cfg);

    expect(r.nextState.phase).toBe('ROUND_END');
    expect(r.nextState.teamLevels).toEqual([2, 14]);
    expect(r.nextState.declaringTeam).toBe(1);
    expect(r.nextState.lastRoundSettlement?.passedA).toBe(false);
  });

  it('exposes tribute and return-tribute cards publicly to all 4 seats in playerView', () => {
    const cfg: GuandanConfig = { ...DEFAULT_GUANDAN_CONFIG };
    const state = createInitialGuandanState(cfg, 12);
    state.phase = 'RETURN_TRIBUTE';
    state.hands = [
      [c('spades', 4), c('clubs', 5), c('diamonds', 14)],
      [c('spades', 6)],
      [c('spades', 7)],
      [c('spades', 8)]
    ];
    state.tributeTasks = [
      { fromSeat: 3, toSeat: 0, tributeCard: c('diamonds', 14), returnedCard: null }
    ];
    state.currentTurn = 0;

    const res = applyGuandanAction(state, 0, { type: 'RETURN_TRIBUTE', cardId: '0_spades_4' }, cfg);
    for (const seat of [0, 1, 2, 3]) {
      const view = buildGuandanPlayerView(res.nextState, seat);
      expect(view.tributeTasks[0].tributeCard?.id).toBe('0_diamonds_14');
      expect(view.tributeTasks[0].returnedCardVisibleToMe?.id).toBe('0_spades_4');
      expect(view.tributeNotice?.tasks[0].returnedCard?.id).toBe('0_spades_4');
    }
  });
});
