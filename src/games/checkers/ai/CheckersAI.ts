import { normalizeCheckersConfig } from '../rules/config';
import type { CheckersAction, CheckersConfig, CheckersState } from '../types';
import {
  CORNER_HOLES,
  CORNER_TIP,
  HOLES,
  HOLE_UNIT,
  TOTAL_HOLES,
  countInGoal,
  cubeDistance,
  getGoalCorner,
  getLegalTargets
} from '../engine/board';
import { isCheckersGameOver } from '../engine/stateMachine';

interface CandidateMove {
  from: number;
  to: number;
  hopCount: number;
  score: number;
  winsImmediately: boolean;
}

function axisDeviation(holeId: number, homeCorner: number, goalCorner: number): number {
  const home = HOLES[CORNER_TIP[homeCorner]];
  const goal = HOLES[CORNER_TIP[goalCorner]];
  const p = HOLES[holeId];
  const dx = goal.x - home.x;
  const dy = goal.y - home.y;
  const len = Math.hypot(dx, dy) || 1;
  return Math.abs((p.x - home.x) * dy - (p.y - home.y) * dx) / (len * HOLE_UNIT);
}

function scoreMove(
  homeCorner: number,
  goalCorner: number,
  from: number,
  to: number,
  path: number[],
  myLastMove: { from: number; to: number } | null,
  laggingProgress: number,
  emptyGoalHoles: number[]
): number {
  const goalTip = CORNER_TIP[goalCorner];
  const fromProg = 16 - cubeDistance(from, goalTip);
  const toProg = 16 - cubeDistance(to, goalTip);
  const delta = toProg - fromProg;

  const fromInGoal = HOLES[from].corner === goalCorner;
  const toInGoal = HOLES[to].corner === goalCorner;
  const fromInHome = HOLES[from].corner === homeCorner;
  const toInHome = HOLES[to].corner === homeCorner;

  let score = delta * 14;

  // Multi-hop bonus
  const hops = Math.max(0, path.length - 1);
  if (hops >= 2) score += hops * 2.2;

  // Encourage moving marbles closer to the center line for jump bridges
  const fromDev = axisDeviation(from, homeCorner, goalCorner);
  const toDev = axisDeviation(to, homeCorner, goalCorner);
  score += (fromDev - toDev) * 1.4;

  // Catch-up bonus for straggler marbles left behind
  const lagFactor = Math.max(0, 6 - (fromProg - laggingProgress));
  if (delta > 0) {
    score += lagFactor * 1.25;
  }

  // Encourage leaving starting corner early
  if (fromInHome && !toInHome) {
    score += 4.5;
  }

  // Protect occupied goal corner; strongly reward entering goal corner
  if (!fromInGoal && toInGoal) {
    score += 18;
  } else if (fromInGoal && !toInGoal) {
    score -= 120;
  } else if (fromInGoal && toInGoal) {
    score += delta > 0 ? 10 : -18;
  }

  // Endgame: guide marbles toward the nearest/deepest empty goal hole
  if (emptyGoalHoles.length > 0 && emptyGoalHoles.length <= 4 && !fromInGoal) {
    let bestEmptyDistFrom = Infinity;
    let bestEmptyDistTo = Infinity;
    for (const eh of emptyGoalHoles) {
      const df = cubeDistance(from, eh);
      const dt = cubeDistance(to, eh);
      if (df < bestEmptyDistFrom) bestEmptyDistFrom = df;
      if (dt < bestEmptyDistTo) bestEmptyDistTo = dt;
    }
    score += (bestEmptyDistFrom - bestEmptyDistTo) * 4.5;
  }

  // Anti-oscillation penalty against immediately undoing own previous move
  if (myLastMove && from === myLastMove.to && to === myLastMove.from) {
    score -= 60;
  }

  return score;
}

