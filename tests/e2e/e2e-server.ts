import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import type { ServerConnection, ServerTransport } from '../../src/network/transport/types';
import { CompositeServerTransport, InProcessBridge } from '../../src/network/transport/InProcessTransport';
import { HostServer } from '../../src/network/host/HostServer';
import { GameClient } from '../../src/network/client/GameClient';

class E2EWsTransport implements ServerTransport {
  private wss: WebSocketServer | null = null;
  private conns = new Map<string, WebSocket>();
  private connCbs: Array<(conn: ServerConnection) => void> = [];
  private msgCbs: Array<(connId: string, raw: string) => void> = [];
  private closeCbs: Array<(connId: string) => void> = [];
  port = 0;

  async start(): Promise<void> {
    await new Promise<void>((resolve) => {
      this.wss = new WebSocketServer({ port: 0, host: '127.0.0.1' }, () => {
        const addr = this.wss!.address();
        this.port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
      this.wss.on('connection', (ws, req) => {
        const id = `e2ews_${Math.random().toString(36).slice(2, 10)}`;
        this.conns.set(id, ws);
        this.connCbs.forEach((cb) => cb({ id, remoteAddress: req.socket.remoteAddress }));
        ws.on('message', (data) => {
          this.msgCbs.forEach((cb) => cb(id, data.toString()));
        });
        ws.on('close', () => {
          this.conns.delete(id);
          this.closeCbs.forEach((cb) => cb(id));
        });
      });
    });
  }

  async stop(): Promise<void> {
    for (const ws of this.conns.values()) ws.close();
    this.conns.clear();
    await new Promise<void>((resolve) => {
      if (!this.wss) return resolve();
      this.wss.close(() => resolve());
    });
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
    const ws = this.conns.get(connId);
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(raw);
  }
  async close(connId: string): Promise<void> {
    this.conns.get(connId)?.close();
  }
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

export async function startE2EServer(gameId = 'guandan') {
  const wwwDir = path.resolve(process.cwd(), 'www');
  const inProc = new InProcessBridge();
  const wsTransport = new E2EWsTransport();
  const composite = new CompositeServerTransport([inProc, wsTransport]);

  const hostServer = new HostServer(composite, {
    roomId: '6688',
    gameId,
    hostPlayerId: 'p_e2e_host',
    hostNickname: '安卓房主',
    hostAvatar: 'av1',
    inviteToken: 'e2etoken',
    aiDelayMs: 80,
    seed: 2026
  });
  await hostServer.start();

  // Simulated Android host APP client connected via InProcessBridge
  const hostClient = new GameClient({
    playerId: 'p_e2e_host',
    nickname: '安卓房主',
    avatar: 'av1',
    roomId: '6688',
    inviteToken: 'e2etoken',
    createTransport: () => inProc.createClientTransport()
  });
  await hostClient.connect('join');

  const httpServer = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = reqUrl.pathname;

    if (pathname === '/api/host-info' || pathname === '/api/rooms') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(
        JSON.stringify({
          appVersion: '1.0.0',
          wsPort: wsTransport.port,
          canDistributeApk: true,
          apkDownloadPath: '/apk/mock/SuiJuGame.apk',
          apkDownloadUrl: `http://127.0.0.1:${(httpServer.address() as { port: number }).port}/apk/mock/SuiJuGame.apk`,
          apkVersionName: '1.0.0',
          apkSizeBytes: 3560038,
          rooms: [{ ...hostServer.getPublicSummary(), inviteToken: 'e2etoken' }]
        })
      );
      return;
    }

    if (pathname === '/apk/mock/SuiJuGame.apk') {
      const mockBytes = Buffer.from('PK\x03\x04MOCK_UNIVERSAL_APK_PAYLOAD');
      res.writeHead(200, {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Length': String(mockBytes.length),
        'Content-Disposition': 'attachment; filename="SuiJuGame-v1.0.0.apk"'
      });
      res.end(mockBytes);
      return;
    }

    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const resolved = path.resolve(wwwDir, rel);
    if (!resolved.startsWith(wwwDir) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      const fallback = path.join(wwwDir, 'index.html');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(fallback).pipe(res);
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(resolved).pipe(res);
  });

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });

  const httpPort = (httpServer.address() as { port: number }).port;

  return {
    httpUrl: `http://127.0.0.1:${httpPort}`,
    wsPort: wsTransport.port,
    hostServer,
    hostClient,
    async close() {
      hostClient.disconnect(false);
      await hostServer.stop();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  };
}
