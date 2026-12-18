export interface SessionRecord {
  key: string;
  roomId: string;
  playerId: string;
  sessionToken: string;
  wsUrl: string;
  hostAddress: string;
  seatIndex: number | null;
  updatedAt: number;
}