export function computeCheckersAiAction(
  state: CheckersState,
  seatIndex: number,
  rawConfig: CheckersConfig
): CheckersAction | null {
  if (seatIndex !== state.turn || isCheckersGameOver(state)) {
    return null;
  }

  const config = normalizeCheckersConfig(rawConfig);
  const homeCorner = state.seatCorners[seatIndex];
  const goalCorner = getGoalCorner(homeCorner);
  const goalTip = CORNER_TIP[goalCorner];

  const myMarbles: number[] = [];
  let minProg = Infinity;
  for (let hid = 0; hid < TOTAL_HOLES; hid++) {
    if (state.board[hid] === seatIndex) {
      myMarbles.push(hid);
      const prog = 16 - cubeDistance(hid, goalTip);
      if (prog < minProg) minProg = prog;
    }
  }
  if (myMarbles.length === 0) return null;

  const emptyGoalHoles = CORNER_HOLES[goalCorner].filter((hid) => state.board[hid] !== seatIndex);
  const inGoalNow = countInGoal(state.board, seatIndex, homeCorner);

  let myLastMove: { from: number; to: number } | null = null;
  for (let i = state.moves.length - 1; i >= 0; i--) {
    if (state.moves[i].seat === seatIndex) {
      myLastMove = { from: state.moves[i].from, to: state.moves[i].to };
      break;
    }
  }

  const candidates: CandidateMove[] = [];
  for (const from of myMarbles) {
    const legal = getLegalTargets(state.board, from, config.superJump);
    for (const [to, path] of legal.entries()) {
      const winsImmediately =
        inGoalNow === 9 && HOLES[from].corner !== goalCorner && HOLES[to].corner === goalCorner;
      const score = scoreMove(
        homeCorner,
        goalCorner,
        from,
        to,
        path,
        myLastMove,
        minProg,
        emptyGoalHoles
      );
      candidates.push({
        from,
        to,
        hopCount: Math.max(0, path.length - 1),
        score,
        winsImmediately
      });
    }
  }

  if (candidates.length === 0) return null;

  const immediateWin = candidates.find((c) => c.winsImmediately);
  if (immediateWin) {
    return { type: 'MOVE', from: immediateWin.from, to: immediateWin.to };
  }

  candidates.sort((a, b) => b.score - a.score);

  if (config.aiLevel === 'easy') {
    const pool = candidates.slice(0, Math.min(4, candidates.length));
    const idx = Math.floor(Math.random() * Math.min(pool.length, 3));
    return { type: 'MOVE', from: pool[idx].from, to: pool[idx].to };
  }

  if (config.aiLevel === 'hard') {
    // 2-step self-lookahead on top 8 candidates to spot chain setups & avoid self-blocking
    const top = candidates.slice(0, Math.min(8, candidates.length));
    const work = state.board.slice();
    let best = top[0];
    let bestCombined = -Infinity;

    for (const cand of top) {
      work[cand.from] = -1;
      work[cand.to] = seatIndex;

      let followUpBest = 0;
      const nextEmptyGoals = CORNER_HOLES[goalCorner].filter((hid) => work[hid] !== seatIndex);
      for (const m of myMarbles) {
        const mh = m === cand.from ? cand.to : m;
        const nextLegal = getLegalTargets(work, mh, config.superJump);
        for (const [nt, np] of nextLegal.entries()) {
          const s = scoreMove(
            homeCorner,
            goalCorner,
            mh,
            nt,
            np,
            { from: cand.from, to: cand.to },
            minProg,
            nextEmptyGoals
          );
          if (s > followUpBest) followUpBest = s;
        }
      }

      work[cand.to] = -1;
      work[cand.from] = seatIndex;

      const total = cand.score + followUpBest * 0.35;
      if (total > bestCombined) {
        bestCombined = total;
        best = cand;
      }
    }

    return { type: 'MOVE', from: best.from, to: best.to };
  }

  return { type: 'MOVE', from: candidates[0].from, to: candidates[0].to };
}
