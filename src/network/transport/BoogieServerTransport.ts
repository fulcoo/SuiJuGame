import type { NativeWsEvent } from '@/platform';
import type { ServerConnection, ServerTransport } from './types';

/**
 * Adapts cordova-plugin-boogie-webserver's WebSocket callbacks into ServerTransport.
 */
export class BoogieServerTransport implements ServerTransport {
  private connCbs: Array<(conn: ServerConnection) => void> = [];
  private msgCbs: Array<(connId: string, raw: string) => void> = [];
  private closeCbs: Array<(connId: string) => void> = [];
  private wsSendFn: (clientId: string, payload: string) => Promise<void>;
  private wsCloseFn: (clientId: string) => Promise<void>;

  constructor(
    wsSendFn: (clientId: string, payload: string) => Promise<void>,
    wsCloseFn: (clientId: string) => Promise<void>
  ) {
    this.wsSendFn = wsSendFn;
    this.wsCloseFn = wsCloseFn;
  }

  handleNativeWsEvent(ev: NativeWsEvent): void {
    const id = `ws_${ev.clientId}`;
    if (ev.type === 'open') {
      this.connCbs.forEach((cb) => cb({ id, remoteAddress: ev.remoteAddress }));
    } else if (ev.type === 'message' && typeof ev.data === 'string') {
      this.msgCbs.forEach((cb) => cb(id, ev.data!));
    } else if (ev.type === 'close' || (ev.type === 'error' && ev.clientId)) {
      this.closeCbs.forEach((cb) => cb(id));
    }
  }

  clearListeners(): void {
    this.connCbs = [];
    this.msgCbs = [];
    this.closeCbs = [];
  }

  async start(): Promise<void> {}
  async stop(): Promise<void> {
    this.clearListeners();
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
    const rawId = connId.replace(/^ws_/, '');
    await this.wsSendFn(rawId, raw);
  }

  async close(connId: string): Promise<void> {
    const rawId = connId.replace(/^ws_/, '');
    await this.wsCloseFn(rawId);
  }
}
