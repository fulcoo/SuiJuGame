import type { ActionValidationResult, GameSettlement } from '@/core/game/types';
import { CORNER_META, getSeatCorners, normalizeCheckersConfig } from '../rules/config';
import type { CheckersAction, CheckersConfig, CheckersMoveRecord, CheckersState } from '../types';
import {
  CORNER_HOLES,
  CORNER_TIP,
  TOTAL_HOLES,
  countInGoal,
  cubeDistance,
  getGoalCorner,
  getLegalTargets
} from './board';

export function createInitialCheckersState(rawConfig: CheckersConfig): CheckersState {
  const config = normalizeCheckersConfig(rawConfig);
  const seatCorners = getSeatCorners(config.playerCount);
  const board = Array<number>(TOTAL_HOLES).fill(-1);

  seatCorners.forEach((corner, seat) => {
    for (const hid of CORNER_HOLES[corner]) {
      board[hid] = seat;
    }
  });

  const firstName = CORNER_META[seatCorners[0]].name;
  return {
    playerCount: config.playerCount,
    seatCorners,
    board,
    turn: 0,
    moves: [],
    lastMove: null,
    winner: null,
    winReason: null,
    serial: 0,
    message: `${firstName}先行，点选棋子开始跳棋`,
    undoCount: Array<number>(config.playerCount).fill(0)
  };
}

export function isCheckersGameOver(state: CheckersState): boolean {
  return state.winner !== null;
}

function getUndoPopCount(state: CheckersState, seatIndex: number): number {
  const len = state.moves.length;
  if (len === 0) return 0;
  if (state.moves[len - 1].seat === seatIndex) return 1;
  if (state.turn === seatIndex) {
    let pop = 0;
    for (let i = len - 1; i >= 0; i--) {
      pop++;
      if (state.moves[i].seat === seatIndex) {
        return pop;
      }
      if (pop >= state.playerCount) break;
    }
  }
  return 0;
}

function computeProgressScore(state: CheckersState, seat: number): number {
  const homeCorner = state.seatCorners[seat];
  const goalTip = CORNER_TIP[getGoalCorner(homeCorner)];
  const inGoal = countInGoal(state.board, seat, homeCorner);
  let distSum = 0;
  for (let hid = 0; hid < TOTAL_HOLES; hid++) {
    if (state.board[hid] === seat) {
      distSum += 16 - cubeDistance(hid, goalTip);
    }
  }
  return inGoal * 100 + distSum;
}

export function validateCheckersAction(
  state: CheckersState,
  seatIndex: number,
  action: CheckersAction,
  rawConfig: CheckersConfig
): ActionValidationResult {
  if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= state.playerCount) {
    return { valid: false, code: 'INVALID_SEAT', reason: '当前座位无操作权限' };
  }
  if (isCheckersGameOver(state)) {
    return { valid: false, code: 'GAME_OVER', reason: '本局跳棋已结束' };
  }
  if (!action || typeof action !== 'object') {
    return { valid: false, code: 'INVALID_ACTION', reason: '无效的操作' };
  }

  const config = normalizeCheckersConfig(rawConfig);

  if (action.type === 'RESIGN') {
    return { valid: true };
  }

  if (action.type === 'UNDO') {
    if (!config.allowUndo) {
      return { valid: false, code: 'UNDO_DISABLED', reason: '当前规则未开启悔棋' };
    }
    if (getUndoPopCount(state, seatIndex) === 0) {
      return { valid: false, code: 'CANNOT_UNDO', reason: '当前暂无可撤回的走法' };
    }
    return { valid: true };
  }

  if (action.type === 'MOVE') {
    if (seatIndex !== state.turn) {
      return { valid: false, code: 'NOT_YOUR_TURN', reason: '尚未轮到你走棋' };
    }
    const { from, to } = action;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from >= TOTAL_HOLES) {
      return { valid: false, code: 'INVALID_COORDS', reason: '棋位编号无效' };
    }
    if (state.board[from] !== seatIndex) {
      return { valid: false, code: 'NOT_YOUR_MARBLE', reason: '请选择自己的弹珠' };
    }
    const legal = getLegalTargets(state.board, from, config.superJump);
    if (!legal.has(to)) {
      return { valid: false, code: 'ILLEGAL_MOVE', reason: '目标位置不可达' };
    }
    return { valid: true };
  }

  return { valid: false, code: 'UNKNOWN_ACTION', reason: '未知的跳棋动作' };
}

