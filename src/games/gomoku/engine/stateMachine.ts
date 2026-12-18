import type { ActionValidationResult, GameSettlement } from '@/core/game/types';
import { SEAT_LABELS, formatCoord, normalizeGomokuConfig } from '../rules/config';
import type { GomokuAction, GomokuConfig, GomokuMove, GomokuState, Stone } from '../types';
import { findWinningLine, idxOf, inBounds, isBoardFull, seatToStone } from './board';
import { checkBlackForbidden, computeForbiddenPoints } from './forbidden';

export function createInitialGomokuState(rawConfig: GomokuConfig): GomokuState {
  const config = normalizeGomokuConfig(rawConfig);
  const size = config.boardSize;
  return {
    boardSize: size,
    board: Array<Stone>(size * size).fill(0),
    turn: 0,
    moves: [],
    lastMove: null,
    winner: null,
    isDraw: false,
    winReason: null,
    winningLine: [],
    serial: 0,
    message: '黑方先手，请落子',
    undoCount: [0, 0],
    forbiddenPoints: []
  };
}

export function isGomokuGameOver(state: GomokuState): boolean {
  return state.winner !== null || state.isDraw;
}

function getUndoPopCount(state: GomokuState, seatIndex: 0 | 1): number {
  const len = state.moves.length;
  if (len === 0) return 0;
  const last = state.moves[len - 1];
  if (last.seat === seatIndex) return 1;
  if (state.turn === seatIndex && len >= 2 && state.moves.some((m) => m.seat === seatIndex)) {
    return 2;
  }
  return 0;
}

export function validateGomokuAction(
  state: GomokuState,
  seatIndex: number,
  action: GomokuAction,
  rawConfig: GomokuConfig
): ActionValidationResult {
  if (seatIndex !== 0 && seatIndex !== 1) {
    return { valid: false, code: 'INVALID_SEAT', reason: '当前座位无权操作' };
  }
  if (isGomokuGameOver(state)) {
    return { valid: false, code: 'GAME_OVER', reason: '本局对弈已结束' };
  }
  if (!action || typeof action !== 'object') {
    return { valid: false, code: 'INVALID_ACTION', reason: '无效的操作指令' };
  }

  const config = normalizeGomokuConfig(rawConfig);

  if (action.type === 'RESIGN') {
    return { valid: true };
  }

  if (action.type === 'UNDO') {
    if (!config.allowUndo) {
      return { valid: false, code: 'UNDO_DISABLED', reason: '当前对局规则未开启悔棋' };
    }
    const popCount = getUndoPopCount(state, seatIndex);
    if (popCount === 0) {
      return { valid: false, code: 'CANNOT_UNDO', reason: '当前暂无可撤回的落子' };
    }
    return { valid: true };
  }

  if (action.type === 'PLACE') {
    if (seatIndex !== state.turn) {
      return { valid: false, code: 'NOT_YOUR_TURN', reason: '尚未轮到你落子' };
    }
    const { row, col } = action;
    if (!Number.isInteger(row) || !Number.isInteger(col) || !inBounds(row, col, state.boardSize)) {
      return { valid: false, code: 'OUT_OF_BOUNDS', reason: '落子坐标超出棋盘范围' };
    }
    if (state.board[idxOf(row, col, state.boardSize)] !== 0) {
      return { valid: false, code: 'CELL_OCCUPIED', reason: '此处已有棋子' };
    }
    if (config.forbiddenMoves && seatIndex === 0) {
      const work = state.board.slice();
      const reason = checkBlackForbidden(work, state.boardSize, row, col);
      if (reason) {
        const label = reason === 'overline' ? '长连' : reason === 'double_four' ? '双四' : '双三';
        return {
          valid: false,
          code: 'FORBIDDEN_MOVE',
          reason: `黑棋禁手（${label}），请选择其他落点`
        };
      }
    }
    return { valid: true };
  }

  return { valid: false, code: 'UNKNOWN_ACTION', reason: '未知的五子棋操作' };
}

