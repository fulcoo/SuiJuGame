import { randomId } from '@/utils/id';
import type { ClientTransport, ServerConnection, ServerTransport } from './types';

/**
 * In-process transport allowing the Host device's own UI client (or single-player mode)
 * to interact with HostServer strictly over the serialized JSON protocol boundary.
 */
export class InProcessBridge implements ServerTransport {
  private connCbs: Array<(conn: ServerConnection) => void> = [];
  private msgCbs: Array<(connId: string, raw: string) => void> = [];
  private closeCbs: Array<(connId: string) => void> = [];
  private clientListeners = new Map<
    string,
    {
      onMessage: (raw: string) => void;
      onClose: (reason?: string) => void;
    }
  >();

  async start(): Promise<void> {}

  async stop(): Promise<void> {
    for (const [id, c] of this.clientListeners.entries()) {
      c.onClose('server_stopped');
      this.closeCbs.forEach((cb) => cb(id));
    }
    this.clientListeners.clear();
  }

  onConnection(cb: (conn: ServerConnection) => void): void {
    this.connCbs.push(cb);
  }

  onMessage(cb: (connId: string, raw: string) => void): void {
    this.msgCbs.push(cb);
  }

  onClose(cb: (connId: string) => void): void {
    this.closeCbs.push(cb);
  }

  async send(connId: string, raw: string): Promise<void> {
    const client = this.clientListeners.get(connId);
    if (client) {
      queueMicrotask(() => client.onMessage(raw));
    }
  }

  async close(connId: string): Promise<void> {
    const client = this.clientListeners.get(connId);
    if (client) {
      this.clientListeners.delete(connId);
      client.onClose('closed_by_server');
      this.closeCbs.forEach((cb) => cb(connId));
    }
  }

  createClientTransport(): ClientTransport {
    const connId = randomId('local', 8);
    let openCb: (() => void) | null = null;
    let msgCb: ((raw: string) => void) | null = null;
    let closeCb: ((reason?: string) => void) | null = null;

    return {
      connect: async () => {
        this.clientListeners.set(connId, {
          onMessage: (raw) => msgCb?.(raw),
          onClose: (reason) => closeCb?.(reason)
        });
        this.connCbs.forEach((cb) => cb({ id: connId, remoteAddress: '127.0.0.1' }));
        queueMicrotask(() => openCb?.());
      },
      disconnect: () => {
        if (this.clientListeners.has(connId)) {
          this.clientListeners.delete(connId);
          this.closeCbs.forEach((cb) => cb(connId));
          closeCb?.('client_disconnect');
        }
      },
      send: (raw) => {
        queueMicrotask(() => {
          this.msgCbs.forEach((cb) => cb(connId, raw));
        });
      },
      onOpen: (cb) => {
        openCb = cb;
      },
      onMessage: (cb) => {
        msgCb = cb;
      },
      onClose: (cb) => {
        closeCb = cb;
      },
      onError: () => {}
    };
  }
}

/**
 * Combines multiple ServerTransports (e.g. InProcessBridge + BoogieWebserver) under one HostServer.
 */
export class CompositeServerTransport implements ServerTransport {
  private transports: ServerTransport[];
  private connOwner = new Map<string, ServerTransport>();
  private connCbs: Array<(conn: ServerConnection) => void> = [];
  private msgCbs: Array<(connId: string, raw: string) => void> = [];
  private closeCbs: Array<(connId: string) => void> = [];

  constructor(transports: ServerTransport[]) {
    this.transports = transports;
    for (const t of transports) {
      t.onConnection((conn) => {
        this.connOwner.set(conn.id, t);
        this.connCbs.forEach((cb) => cb(conn));
      });
      t.onMessage((connId, raw) => {
        this.msgCbs.forEach((cb) => cb(connId, raw));
      });
      t.onClose((connId) => {
        this.connOwner.delete(connId);
        this.closeCbs.forEach((cb) => cb(connId));
      });
    }
  }

  async start(): Promise<void> {
    await Promise.all(this.transports.map((t) => t.start()));
  }

  async stop(): Promise<void> {
    await Promise.all(this.transports.map((t) => t.stop()));
  }

  onConnection(cb: (conn: ServerConnection) => void): void {
    this.connCbs.push(cb);
  }

  onMessage(cb: (connId: string, raw: string) => void): void {
    this.msgCbs.push(cb);
  }

  onClose(cb: (connId: string) => void): void {
    this.closeCbs.push(cb);
  }

  async send(connId: string, raw: string): Promise<void> {
    const owner = this.connOwner.get(connId);
    if (owner) {
      await owner.send(connId, raw);
    }
  }

  async close(connId: string): Promise<void> {
    const owner = this.connOwner.get(connId);
    if (owner) {
      await owner.close(connId);
    }
  }
}
