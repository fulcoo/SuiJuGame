import type { ClientTransport } from './types';

export class WebSocketClientTransport implements ClientTransport {
  private ws: WebSocket | null = null;
  private url: string;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private openCb: (() => void) | null = null;
  private msgCb: ((raw: string) => void) | null = null;
  private closeCb: ((reason?: string) => void) | null = null;
  private errCb: ((err: string) => void) | null = null;

  constructor(url: string) {
    this.url = url;
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private detachSocketHandlers(ws: WebSocket): void {
    ws.onopen = null;
    ws.onmessage = null;
    ws.onclose = null;
    ws.onerror = null;
  }

  connect(): Promise<void> {
    if (this.ws) {
      this.disconnect();
    }
    return new Promise((resolve, reject) => {
      try {
        const ws = new WebSocket(this.url);
        this.ws = ws;
        let settled = false;
        let opened = false;

        this.connectTimer = setTimeout(() => {
          this.connectTimer = null;
          if (settled) return;
          settled = true;
          this.detachSocketHandlers(ws);
          if (this.ws === ws) {
            this.ws = null;
          }
          try {
            ws.close();
          } catch {
            // ignore
          }
          reject(new Error(`连接 ${this.url} 超时，请确认房主地址正确且代理已放行该端口`));
        }, 6000);

        ws.onopen = () => {
          this.clearConnectTimer();
          opened = true;
          if (!settled) {
            settled = true;
            resolve();
          }
          this.openCb?.();
        };

        ws.onmessage = (ev) => {
          if (typeof ev.data === 'string') {
            this.msgCb?.(ev.data);
          }
        };

        ws.onclose = (ev) => {
          this.clearConnectTimer();
          if (this.ws === ws) {
            this.ws = null;
          }
          if (!settled) {
            settled = true;
            reject(new Error(`连接关闭 (${ev.code})`));
          }
          if (opened) {
            this.closeCb?.(ev.reason || `code:${ev.code}`);
          }
        };

        ws.onerror = () => {
          this.clearConnectTimer();
          const msg = `无法连接 ${this.url}，请确认房主仍在线、设备在同一网络且代理已放行该端口`;
          if (!settled) {
            settled = true;
            reject(new Error(msg));
            return;
          }
          this.errCb?.(msg);
        };
      } catch (err) {
        this.clearConnectTimer();
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  disconnect(): void {
    this.clearConnectTimer();
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      this.detachSocketHandlers(ws);
      try {
        ws.close(1000, 'client_disconnect');
      } catch {
        // ignore
      }
    }
  }

  send(raw: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(raw);
    }
  }

  onOpen(cb: () => void): void {
    this.openCb = cb;
  }

  onMessage(cb: (raw: string) => void): void {
    this.msgCb = cb;
  }

  onClose(cb: (reason?: string) => void): void {
    this.closeCb = cb;
  }

  onError(cb: (err: string) => void): void {
    this.errCb = cb;
  }
}