export function applyCheckersAction(
  state: CheckersState,
  seatIndex: number,
  action: CheckersAction,
  rawConfig: CheckersConfig
): { nextState: CheckersState; events?: Array<{ type: string; payload?: unknown }> } {
  const config = normalizeCheckersConfig(rawConfig);
  const corner = state.seatCorners[seatIndex];
  const sideName = CORNER_META[corner].name;
  const nextSerial = state.serial + 1;

  if (action.type === 'RESIGN') {
    const candidates = Array.from({ length: state.playerCount }, (_, s) => s).filter((s) => s !== seatIndex);
    candidates.sort((a, b) => computeProgressScore(state, b) - computeProgressScore(state, a));
    const winner = candidates[0] ?? 0;
    const winnerName = CORNER_META[state.seatCorners[winner]].name;
    return {
      nextState: {
        ...state,
        winner,
        winReason: 'resign',
        serial: nextSerial,
        message: `${sideName}认输，${winnerName}获胜`
      },
      events: [{ type: 'RESIGN', payload: { seat: seatIndex, winner } }]
    };
  }

  if (action.type === 'UNDO') {
    const popCount = getUndoPopCount(state, seatIndex);
    const popped = state.moves.slice(state.moves.length - popCount);
    const nextMoves = state.moves.slice(0, state.moves.length - popCount);
    const nextBoard = state.board.slice();

    for (let i = popped.length - 1; i >= 0; i--) {
      const m = popped[i];
      nextBoard[m.to] = -1;
      nextBoard[m.from] = m.seat;
    }

    const nextUndoCount = state.undoCount.slice();
    nextUndoCount[seatIndex] += 1;

    return {
      nextState: {
        ...state,
        board: nextBoard,
        turn: seatIndex,
        moves: nextMoves,
        lastMove: nextMoves.length > 0 ? nextMoves[nextMoves.length - 1] : null,
        winner: null,
        winReason: null,
        serial: nextSerial,
        message: `${sideName}悔棋，请重新走子`,
        undoCount: nextUndoCount
      },
      events: [{ type: 'UNDO', payload: { seat: seatIndex, popped: popCount } }]
    };
  }

  // MOVE
  const legal = getLegalTargets(state.board, action.from, config.superJump);
  const path = legal.get(action.to) ?? [action.from, action.to];
  const nextBoard = state.board.slice();
  nextBoard[action.from] = -1;
  nextBoard[action.to] = seatIndex;

  const moveRecord: CheckersMoveRecord = {
    seat: seatIndex,
    corner,
    from: action.from,
    to: action.to,
    path,
    moveNumber: state.moves.length + 1
  };
  const nextMoves = [...state.moves, moveRecord];
  const inGoal = countInGoal(nextBoard, seatIndex, corner);

  if (inGoal === 10) {
    return {
      nextState: {
        ...state,
        board: nextBoard,
        moves: nextMoves,
        lastMove: moveRecord,
        winner: seatIndex,
        winReason: 'goal',
        serial: nextSerial,
        message: `${sideName}十子率先入营，夺得胜利！`
      },
      events: [{ type: 'WIN', payload: { winner: seatIndex, moveNumber: moveRecord.moveNumber } }]
    };
  }

  const hopCount = Math.max(0, path.length - 1);
  const isJump = hopCount > 1 || (hopCount === 1 && cubeDistance(action.from, action.to) > 1);
  const moveDesc = isJump ? (hopCount > 1 ? `完成 ${hopCount} 连跳` : '跨跃一跳') : '前移一格';

  return {
    nextState: {
      ...state,
      board: nextBoard,
      turn: (seatIndex + 1) % state.playerCount,
      moves: nextMoves,
      lastMove: moveRecord,
      serial: nextSerial,
      message: `${sideName}${moveDesc}`
    },
    events: [{ type: 'MOVE', payload: moveRecord }]
  };
}

export function getCheckersSettlement(state: CheckersState): GameSettlement {
  const rows = state.seatCorners.map((corner, seatIndex) => {
    const inGoal = countInGoal(state.board, seatIndex, corner);
    const score = computeProgressScore(state, seatIndex);
    return {
      seatIndex,
      corner,
      inGoal,
      score,
      label: `${CORNER_META[corner].name} · 入营 ${inGoal}/10`
    };
  });

  rows.sort((a, b) => {
    if (a.seatIndex === state.winner) return -1;
    if (b.seatIndex === state.winner) return 1;
    return b.score - a.score;
  });

  const winnerSeat = state.winner ?? rows[0].seatIndex;
  const winnerName = CORNER_META[state.seatCorners[winnerSeat]].name;
  const reasonLabel = state.winReason === 'resign' ? '对手认输' : '十子入营';

  return {
    summary: `${winnerName}获胜 · ${reasonLabel}`,
    winners: [winnerSeat],
    rankings: rows.map((item, idx) => ({
      seatIndex: item.seatIndex,
      rank: idx + 1,
      label: item.label
    })),
    details: {
      totalMoves: state.moves.length,
      playerCount: state.playerCount,
      winReason: state.winReason
    }
  };
}
