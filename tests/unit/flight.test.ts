import { expect, test } from 'vitest';
import { flightModule as game, finish } from '../../src/games/flight';

const rules = game.defaultConfig;
function move(start: number, dice: number, opponent = -1) {
  const state = game.initState(rules);
  state.dice = dice;
  state.choices = [0];
  state.planes[0] = start;
  state.planes[4] = state.planes[5] = opponent;
  return game.applyAction(state, 0, { type: 'MOVE', plane: 0 }, rules).nextState;
}

test('captures the full stack only at the final landing', () => {
  const result = move(13, 3, 15);
  expect(result.planes[0]).toBe(28);
  expect(result.move?.hits).toEqual([4, 5]);
  expect(result.planes.slice(4,6)).toEqual([-1,-1]);
  expect(move(13, 3, 3).move?.hits).toEqual([]);
  expect(move(1, 3).planes[0]).toBe(8);
});

test('handles takeoff, extra turns, protected home lanes and bouncing', () => {
  expect(move(-1, 6).turn).toBe(0);
  expect(move(-1, 5).planes[0]).toBe(0);
  expect(move(50, 1, 38).move?.hits).toEqual([]);
  expect(move(54, 4).move?.path).toEqual([55,finish,55,54]);
});

test('AI can finish a full game with legal actions and one winner', () => {
  let state = game.initState(rules);
  for (let i = 0; i < 5000 && !game.isGameOver(state); i++) {
    const seat = state.turn;
    const action = game.computeAiAction(state, seat, rules)!;
    expect(game.validateAction(state, seat, action, rules).valid).toBe(true);
    expect(game.validateAction(state, (seat+1)%4, action, rules).valid).toBe(false);
    state = game.applyAction(state, seat, action, rules).nextState;
  }
  expect(game.isGameOver(state)).toBe(true);
  const [winner] = game.getSettlement(state, rules).winners;
  expect(state.planes.slice(winner*4,winner*4+4)).toEqual([56,56,56,56]);
});

test('normalizes missing takeoff rule and omits bonus-roll message on winning 6', () => {
  const base = game.initState(rules);
  base.dice = 6;
  base.choices = [0];
  base.planes[0] = 50;
  base.planes[1] = 56;
  base.planes[2] = 56;
  base.planes[3] = 56;
  const wonOnSix = game.applyAction(base, 0, { type: 'MOVE', plane: 0 }, rules).nextState;
  expect(game.isGameOver(wonOnSix)).toBe(true);
  expect(wonOnSix.message).not.toContain('再掷一次');

  // Missing/invalid takeoff should fall back to default (5) rather than permanently blocking takeoff
  const rollState = game.initState(rules);
  const badRules = { takeoff: Number.NaN };
  for (let i = 0; i < 40; i++) {
    const rolled = game.applyAction(rollState, 0, { type: 'ROLL' }, badRules).nextState;
    if (rolled.dice >= 5) {
      expect(rolled.choices.length).toBeGreaterThan(0);
      break;
    }
  }
});
