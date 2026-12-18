export interface ServerConnection {
  id: string;
  remoteAddress?: string;
}

export interface ServerTransport {
  start(): Promise<void>;
  stop(): Promise<void>;
  onConnection(cb: (conn: ServerConnection) => void): void;
  onMessage(cb: (connId: string, raw: string) => void): void;
  onClose(cb: (connId: string) => void): void;
  send(connId: string, raw: string): Promise<void>;
  close(connId: string): Promise<void>;
}

export interface ClientTransport {
  connect(): Promise<void>;
  disconnect(): void;
  send(raw: string): void;
  onOpen(cb: () => void): void;
  onMessage(cb: (raw: string) => void): void;
  onClose(cb: (reason?: string) => void): void;
  onError(cb: (err: string) => void): void;
}
