import type { GameModule } from '@/core/game/types';

export const colors = ['红', '蓝', '黄', '绿'];
export const rollDuration = 1250;
export const finish = 56;
export type Rules = { takeoff: number };
export type Action = { type: 'ROLL' } | { type: 'MOVE'; plane: number };
export interface FlightState {
  planes: number[]; // Four per seat. -1 = hangar, 0..50 = circuit, 51..56 = home lane.
  turn: number;
  dice: number;
  roller: number;
  choices: number[];
  serial: number;
  message: string;
  move: { plane: number; path: number[]; hits: number[] } | null;
}

export function cell(seat: number, step: number) {
  return (seat * 13 + step) % 52;
}

function plan(state: FlightState, plane: number) {
  const start = state.planes[plane];
  const path: number[] = [];
  if (start < 0) path.push(0);
  else {
    for (let i = 1; i <= state.dice; i++) {
      const step = start + i;
      path.push(step > finish ? 2 * finish - step : step);
    }
    const landing = path[path.length - 1];
    if (landing === 16) path.push(28);
    else if (landing <= 44 && landing % 4 === 0) path.push(landing + 4);
  }
  const end = path[path.length - 1];
  const hits: number[] = [];
  if (end <= 50) {
    state.planes.forEach((step, id) => {
      const owner = Math.floor(id / 4);
      if (owner !== state.turn && step >= 0 && step <= 50 && cell(owner, step) === cell(state.turn, end)) {
        hits.push(id);
      }
    });
  }
  return { plane, path, hits, end };
}

function ranking(state: FlightState) {
  return colors.map((color, seatIndex) => {
    const fleet = state.planes.slice(seatIndex * 4, seatIndex * 4 + 4);
    const arrived = fleet.filter(step => step === finish).length;
    const distance = fleet.reduce((sum, step) => sum + step + 1, 0);
    return { seatIndex, arrived, distance, label: color + '方 · ' + arrived + ' 架抵达' };
  }).sort((a, b) => b.arrived - a.arrived || b.distance - a.distance);
}

export const flightModule: GameModule<FlightState, Rules, Action, FlightState> = {
  id: 'flight',
  name: '飞行棋',
  subtitle: '四色竞速 · 跳跃、飞越与撞机',
  description: '率先将四架飞机送到终点即可获胜。',
  minPlayers: 4,
  maxPlayers: 4,
  supportsAiFill: true,
  coverGradient: 'from-sky-500 via-blue-600 to-indigo-700',
  badgeText: '休闲棋类',
  defaultConfig: { takeoff: 5 },
  configSchema: [{ key: 'takeoff', label: '起飞点数', type: 'select',
    options: [{ label: '5、6 点', value: 5 }, { label: '仅 6 点', value: 6 }, { label: '任意点数', value: 1 }] }],
  initState() {
    return { planes: Array(16).fill(-1), turn: 0, dice: 0, roller: -1, choices: [], serial: 0, message: '红方先行', move: null };
  },
  validateAction(state, seat, action) {
    if (seat !== state.turn || flightModule.isGameOver(state)) return { valid: false, reason: '当前无法操作' };
    const valid = state.choices.length
      ? action?.type === 'MOVE' && state.choices.includes(action.plane)
      : action?.type === 'ROLL';
    return { valid, reason: valid ? undefined : '请按提示掷骰或选择飞机' };
  },
  applyAction(state, seat, action, rules) {
    const next: FlightState = { ...state, serial: state.serial + 1, move: null, choices: [] };
    const side = colors[seat] + '方';
    const takeoff =
      typeof rules?.takeoff === 'number' &&
      Number.isFinite(rules.takeoff) &&
      rules.takeoff >= 1 &&
      rules.takeoff <= 6
        ? rules.takeoff
        : flightModule.defaultConfig.takeoff;
    if (action.type === 'ROLL') {
      next.roller = seat;
      next.dice = 1 + Math.floor(Math.random() * 6);
      for (let id = seat * 4; id < seat * 4 + 4; id++) {
        const step = state.planes[id];
        if (step < finish && (step >= 0 || next.dice >= takeoff)) next.choices.push(id);
      }
      next.message = side + '掷出 ' + next.dice + ' 点';
      if (next.choices.length) return { nextState: next };
      next.message += '，无法起飞';
    } else {
      const move = plan(state, action.plane);
      next.move = move;
      next.planes = state.planes.slice();
      next.planes[action.plane] = move.end;
      for (const id of move.hits) next.planes[id] = -1;
      const jump = move.end - move.path[move.path.length - 2];
      next.message = side + (move.end === finish ? '抵达终点' : move.end === 0 ? '起飞' :
        jump === 12 ? '飞越 12 格' : jump === 4 ? '跳跃 4 格' : '前进 ' + state.dice + ' 格');
      if (move.hits.length) next.message += '，击退 ' + move.hits.length + ' 架';
    }
    if (!flightModule.isGameOver(next)) {
      if (next.dice !== 6) next.turn = (seat + 1) % 4;
      else next.message += ' · 再掷一次';
    }
    return { nextState: next };
  },
  getPlayerView: state => state,
  isGameOver: state => ranking(state)[0].arrived === 4,
  getSettlement(state) {
    const order = ranking(state);
    return {
      winners: [order[0].seatIndex],
      summary: colors[order[0].seatIndex] + '方获胜',
      rankings: order.map((item, index) => ({ ...item, rank: index + 1 }))
    };
  },
  aiDelayMs(state) {
    if (!state.move) return state.dice ? rollDuration + 100 : 0;
    return state.move.hits.length ? 1300 : 650;
  },
  computeAiAction(state, seat) {
    if (state.turn !== seat || flightModule.isGameOver(state)) return null;
    if (!state.choices.length) return { type: 'ROLL' };
    function score(id: number) {
      const { end, hits } = plan(state, id);
      if (end === finish) return 500;
      return hits.length * 100 + (end === 0 ? 15 : end - state.planes[id]) + end / 60;
    }
    const plane = state.choices.reduce((best, id) => score(id) > score(best) ? id : best);
    return { type: 'MOVE', plane };
  },
  tableComponent: () => import('./FlightTable.vue'),
  rulesComponent: () => import('./FlightRules.vue')
};
