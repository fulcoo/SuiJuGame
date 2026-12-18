export type RoomStatus = 'waiting' | 'playing' | 'finished' | 'closed';

export interface RoomSeat {
  seatIndex: number;
  playerId: string | null;
  nickname: string;
  avatar: string;
  isAi: boolean;
  isHost: boolean;
  ready: boolean;
  online: boolean;
  isTrustee: boolean;
}

export interface PendingPlayer {
  playerId: string;
  nickname: string;
  avatar: string;
  requestedAt: number;
}

export interface RoomSnapshotPublic {
  roomId: string;
  gameId: string;
  gameName: string;
  hostPlayerId: string;
  hostNickname: string;
  status: RoomStatus;
  requireApproval: boolean;
  maxPlayers: number;
  seats: RoomSeat[];
  pendingPlayers: PendingPlayer[];
  config: Record<string, unknown>;
  stateVersion: number;
  createdAt: number;
}

export interface RoomSummary {
  roomId: string;
  gameId: string;
  gameName: string;
  hostNickname: string;
  currentPlayers: number;
  maxPlayers: number;
  status: RoomStatus;
  requireApproval: boolean;
  hostAddress?: string;
  wsUrl?: string;
  inviteToken?: string;
}
