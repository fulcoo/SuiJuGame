export const PROTOCOL_VERSION = 1;

export type ProtocolMessageType =
  | 'HELLO'
  | 'AUTH_OK'
  | 'JOIN_ROOM'
  | 'APPROVE_PLAYER'
  | 'REJECT_PLAYER'
  | 'KICK_PLAYER'
  | 'LEAVE_ROOM'
  | 'SEAT_ACTION'
  | 'ADD_AI'
  | 'REMOVE_AI'
  | 'UPDATE_RULES'
  | 'SET_READY'
  | 'START_GAME'
  | 'GAME_ACTION'
  | 'GAME_EVENT'
  | 'STATE_SNAPSHOT'
  | 'PING'
  | 'PONG'
  | 'RECONNECT'
  | 'UPDATE_PROFILE'
  | 'CHAT_MESSAGE'
  | 'ROOM_CLOSED'
  | 'ERROR';

export interface ProtocolError {
  code: string;
  message: string;
}

export interface ProtocolMessage<TPayload = unknown> {
  protocolVersion: number;
  type: ProtocolMessageType;
  requestId: string;
  playerId: string;
  sessionToken?: string;
  roomId: string;
  stateVersion: number;
  timestamp: number;
  payload: TPayload;
  error?: ProtocolError | null;
}

export interface HelloPayload {
  nickname: string;
  avatar: string;
  inviteToken: string;
  appVersion: string;
}

export interface JoinRoomPayload {
  nickname: string;
  avatar: string;
  inviteToken: string;
  preferredSeat?: number;
}

export interface AuthOkPayload {
  sessionToken: string;
  seatIndex: number | null;
  status: 'seated' | 'pending_approval';
  isHost: boolean;
}

export interface StateSnapshotPayload {
  room: import('../room/types').RoomSnapshotPublic;
  gameView: unknown;
  mySeat: number | null;
  isGameOver: boolean;
  settlement: import('../game/types').GameSettlement | null;
}

export interface UpdateProfilePayload {
  nickname?: string;
  avatar?: string;
}

export type ChatMessageKind = 'emoji' | 'quick' | 'text';

export interface SendChatPayload {
  kind: ChatMessageKind;
  content: string;
  emojiId?: string;
  phraseId?: string;
}

export interface ChatMessageItem {
  id: string;
  roomId: string;
  playerId: string;
  seatIndex: number | null;
  nickname: string;
  avatar: string;
  kind: ChatMessageKind;
  content: string;
  emojiId?: string;
  phraseId?: string;
  timestamp: number;
}