export function applyGomokuAction(
  state: GomokuState,
  seatIndex: number,
  action: GomokuAction,
  rawConfig: GomokuConfig
): { nextState: GomokuState; events?: Array<{ type: string; payload?: unknown }> } {
  const config = normalizeGomokuConfig(rawConfig);
  const seat = seatIndex === 0 ? 0 : 1;
  const side = SEAT_LABELS[seat];
  const nextSerial = state.serial + 1;

  if (action.type === 'RESIGN') {
    const winner: 0 | 1 = seat === 0 ? 1 : 0;
    const nextState: GomokuState = {
      ...state,
      winner,
      winReason: 'resign',
      winningLine: [],
      forbiddenPoints: [],
      serial: nextSerial,
      message: `${side}认输，${SEAT_LABELS[winner]}获胜`
    };
    return {
      nextState,
      events: [{ type: 'RESIGN', payload: { seat, winner } }]
    };
  }

  if (action.type === 'UNDO') {
    const popCount = getUndoPopCount(state, seat);
    const nextMoves = state.moves.slice(0, Math.max(0, state.moves.length - popCount));
    const nextBoard = Array<Stone>(state.boardSize * state.boardSize).fill(0);
    for (const m of nextMoves) {
      nextBoard[idxOf(m.row, m.col, state.boardSize)] = m.stone;
    }
    const nextUndoCount: [number, number] = [state.undoCount[0], state.undoCount[1]];
    nextUndoCount[seat] += 1;

    const nextLastMove = nextMoves.length > 0 ? nextMoves[nextMoves.length - 1] : null;
    const nextForbidden =
      config.forbiddenMoves && seat === 0 ? computeForbiddenPoints(nextBoard, state.boardSize) : [];

    const nextState: GomokuState = {
      ...state,
      board: nextBoard,
      turn: seat,
      moves: nextMoves,
      lastMove: nextLastMove,
      winner: null,
      isDraw: false,
      winReason: null,
      winningLine: [],
      serial: nextSerial,
      message: `${side}悔棋，请重新落子`,
      undoCount: nextUndoCount,
      forbiddenPoints: nextForbidden
    };
    return {
      nextState,
      events: [{ type: 'UNDO', payload: { seat, popped: popCount } }]
    };
  }

  // PLACE
  const stone = seatToStone(seat);
  const nextBoard = state.board.slice();
  nextBoard[idxOf(action.row, action.col, state.boardSize)] = stone;

  const move: GomokuMove = {
    row: action.row,
    col: action.col,
    seat,
    stone,
    moveNumber: state.moves.length + 1
  };
  const nextMoves = [...state.moves, move];
  const exactFiveOnly = config.forbiddenMoves && seat === 0;
  const winningLine = findWinningLine(nextBoard, state.boardSize, action.row, action.col, stone, exactFiveOnly);
  const coord = formatCoord(action.row, action.col, state.boardSize);

  if (winningLine.length > 0) {
    const nextState: GomokuState = {
      ...state,
      board: nextBoard,
      moves: nextMoves,
      lastMove: move,
      winner: seat,
      winReason: 'five',
      winningLine,
      forbiddenPoints: [],
      serial: nextSerial,
      message: `${side}落子 ${coord} · 五子连珠获胜！`
    };
    return {
      nextState,
      events: [{ type: 'WIN', payload: { winner: seat, coord, moveNumber: move.moveNumber } }]
    };
  }

  if (isBoardFull(nextBoard)) {
    const nextState: GomokuState = {
      ...state,
      board: nextBoard,
      moves: nextMoves,
      lastMove: move,
      isDraw: true,
      winReason: 'draw',
      winningLine: [],
      forbiddenPoints: [],
      serial: nextSerial,
      message: `${side}落子 ${coord} · 棋盘已满，双方和棋`
    };
    return {
      nextState,
      events: [{ type: 'DRAW', payload: { moveNumber: move.moveNumber } }]
    };
  }

  const nextTurn: 0 | 1 = seat === 0 ? 1 : 0;
  const nextForbidden =
    config.forbiddenMoves && nextTurn === 0 ? computeForbiddenPoints(nextBoard, state.boardSize) : [];

  if (config.forbiddenMoves && nextTurn === 0) {
    const emptyCount = nextBoard.reduce<number>((acc, s) => (s === 0 ? acc + 1 : acc), 0);
    if (emptyCount > 0 && nextForbidden.length >= emptyCount) {
      const nextState: GomokuState = {
        ...state,
        board: nextBoard,
        turn: nextTurn,
        moves: nextMoves,
        lastMove: move,
        winner: 1,
        winReason: 'resign',
        winningLine: [],
        forbiddenPoints: nextForbidden,
        serial: nextSerial,
        message: `${side}落子 ${coord} · 黑方已无合法落子点，白方获胜！`
      };
      return {
        nextState,
        events: [{ type: 'WIN', payload: { winner: 1, reason: 'forbidden_stalemate' } }]
      };
    }
  }

  const nextState: GomokuState = {
    ...state,
    board: nextBoard,
    turn: nextTurn,
    moves: nextMoves,
    lastMove: move,
    serial: nextSerial,
    message: `${side}落子 ${coord}`,
    forbiddenPoints: nextForbidden
  };

  return {
    nextState,
    events: [{ type: 'PLACE', payload: move }]
  };
}

export function getGomokuSettlement(state: GomokuState): GameSettlement {
  const blackCount = state.moves.filter((m) => m.seat === 0).length;
  const whiteCount = state.moves.filter((m) => m.seat === 1).length;

  if (state.isDraw || state.winner === null) {
    return {
      summary: '棋逢对手 · 双方和棋',
      winners: [],
      rankings: [
        { seatIndex: 0, rank: 1, label: `黑方 · ${blackCount} 手` },
        { seatIndex: 1, rank: 1, label: `白方 · ${whiteCount} 手` }
      ],
      details: {
        totalMoves: state.moves.length,
        winReason: state.winReason,
        boardSize: state.boardSize
      }
    };
  }

  const winner = state.winner;
  const loser = winner === 0 ? 1 : 0;
  const winnerMoves = winner === 0 ? blackCount : whiteCount;
  const loserMoves = loser === 0 ? blackCount : whiteCount;
  const reasonLabel = state.winReason === 'resign' ? '对手认输' : '五子连珠';

  return {
    summary: `${SEAT_LABELS[winner]}获胜 · ${reasonLabel}`,
    winners: [winner],
    rankings: [
      { seatIndex: winner, rank: 1, label: `${SEAT_LABELS[winner]}胜 · ${winnerMoves} 手` },
      { seatIndex: loser, rank: 2, label: `${SEAT_LABELS[loser]} · ${loserMoves} 手` }
    ],
    details: {
      totalMoves: state.moves.length,
      winReason: state.winReason,
      boardSize: state.boardSize
    }
  };
}
