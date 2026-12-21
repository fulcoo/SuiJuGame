import { expect, test, type Page } from '@playwright/test';
import { startE2EServer } from './e2e-server';

async function dismissRoomRename(page: Page) {
  const modal = page.locator('[data-room-rename-modal]');
  await expect(modal).toBeVisible();
  await modal.getByRole('button', { name: '暂不修改' }).click();
  await expect(modal).toHaveCount(0);
}

let server: Awaited<ReturnType<typeof startE2EServer>>;

test.beforeAll(async () => {
  server = await startE2EServer();
});

test.afterAll(async () => {
  await server?.close();
});

test('defaults to custom Guandan rules and restores edits when opening another room', async ({ page }) => {
  await page.goto(server.httpUrl);
  await page.getByRole('button', { name: '直接使用默认' }).click();

  const openCustomRules = async () => {
    const custom = page.getByRole('button', { name: /自定义/ });
    await expect(custom).toHaveAttribute('aria-pressed', 'true');
    await custom.click();
  };

  await page.locator('[data-game=guandan]').click();
  await openCustomRules();

  const selects = page.getByRole('combobox');
  const toggles = page.getByRole('checkbox');
  const defaultSelections = ['2', 'doubleBigJoker', '10', 'teammate', 'notLast', '3', '0'];
  await expect(selects).toHaveCount(defaultSelections.length);
  for (const [index, value] of defaultSelections.entries()) {
    await expect(selects.nth(index)).toHaveValue(value);
  }
  await expect(toggles).toHaveCount(3);
  await expect(toggles.nth(0)).not.toBeChecked();
  await expect(toggles.nth(1)).not.toBeChecked();
  await expect(toggles.nth(2)).toBeChecked();

  await selects.first().selectOption('5');
  await toggles.last().uncheck();
  await expect.poll(async () =>
    page.evaluate(
      () =>
        new Promise<{ startLevel?: number; allowHint?: boolean } | null>((resolve) => {
          const req = indexedDB.open('suiju-game-db', 1);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('kv', 'readonly');
            const getReq = tx.objectStore('kv').get('rules:guandan');
            getReq.onsuccess = () =>
              resolve((getReq.result as { startLevel?: number; allowHint?: boolean } | undefined) ?? null);
            getReq.onerror = () => resolve(null);
          };
          req.onerror = () => resolve(null);
        })
    )
  ).toMatchObject({ startLevel: 5, allowHint: false });
  await page.reload();
  await page.locator('[data-game=guandan]').click();
  await openCustomRules();
  await expect(selects.first()).toHaveValue('5');
  await expect(toggles.last()).not.toBeChecked();

  await page.getByRole('button', { name: '立即开始单人练习' }).click();
  await expect(page.getByText(/掼蛋 · 房号/)).toBeVisible();
  await dismissRoomRename(page);
  await expect(page.getByText('游戏规则')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /自定义/ })).toHaveCount(0);
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button', { name: '退出房间' }).click();

  const guandanCard = page.locator('[data-game=guandan]');
  await expect(guandanCard).toBeVisible();
  await page.reload();
  await guandanCard.click();
  await openCustomRules();
  await expect(selects.first()).toHaveValue('5');
  await expect(toggles.last()).not.toBeChecked();
});

test('centers card count announcements and fits the round settlement in a short viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.clock.install();
  await page.goto(server.httpUrl);
  await page.getByRole('button', { name: '直接使用默认' }).click();
  await page.locator('[data-game=guandan]').click();
  await page.getByRole('button', { name: /自定义/ }).click();
  await page.getByRole('combobox').first().selectOption('13');
  await page.getByRole('button', { name: '立即开始单人练习' }).click();
  await dismissRoomRename(page);
  await page.getByRole('button', { name: '开始对局' }).click();
  await page.getByRole('button', { name: '托管', exact: true }).click();
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--safe-left', '28px');
    document.documentElement.style.setProperty('--safe-bottom', '20px');
  });
  await page.setViewportSize({ width: 568, height: 280 });
  const notice = page.getByRole('status').locator(':scope > div').filter({ hasText: /还剩 \d+ 张牌/ });
  for (let turn = 0; turn < 180 && !(await notice.isVisible()); turn++) {
    await page.clock.runFor(500);
  }
  await expect(notice).toBeVisible();
  await expect.poll(async () => {
    const box = (await notice.boundingBox())!;
    return Math.max(Math.abs(box.x + box.width / 2 - 284), Math.abs(box.y + box.height / 2 - 140));
  }).toBeLessThan(1);
  await page.clock.runFor(240_000);

  const dialog = page.getByRole('dialog', { name: '第 1 局结算' });
  const lobby = dialog.getByRole('button', { name: '返回大厅' });
  const nextRound = dialog.getByRole('button', { name: '继续下一局' });
  for (const viewport of [{ width: 568, height: 280 }, { width: 360, height: 640 }]) {
    await page.setViewportSize(viewport);
    await expect(dialog).toBeInViewport({ ratio: 1 });
    for (const rank of ['头游', '二游', '三游', '末游']) {
      await expect(dialog.getByText(rank, { exact: true })).toBeInViewport({ ratio: 1 });
    }
    await expect(dialog.getByText(/打 A 尝试第/)).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByText(/下局(?:双上|单下|打平)/)).toBeInViewport({ ratio: 1 });
    await expect(lobby).toBeInViewport({ ratio: 1 });
    await expect(nextRound).toBeInViewport({ ratio: 1 });
  }
  await nextRound.click();
  await expect(dialog).toHaveCount(0);
});

test('loads zero external network requests, distinguishes Android vs iOS APK visibility, and runs solo Guandan', async ({
  browser
}) => {
  const externalRequests: string[] = [];

  // 1. Android Web context: should see offline APK download banner & download returns 200
  const androidCtx = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
    viewport: { width: 412, height: 915 }
  });
  const androidPage = await androidCtx.newPage();
  androidPage.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  await androidPage.goto(server.httpUrl);
  // Dismiss onboarding profile modal
  await androidPage.getByRole('button', { name: '直接使用默认' }).click();

  await expect(androidPage.getByText('离线安装「随聚游戏」安卓 APP')).toBeVisible();
  const apkResp = await androidPage.request.get(`${server.httpUrl}/apk/mock/SuiJuGame.apk`);
  expect(apkResp.status()).toBe(200);
  expect(apkResp.headers()['content-type']).toContain('application/vnd.android.package-archive');

  await expect(androidPage.getByText('近期战绩')).toHaveCount(0);
  const shareApp = androidPage.getByRole('button', { name: /离线分享 APP/ });
  await expect(shareApp).toHaveCount(0);
  await androidPage.getByTitle('设置与战绩').click();
  await expect(androidPage.getByRole('heading', { name: '本地战绩统计' })).toBeVisible();
  await expect(androidPage.getByRole('heading', { name: '历史游戏记录' })).toBeVisible();
  await shareApp.click();
  const shareHelp = androidPage.getByRole('dialog', { name: '离线分享安卓 APP 给朋友' });
  await expect(shareHelp).toBeVisible();
  await shareHelp.getByRole('button', { name: '我知道了' }).click();
  await expect(shareHelp).toHaveCount(0);
  await androidPage.getByRole('button', { name: '返回大厅' }).click();

  // Switch theme to dark & open solo Guandan
  await androidPage.getByTitle('切换浅色/深色主题').click();
  await expect(androidPage.locator('html')).toHaveClass(/dark/);

  await androidPage.locator('[data-game=guandan]').click();
  await expect(androidPage.getByText('选择对局模式')).toBeVisible();
  await androidPage.getByRole('button', { name: '立即开始单人练习' }).click();

  // Room View -> Start Game
  await expect(androidPage.getByText(/掼蛋 · 房号/)).toBeVisible();
  await dismissRoomRename(androidPage);
  await androidPage.getByRole('button', { name: '开始对局' }).click();

  // Table View -> 27 cards visible, can Hint and Play
  await expect(androidPage.locator('[data-card-id]')).toHaveCount(27);
  await androidPage.getByRole('button', { name: '提示' }).click();
  await androidPage.getByRole('button', { name: /出牌/ }).click();
  await expect(androidPage.locator('[data-card-id]').first()).toBeVisible();
  await androidCtx.close();

  // 2. iOS Safari context: must NOT show Android APK download or share button
  const iosCtx = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    viewport: { width: 390, height: 844 }
  });
  const iosPage = await iosCtx.newPage();
  iosPage.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });
  await iosPage.goto(server.httpUrl);
  await iosPage.getByRole('button', { name: '直接使用默认' }).click();
  await expect(iosPage.getByText('离线安装「随聚游戏」安卓 APP')).toHaveCount(0);
  await iosPage.getByTitle('设置与战绩').click();
  await expect(iosPage.getByRole('heading', { name: '设置与战绩' })).toBeVisible();
  await expect(iosPage.getByRole('button', { name: /离线分享 APP/ })).toHaveCount(0);
  await iosCtx.close();

  expect(externalRequests).toEqual([]);
});

test('supports multi-client WebSocket Guandan play and seat restoration after browser reload', async ({
  browser
}) => {
  const joinUrl = `${server.httpUrl}/#/join?room=6688&token=e2etoken&host=127.0.0.1&wsPort=${server.wsPort}`;

  const ctx1 = await browser.newContext({ viewport: { width: 844, height: 390 } }); // Android Web landscape
  const ctx2 = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    viewport: { width: 844, height: 390 } // iOS Safari landscape
  });
  const ctx3 = await browser.newContext({ viewport: { width: 1024, height: 700 } }); // Desktop Web

  const p1 = await ctx1.newPage();
  const p2 = await ctx2.newPage();
  const p3 = await ctx3.newPage();

  for (const p of [p1, p2, p3]) {
    await p.goto(joinUrl);
    await p.getByRole('button', { name: '立即加入房间' }).click();
    await expect(p.getByText('掼蛋 · 房号 6688')).toBeVisible();
    await dismissRoomRename(p);
    await p.getByRole('button', { name: '准备就绪' }).click();
  }

  // Simulated Android Host APP starts the 4-player game
  await server.hostClient.sendRequest('START_GAME', {});

  // All 3 remote web browsers enter Guandan table with 27 cards each
  for (const p of [p1, p2, p3]) {
    await expect(p.locator('[data-card-id]')).toHaveCount(27);
  }

  // Reload iOS Safari browser (p2) mid-game and assert it reconnects & restores its 27 cards and seat!
  await p2.reload();
  await expect(p2.locator('[data-card-id]')).toHaveCount(27);
  await expect(p2.getByText('局域网在线')).toBeVisible();

  await ctx1.close();
  await ctx2.close();
  await ctx3.close();
});

test('verifies Cordova multiplayer UI, full-width rules, portrait 27-card visibility, non-covering stacked click & slide multi-select', async ({
  browser
}) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();

  // Simulate Cordova Android WebView bridge
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.cordova = { platformId: 'android', exec: () => {} };
    w.boogieWebserver = {};
    w.suijuNative = {
      getDeviceInfo: async () => ({ versionName: '1.0.0', versionCode: 1 }),
      getSafeAreaInsets: async () => ({ top: 28, bottom: 16, left: 0, right: 0 }),
      setStatusBarStyle: async () => {},
      setOrientation: async () => {},
      setKeepScreenOn: async () => {}
    };
  });

  await page.goto(server.httpUrl);
  await page.getByRole('button', { name: '直接使用默认' }).click();

  // Useless status banner should be hidden in idle state; game cards should be half-width 2-column grid with artwork
  await expect(page.getByText('浏览器联机模式')).toHaveCount(0);
  await expect(page.locator('[data-game=guandan]').getByRole('button', { name: '创建多人房间' })).toHaveCount(0);
  await expect(page.locator('[data-game=guandan] [data-game-artwork="guandan"]')).toBeVisible();

  await page.locator('[data-game=guandan]').click();
  await expect(page.getByText('创建多人房间 · 临时热点（推荐）')).toBeVisible();
  await expect(page.getByText('创建多人房间 · 同 Wi-Fi 局域网')).toBeVisible();
  await expect(page.getByText('国标竞技（默认）')).toHaveCount(0);

  // Check rule card ordering & full-width layout: 自定义 first & expandable, then 国标竞技, 江苏民间经典, 聚会轻松娱乐
  const customBtn = page.getByRole('button', { name: /自定义/ });
  const standardBtn = page.getByRole('button', { name: /国标竞技/ });
  const jiangsuBtn = page.getByRole('button', { name: /江苏民间经典/ });
  const casualBtn = page.getByRole('button', { name: /聚会轻松娱乐/ });

  const [bCustom, bStd, bJs, bCas] = await Promise.all([
    customBtn.boundingBox(),
    standardBtn.boundingBox(),
    jiangsuBtn.boundingBox(),
    casualBtn.boundingBox()
  ]);
  expect(bCustom && bStd && bJs && bCas).toBeTruthy();
  expect(bCustom!.y).toBeLessThan(bStd!.y);
  expect(bStd!.y).toBeLessThan(bJs!.y);
  expect(bJs!.y).toBeLessThan(bCas!.y);
  expect(bCustom!.width).toBeGreaterThan(280);
  expect(Math.abs(bCustom!.width - bStd!.width)).toBeLessThan(6);

  await expect(customBtn).toHaveAttribute('aria-pressed', 'true');
  await customBtn.click();
  await expect(page.getByText('起始级牌')).toBeVisible();

  // Switch to solo mode and start game in portrait viewport (390x844)
  await page.getByRole('button', { name: /单人练习（1 真人/ }).click();
  await page.getByRole('button', { name: '立即开始单人练习' }).click();
  await dismissRoomRename(page);
  await page.getByRole('button', { name: '开始对局' }).click();

  // Assert all 27 cards are fully inside [0, 390] in column mode
  const handCards = page.locator('[data-hand-card-id]');
  await expect(handCards).toHaveCount(27);
  const original = await handCards.evaluateAll(els => els.map(el => el.getAttribute('data-hand-card-id')));
  for (const index of [0, 1]) {
    await handCards.nth(index).click({ position: { x: 6, y: 7 } });
  }
  const group = page.getByRole('button', { name: '组1', exact: true });
  await page.getByRole('button', { name: '理牌', exact: true }).click();
  await expect(group).toBeVisible();
  await group.click();
  await page.getByRole('button', { name: '放回' }).click();
  await expect(group).toHaveCount(0);
  await handCards.first().click({ position: { x: 6, y: 7 } });
  await page.getByRole('button', { name: '理牌', exact: true }).click();
  await page.getByRole('button', { name: '重置' }).click();
  await expect(group).toHaveCount(0);
  expect(await handCards.evaluateAll(els => els.map(el => el.getAttribute('data-hand-card-id')))).toEqual(original);
  const colBoxes = await handCards.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.getAttribute('data-hand-card-id') || '',
        col: Number(el.getAttribute('data-col-idx') ?? -1),
        item: Number(el.getAttribute('data-item-idx') ?? -1),
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom
      };
    })
  );
  for (const box of colBoxes) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(390);
  }

  // Find a column with >= 2 stacked cards; click the lower (front) card, then verify the upper (back) card's exposed top strip is still clickable & unchanged in position
  const multiCol = colBoxes.filter((b) => b.col === colBoxes.find((x) => x.item >= 1)?.col);
  expect(multiCol.length).toBeGreaterThanOrEqual(2);
  const upperCard = multiCol[0];
  const lowerCard = multiCol[1];

  await page.mouse.click(lowerCard.left + 8, lowerCard.top + lowerCard.bottom - lowerCard.top - 10);
  await page.mouse.click(upperCard.left + 8, upperCard.top + 8);
  await expect(page.getByRole('button', { name: '重选' })).toBeVisible();

  // Switch to 平铺 (fan) mode in portrait: all 27 cards remain inside [0, 390], and horizontal slide selects multiple cards
  await page.getByRole('button', { name: '重选' }).click();
  await page.getByRole('button', { name: '分组列' }).click();
  const fanBoxes = await handCards.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        row: Number(el.getAttribute('data-row-idx') ?? -1),
        item: Number(el.getAttribute('data-item-idx') ?? -1),
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom
      };
    })
  );
  for (const box of fanBoxes) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(390);
  }

  const row0 = fanBoxes.filter((b) => b.row === 0).sort((a, b) => a.item - b.item);
  expect(row0.length).toBeGreaterThanOrEqual(5);
  await page.mouse.move(row0[0].left + 6, row0[0].top + 20);
  await page.mouse.down();
  await page.mouse.move(row0[3].left + 6, row0[3].top + 20, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: '重选' })).toBeVisible();

  await ctx.close();
});

test('opens copied LAN room URL directly in mobile browser, joins via nearby discovery, and copies invite link without HTTPS', async ({
  browser
}) => {
  const localServer = await startE2EServer();
  const pageErrors: string[] = [];
  const mobileCtx = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
    viewport: { width: 412, height: 915 }
  });
  const page = await mobileCtx.newPage();
  page.on('pageerror', (err) => pageErrors.push(err.message));

  try {
    // 1. Open copied invite URL directly in browser -> prefilled JoinModal -> join room
    // Only the address bar host was changed to loopback. The hash still has the LAN IP.
    const copiedJoinUrl = `${localServer.httpUrl}/#/join?room=6688&token=e2etoken&host=192.0.2.88&wsPort=${localServer.wsPort}`;
    await page.goto(copiedJoinUrl);
    await expect(page.getByText('加入游戏房间')).toBeVisible();
    await page.getByRole('button', { name: '立即加入房间' }).click();
    await expect(page.getByText('掼蛋 · 房号 6688')).toBeVisible();
    await dismissRoomRename(page);

    // 2. Leave room and verify "附近房间" discovery finds the room & joins without token error
    await page.getByRole('button', { name: '退出房间' }).click();
    await page.getByRole('button', { name: '加入房间' }).click();
    const joinBtn = page.getByRole('button', { name: '加入', exact: true });
    await expect(joinBtn).toBeVisible();
    await joinBtn.click();
    await expect(page.getByRole('button', { name: '退出房间' })).toBeVisible();
    await expect(page.getByText('掼蛋 · 房号 6688')).toBeVisible();
    await dismissRoomRename(page);
    await page.getByRole('button', { name: '退出房间' }).click();

    // 3. Verify execCommand copy fallback works when navigator.clipboard is undefined (plain HTTP LAN page)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
      document.execCommand = () => true;
      const w = window as unknown as Record<string, unknown>;
      w.cordova = { platformId: 'android', exec: () => {} };
      w.boogieWebserver = {
        onRequest: () => {},
        onWebSocket: () => {},
        isRunning: async () => false,
        start: async () => ({ ip: '127.0.0.1', port: 8080, url: 'http://127.0.0.1:8080', wsPort: 8081, wsUrl: 'ws://127.0.0.1:8081' }),
        stop: async () => {},
        wsSend: async () => {},
        wsBroadcast: async () => 0,
        wsClose: async () => {}
      };
      w.suijuNative = {
        getDeviceInfo: async () => ({ versionName: '1.0.0', versionCode: 1 }),
        getSafeAreaInsets: async () => ({ top: 24, bottom: 0, left: 0, right: 0 }),
        setStatusBarStyle: async () => {},
        setOrientation: async () => {},
        setKeepScreenOn: async () => {},
        getNetworkInfo: async () => ({
          activeIp: '192.168.1.88',
          hotspotIp: '',
          wifiIp: '192.168.1.88',
          isAirplaneMode: false,
          interfaces: [{ name: 'wlan0', ip: '192.168.1.88', kind: 'wifi' }]
        }),
        getApkInfo: async () => ({ canDistribute: false, reason: 'test' }),
        stopApkServer: async () => {},
        stopHotspot: async () => {},
        stopNsdDiscovery: async () => {}
      };
    });

    await page.goto(localServer.httpUrl);
    await page.locator('[data-game=guandan]').click();
    await page.getByText('创建多人房间 · 同 Wi-Fi 局域网').click();
    await page.locator('button', { hasText: /^创建多人房间$/ }).click();
    await expect(page.getByText('局域网房主运行中')).toBeVisible();
    await dismissRoomRename(page);
    await page.getByRole('button', { name: '邀请' }).click();
    await expect(page.getByText(/http:\/\/192\.168\.1\.88:8080\/#\/join/)).toBeVisible();
    await page.getByRole('button', { name: '复制房间链接' }).click();
    await expect(page.getByRole('button', { name: '已复制!' })).toBeVisible();

    expect(pageErrors).toEqual([]);
  } finally {
    await mobileCtx.close();
    await localServer.close();
  }
});

test('keeps the error close button on screen and dismisses later errors automatically', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  let notify: ((message: string) => void) | undefined;
  await page.routeWebSocket('**/*', socket => {
    socket.onMessage(() => {
      if (notify) return;
      notify = message => socket.send(JSON.stringify({ type: 'ERROR', error: { code: 'TEST', message } }));
      notify('第一次连接错误');
    });
  });
  await page.goto(server.httpUrl + '/#/join?room=6688&token=test&host=127.0.0.1&wsPort=' + server.wsPort);
  await page.getByRole('button', { name: '立即加入房间' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('第一次连接错误');
  await expect(alert).toHaveCSS('top', '16px');
  await page.evaluate(() => document.documentElement.style.setProperty('--safe-top', '32px'));
  await expect(alert).toHaveCSS('top', '48px');
  const close = alert.getByRole('button', { name: '关闭' });
  await expect(close).toBeInViewport({ ratio: 1 });
  await close.click();
  await expect(alert).toHaveCount(0);
  notify!('第二次连接错误');
  await expect(alert).toContainText('第二次连接错误');
  await expect(alert).toHaveCount(0, { timeout: 5500 });
});

test('flies a plane from the hangar in solo mode', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(server.httpUrl);
  await page.getByRole('button', { name: '直接使用默认' }).click();
  await page.locator('[data-game=flight]').click();
  await page.getByRole('combobox').selectOption('1');
  await page.getByText('立即开始单人练习').click();
  await dismissRoomRename(page);
  await page.getByText('开始对局').click();
  const roll = page.getByRole('button', { name: '掷骰子' });
  await page.evaluate(() => { Math.random = () => 0.95; });
  await roll.click();
  await expect(page.getByRole('status')).toContainText('掷出 6 点');
  const plane = page.getByLabel('红方飞机 1');
  await expect(plane).toHaveAttribute('role', 'button');
  await plane.click();
  await expect(plane).toHaveAttribute('transform', 'translate(72 262)');
  // A jump on 12 takes red to 16, then 6 + 4 reaches the yellow launch tile.
  for (const dice of [6, 6, 6, 4]) {
    await page.evaluate(value => { Math.random = () => (value - 0.5) / 6; }, dice);
    await roll.click();
    await expect(plane).toHaveAttribute('role', 'button');
    await plane.click();
  }
  await expect(page.getByRole('status')).toContainText('蓝方');
  await expect(page.getByRole('status')).toContainText('黄方');
  await expect(page.getByText('撞机！返回机场')).toBeVisible();
  await expect(plane).toHaveAttribute('transform', 'translate(91 91)');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByLabel('飞行棋棋盘')).toBeInViewport({ ratio: 0.99 });
});

test('shows the host dice result to a remote flight player', async ({ page }) => {
  const flight = await startE2EServer('flight');
  try {
    await page.goto(flight.httpUrl + '/#/join?room=6688&token=e2etoken&host=127.0.0.1&wsPort=' + flight.wsPort);
    await page.getByRole('button', { name: '立即加入房间' }).click();
    await dismissRoomRename(page);
    await page.getByRole('button', { name: '准备就绪' }).click();
    await flight.hostClient.sendRequest('START_GAME', { autoFillAi: true });
    await expect(page.getByLabel('飞行棋棋盘')).toBeVisible();
    let dice = 0;
    flight.hostClient.onSnapshot = snapshot => {
      dice = (snapshot.gameView as { dice: number }).dice;
    };
    await flight.hostClient.sendRequest('GAME_ACTION', { type: 'ROLL' });
    await expect.poll(() => dice).toBeGreaterThan(0);
    const reveal = page.getByRole('status');
    await expect(reveal).toContainText('红方安卓房主掷出 ' + dice + ' 点');
    await expect(page.getByLabel('上次掷出 ' + dice + ' 点')).toBeVisible();
  } finally {
    await page.close();
    await flight.close();
  }
});

test('plays solo Gomoku with wooden board, move numbers, theme switch, undo, and landscape layout', async ({
  browser
}) => {
  const externalRequests: string[] = [];
  const pageErrors: string[] = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  try {
    await page.goto(server.httpUrl);
    await page.getByRole('button', { name: '直接使用默认' }).click();

    await page.locator('[data-game=gomoku]').click();
    await expect(page.getByText('单人练习（1 真人 + 1 AI）')).toBeVisible();
    await page.getByRole('button', { name: '立即开始单人练习' }).click();

    await expect(page.getByText(/五子棋 · 房号/)).toBeVisible();
    await dismissRoomRename(page);
    await expect(page.getByText('座位 1 · 黑方 · 先手')).toBeVisible();
    await expect(page.getByText('座位 2 · 白方 · 后手')).toBeVisible();

    await page.getByRole('button', { name: '开始对局' }).click();

    const board = page.getByRole('img', { name: '15 路五子棋棋盘' });
    await expect(board).toBeVisible();
    await expect(board).toBeInViewport({ ratio: 0.99 });

    // Place black stone at center H8 (row=7, col=7) and wait for AI white stone response
    await page.locator('[data-cell="7-7"]').click();
    await expect(page.locator('[data-stone="black"]')).toHaveCount(1);
    await expect(page.locator('[data-stone="white"]')).toHaveCount(1);
    await expect(page.getByText('第 2 手')).toBeVisible();

    // Toggle move numbers and cycle board skin
    await page.getByRole('button', { name: '切换手数显示' }).click();
    await expect(page.locator('[data-stone="black"]').getByText('1', { exact: true })).toBeVisible();
    await expect(page.locator('[data-stone="white"]').getByText('2', { exact: true })).toBeVisible();

    const themeBtn = page.getByRole('button', { name: /切换棋盘皮肤/ });
    await themeBtn.click();
    await expect(page.locator('[data-room-theme="walnut"]')).toBeVisible();
    await themeBtn.click();
    await expect(page.locator('[data-room-theme="celadon"]')).toBeVisible();

    // Undo should pop both AI white stone and player black stone
    await page.getByRole('button', { name: '悔棋' }).click();
    await expect(page.getByText('第 0 手')).toBeVisible();
    await expect(page.locator('[data-stone]')).toHaveCount(0);

    // Landscape viewport keeps the board completely inside the screen
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(board).toBeInViewport({ ratio: 0.99 });

    expect(pageErrors).toEqual([]);
    expect(externalRequests).toEqual([]);
  } finally {
    await ctx.close();
  }
});

test('renders 2-column half-width game cards with artwork and plays solo Checkers', async ({ browser }) => {
  const externalRequests: string[] = [];
  const pageErrors: string[] = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  try {
    await page.goto(server.httpUrl);
    await page.getByRole('button', { name: '直接使用默认' }).click();

    // Verify 2-column half-width game grid and background artwork
    const cardIds = ['guandan', 'flight', 'gomoku', 'checkers'];
    const boxes = await Promise.all(
      cardIds.map(async (id) => {
        const card = page.locator(`[data-game="${id}"]`);
        await expect(card).toBeVisible();
        await expect(card.locator(`[data-game-artwork="${id}"]`)).toBeVisible();
        await expect(card.getByRole('button')).toHaveCount(0);
        return (await card.boundingBox())!;
      })
    );
    // Row 1: guandan (left) & flight (right), Row 2: gomoku (left) & checkers (right)
    expect(boxes[0].width).toBeLessThan(200);
    expect(Math.abs(boxes[0].y - boxes[1].y)).toBeLessThan(4);
    expect(boxes[1].x).toBeGreaterThan(boxes[0].x + boxes[0].width - 2);
    expect(Math.abs(boxes[2].y - boxes[3].y)).toBeLessThan(4);
    expect(boxes[3].x).toBeGreaterThan(boxes[2].x + boxes[2].width - 2);

    // Open Checkers, verify default 3-player AI count, switch to 2-player, start game
    await page.locator('[data-game="checkers"]').click();
    await expect(page.getByText('单人练习（1 真人 + 2 AI）')).toBeVisible();
    await page.getByRole('button', { name: '2 人对角' }).click();
    await expect(page.getByText('单人练习（1 真人 + 1 AI）')).toBeVisible();
    await page.getByRole('button', { name: '立即开始单人练习' }).click();

    await expect(page.getByText(/跳棋 · 房号/)).toBeVisible();
    await dismissRoomRename(page);
    await expect(page.getByText('座位 1 · 红方 · 南角')).toBeVisible();
    await expect(page.getByText('座位 2 · 绿方 · 北角')).toBeVisible();
    await page.getByRole('button', { name: '开始对局' }).click();

    const board = page.getByRole('img', { name: '六角星盘跳棋棋盘' });
    await expect(board).toBeVisible();
    await expect(board).toBeInViewport({ ratio: 0.99 });

    // Select a front-row red marble (seat 0) that has reachable destinations
    const myMarbles = page.locator('[data-marble-hole][data-seat="0"][role="button"]');
    await expect(myMarbles).toHaveCount(10);
    await myMarbles.first().click();
    const targets = page.locator('[data-reachable="true"]');
    await expect(targets.first()).toBeVisible();
    await targets.first().click();

    // After player move + AI response, move counter advances to 第 2 步
    await expect(page.getByText('第 2 步')).toBeVisible();

    // Switch star board theme
    const themeBtn = page.getByRole('button', { name: /切换棋盘皮肤/ });
    await themeBtn.click();
    await expect(page.locator('[data-room-theme="midnight"]')).toBeVisible();
    await themeBtn.click();
    await expect(page.locator('[data-room-theme="jade"]')).toBeVisible();

    // Undo pops both AI and player moves back to step 0
    await page.getByRole('button', { name: '悔棋' }).click();
    await expect(page.getByText('第 0 步')).toBeVisible();

    // Landscape viewport fits star board cleanly
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(board).toBeInViewport({ ratio: 0.99 });

    expect(pageErrors).toEqual([]);
    expect(externalRequests).toEqual([]);
  } finally {
    await ctx.close();
  }
});

test('renders UNO lobby artwork, configures rules, and plays solo UNO table cleanly', async ({ browser }) => {
  const externalRequests: string[] = [];
  const pageErrors: string[] = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  try {
    await page.goto(server.httpUrl);
    await page.getByRole('button', { name: '直接使用默认' }).click();

    const unoCard = page.locator('[data-game="uno"]');
    await expect(unoCard).toBeVisible();
    await expect(unoCard.locator('[data-game-artwork="uno"]')).toBeVisible();
    await unoCard.click();

    await expect(page.getByText('单人练习（1 真人 + 3 AI）')).toBeVisible();
    await page.getByRole('button', { name: '2 人对决' }).click();
    await expect(page.getByText('单人练习（1 真人 + 1 AI）')).toBeVisible();
    await page.getByRole('button', { name: '立即开始单人练习' }).click();

    await expect(page.getByText(/UNO · 房号/)).toBeVisible();
    await dismissRoomRename(page);
    await expect(page.getByText('座位 1 · 1 号位')).toBeVisible();
    await expect(page.getByText('座位 2 · 2 号位')).toBeVisible();
    await page.getByRole('button', { name: '开始对局' }).click();

    const arena = page.locator('[data-uno-arena]');
    const drawPile = page.locator('[data-uno-draw-pile]');
    const discardPile = page.locator('[data-uno-discard-pile]');
    const handTray = page.locator('[data-uno-hand]');

    await expect(arena).toBeVisible();
    await expect(drawPile).toBeInViewport({ ratio: 0.99 });
    await expect(discardPile).toBeInViewport({ ratio: 0.99 });
    await expect(handTray).toBeInViewport({ ratio: 0.99 });
    await expect(handTray.locator('[data-card-id]')).toHaveCount(7);

    // Play a playable card (handle WildColorPicker if wild) or draw
    const playable = handTray.locator('[data-playable="true"]');
    if ((await playable.count()) > 0) {
      await playable.first().click();
      const wildDialog = page.getByRole('dialog', { name: '选择万能牌颜色' });
      if (await wildDialog.isVisible()) {
        await wildDialog.locator('[data-wild-color="blue"]').click();
      }
    } else {
      await drawPile.click();
      const keepBtn = page.getByRole('button', { name: '保留过牌' });
      if (await keepBtn.isVisible()) {
        await keepBtn.click();
      }
    }

    // Cycle UNO table themes
    const themeBtn = page.getByRole('button', { name: /切换牌桌皮肤/ });
    await themeBtn.click();
    await expect(page.locator('[data-room-theme="emerald"]')).toBeVisible();
    await themeBtn.click();
    await expect(page.locator('[data-room-theme="sunset"]')).toBeVisible();

    // Landscape viewport keeps arena and hand inside viewport
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(drawPile).toBeInViewport({ ratio: 0.99 });
    await expect(discardPile).toBeInViewport({ ratio: 0.99 });
    await expect(handTray).toBeInViewport({ ratio: 0.95 });

    expect(pageErrors).toEqual([]);
    expect(externalRequests).toEqual([]);
  } finally {
    await ctx.close();
  }
});

test('renders Hongzhong Mahjong lobby artwork, configures rules, and runs solo table cleanly', async ({ browser }) => {
  const externalRequests: string[] = [];
  const pageErrors: string[] = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  try {
    await page.goto(server.httpUrl);
    await page.getByRole('button', { name: '直接使用默认' }).click();

    const mahjongCard = page.locator('[data-game="mahjong"]');
    await expect(mahjongCard).toBeVisible();
    await expect(mahjongCard.locator('[data-game-artwork="mahjong"]')).toBeVisible();
    await mahjongCard.click();

    // Configure rules: 4 rounds, 8 birds, toggle golden bird
    await page.getByRole('button', { name: '4局', exact: true }).click();
    await page.getByRole('button', { name: '8鸟', exact: true }).click();
    await expect(page.getByText('4局 · 112张(4红中) · 底分2分 · 抓8鸟(2分/鸟) · 16倍封顶')).toBeVisible();

    await page.getByRole('button', { name: '立即开始单人练习' }).click();
    await expect(page.getByText(/红中麻将 · 房号/)).toBeVisible();
    await dismissRoomRename(page);
    await expect(page.getByText('座位 1 · 东家')).toBeVisible();
    await expect(page.getByText('座位 4 · 北家')).toBeVisible();

    await page.getByRole('button', { name: '开始对局' }).click();

    // Portrait orientation must be blocked with the landscape guard overlay
    const portraitGuard = page.locator('[data-mahjong-portrait-guard]');
    await expect(portraitGuard).toBeVisible();
    await expect(portraitGuard.getByText('请横屏游玩红中麻将')).toBeVisible();
    await expect(portraitGuard.getByRole('button', { name: '退出并返回大厅' })).toBeVisible();
    await expect(page.locator('[data-mahjong-table]')).toHaveCount(0);

    // Switch to landscape viewport -> guard vanishes and 4-seat table renders cleanly
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(portraitGuard).toHaveCount(0);
    const table = page.locator('[data-mahjong-table]');
    const handTray = page.locator('[data-mahjong-hand]');
    await expect(table).toBeVisible();
    await expect(handTray).toBeInViewport({ ratio: 0.95 });
    await expect(page.getByText('第1/4局')).toBeVisible();
    await expect(page.getByText('余牌')).toBeVisible();

    // Cycle table themes: jade -> crimson -> obsidian
    const themedRoot = page.locator('[data-table-theme]');
    await expect(themedRoot).toHaveAttribute('data-table-theme', 'jade');
    await page.getByTitle('切换牌桌主题').click();
    await expect(themedRoot).toHaveAttribute('data-table-theme', 'crimson');
    await page.getByTitle('切换牌桌主题').click();
    await expect(themedRoot).toHaveAttribute('data-table-theme', 'obsidian');

    // Open rules modal and stats modal
    await page.getByTitle('房间规则').click();
    await expect(page.getByText('红中麻将房间规则')).toBeVisible();
    await page.getByRole('button', { name: '关闭' }).click();

    await page.getByTitle('战绩明细').click();
    await expect(page.getByText('本场实时战绩')).toBeVisible();
    await page.getByRole('button', { name: '关闭' }).click();

    // Enable trustee so AIs advance cleanly without hanging
    await page.getByRole('button', { name: '托管', exact: true }).click();
    await expect(page.getByRole('button', { name: '托管中', exact: true })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(externalRequests).toEqual([]);
  } finally {
    await ctx.close();
  }
});

test('supports BGM switching, turn alerts, and iOS Safari forced-landscape button in Mahjong', async ({ browser }) => {
  const externalRequests: string[] = [];
  const pageErrors: string[] = [];
  const iosCtx = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    viewport: { width: 390, height: 844 }
  });
  const page = await iosCtx.newPage();
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  try {
    await page.goto(server.httpUrl);
    await page.getByRole('button', { name: '直接使用默认' }).click();

    // 1. BGM Control in Lobby: open panel, switch track, toggle off & back on
    await page.locator('[data-bgm-trigger]').click();
    const bgmPanel = page.locator('[data-bgm-panel]');
    await expect(bgmPanel).toBeVisible();
    await bgmPanel.locator('[data-bgm-track="lounge-jazz"]').click();
    await expect(bgmPanel.getByText('当前：微醺牌桌')).toBeVisible();
    await bgmPanel.getByRole('button', { name: '切换下一首' }).click();
    await expect(bgmPanel.getByText('当前：星夜八音盒')).toBeVisible();
    await bgmPanel.getByRole('button', { name: '关闭音乐面板' }).click();
    await expect(bgmPanel).toHaveCount(0);

    // Also verify track selector in Settings
    await page.getByTitle('设置与战绩').click();
    await page.locator('[data-settings-bgm-track="rainy-zen"]').click();
    await expect(page.getByText('当前：雨夜禅思')).toBeVisible();
    await page.getByRole('button', { name: '返回大厅' }).click();

    // 2. Turn alert in Gomoku (seat 0 starts first -> active immediately)
    await page.locator('[data-game="gomoku"]').click();
    await page.getByRole('button', { name: '立即开始单人练习' }).click();
    await dismissRoomRename(page);
    await page.getByRole('button', { name: '开始对局' }).click();
    await expect(page.locator('[data-turn-alert]')).toHaveAttribute('data-turn-active', 'true');
    await page.getByRole('button', { name: '退出对局' }).click();
    await page.getByRole('button', { name: '确认退出' }).click();

    // 3. iOS Safari portrait opening Mahjong: button enters CSS virtual landscape immediately
    await page.locator('[data-game="mahjong"]').click();
    await expect(page.getByText(/庄家×2/)).toBeVisible();
    await page.getByRole('button', { name: '立即开始单人练习' }).click();
    await dismissRoomRename(page);
    await page.getByRole('button', { name: '开始对局' }).click();

    const portraitGuard = page.locator('[data-mahjong-portrait-guard]');
    await expect(portraitGuard).toBeVisible();
    await portraitGuard.getByRole('button', { name: '横屏进入' }).click();
    await expect(portraitGuard).toHaveCount(0);
    await expect(page.locator('[data-css-landscape="true"]')).toBeVisible();
    await expect(page.locator('[data-mahjong-table]')).toBeVisible();
    await expect(page.locator('[data-mahjong-hand]')).toBeVisible();
    await expect(page.getByTitle('翻转横屏方向')).toBeVisible();

    // Physically rotate to landscape -> exits CSS virtual landscape cleanly
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator('[data-css-landscape="true"]')).toHaveCount(0);
    await expect(page.locator('[data-mahjong-table]')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(externalRequests).toEqual([]);
  } finally {
    await iosCtx.close();
  }
});

test('auto-prompts rename modal on random nickname room entry, supports avatar crop upload, and syncs live game chat', async ({
  browser
}) => {
  const externalRequests: string[] = [];
  const pageErrors: string[] = [];

  const chatServer = await startE2EServer('guandan');
  const ctxA = await browser.newContext({ viewport: { width: 412, height: 915 } });
  const ctxB = await browser.newContext({ viewport: { width: 412, height: 915 } });
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  for (const p of [pageA, pageB]) {
    p.on('pageerror', (err) => pageErrors.push(err.message));
    p.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('http://127.0.0.1') && !url.startsWith('data:') && !url.startsWith('blob:')) {
        externalRequests.push(url);
      }
    });
  }

  try {
    // 1. Page A joins via invite link with default random nickname -> RoomRenameModal auto-appears
    const joinUrl = `${chatServer.httpUrl}/#/join?room=6688&token=e2etoken&host=127.0.0.1&wsPort=${chatServer.wsPort}`;
    await pageA.goto(joinUrl);
    await pageA.getByRole('button', { name: '立即加入房间' }).click();
    const renameModal = pageA.locator('[data-room-rename-modal]');
    await expect(renameModal).toBeVisible();
    await renameModal.locator('[data-room-rename-input]').fill('星河旅人');
    await renameModal.getByRole('button', { name: '确认使用' }).click();
    await expect(renameModal).toHaveCount(0);
    await expect(pageA.getByText('星河旅人')).toBeVisible();

    // Leave & re-enter -> custom nickname no longer triggers RoomRenameModal
    await pageA.getByRole('button', { name: '退出房间' }).click();
    await pageA.getByRole('button', { name: '加入房间' }).click();
    await pageA.getByRole('button', { name: '加入', exact: true }).click();
    await expect(pageA.getByRole('button', { name: '退出房间' })).toBeVisible();
    await expect(pageA.getByText('掼蛋 · 房号 6688')).toBeVisible();
    await expect(pageA.locator('[data-room-rename-modal]')).toHaveCount(0);

    // 2. Upload & crop a custom avatar in RoomView via 改名片
    const testPngBase64 = await pageA.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 240;
      c.height = 160;
      const ctx = c.getContext('2d')!;
      const g = ctx.createLinearGradient(0, 0, 240, 160);
      g.addColorStop(0, '#10b981');
      g.addColorStop(1, '#f59e0b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 240, 160);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(120, 80, 48, 0, Math.PI * 2);
      ctx.fill();
      return c.toDataURL('image/png').split(',')[1];
    });

    await pageA.getByRole('button', { name: '改名片' }).click();
    const profileDialog = pageA.getByRole('dialog', { name: '编辑玩家名片' });
    await expect(profileDialog).toBeVisible();
    await profileDialog.locator('[data-avatar-file-input]').setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: Buffer.from(testPngBase64, 'base64')
    });

    const cropper = pageA.locator('[data-avatar-cropper]');
    await expect(cropper).toBeVisible();
    await cropper.locator('[data-avatar-zoom-slider]').fill('1.5');
    await cropper.locator('[data-avatar-rotate]').click();
    await cropper.locator('[data-avatar-crop-confirm]').click();
    await expect(cropper).toHaveCount(0);

    await profileDialog.getByRole('button', { name: '保存名片' }).click();
    await expect(profileDialog).toHaveCount(0);
    await expect(pageA.locator('img[alt="玩家头像"]').first()).toBeVisible();

    // 3. Page B joins, skips rename, and sees Page A's custom nickname & custom avatar image
    await pageB.goto(joinUrl);
    await pageB.getByRole('button', { name: '立即加入房间' }).click();
    await dismissRoomRename(pageB);
    await expect(pageB.getByText('星河旅人')).toBeVisible();
    await expect(pageB.locator('img[alt="玩家头像"]').first()).toBeVisible();

    await pageA.getByRole('button', { name: '准备就绪' }).click();
    await pageB.getByRole('button', { name: '准备就绪' }).click();
    await chatServer.hostClient.sendRequest('START_GAME', { autoFillAi: true });
    await expect(pageA.locator('[data-card-id]')).toHaveCount(27);
    await expect(pageB.locator('[data-card-id]')).toHaveCount(27);

    // 4. Send emoji, quick phrase, and custom text message from Page A and verify seat-anchored bubbles on both pages
    await pageA.locator('[data-chat-trigger]').click();
    const chatPanelA = pageA.locator('[data-chat-panel]');
    await expect(chatPanelA).toBeVisible();
    await chatPanelA.locator('[data-chat-emoji="laugh"]').click();
    await expect(chatPanelA).toHaveCount(0);

    // Page A is seat 1 (or whichever seat Page A occupies); verify bubble anchors to Page A's self seat card
    const bubbleA = pageA.locator('[data-chat-bubble][data-chat-bubble-seat]');
    await expect(bubbleA).toHaveCount(1);
    await expect(bubbleA).toContainText('😄');
    const seatKeyA = await bubbleA.getAttribute('data-chat-bubble-seat');
    const selfBoxA = (await pageA.locator('[data-seat-card="self"]').boundingBox())!;
    const bubbleBoxA = (await bubbleA.boundingBox())!;
    expect(bubbleBoxA.y + bubbleBoxA.height).toBeLessThanOrEqual(selfBoxA.y + 4);
    expect(selfBoxA.y - (bubbleBoxA.y + bubbleBoxA.height)).toBeLessThan(30);

    // Page B sees the exact same seat's bubble anchored next to Page A's opponent seat card
    const bubbleB = pageB.locator(`[data-chat-bubble][data-chat-bubble-seat="${seatKeyA}"]`);
    await expect(bubbleB).toHaveCount(1);
    await expect(bubbleB).toContainText('😄');
    await expect(pageB.locator('[data-chat-unread]')).toHaveText('1');
    const oppBoxB = (await pageB.locator('[data-seat-card="left"]').boundingBox())!;
    const bubbleBoxB = (await bubbleB.boundingBox())!;
    expect(bubbleBoxB.x).toBeGreaterThanOrEqual(oppBoxB.x + oppBoxB.width - 4);
    expect(bubbleBoxB.x - (oppBoxB.x + oppBoxB.width)).toBeLessThan(30);

    // Quick phrase
    await pageA.locator('[data-chat-trigger]').click();
    await chatPanelA.getByRole('button', { name: '短语' }).click();
    await chatPanelA.locator('[data-chat-phrase="gd_1"]').click();
    await expect(pageB.locator('[data-chat-bubble]').filter({ hasText: '这手炸弹漂亮！' })).toBeVisible();
    await expect(pageB.locator('[data-chat-unread]')).toHaveText('2');

    // Custom typed text message
    await pageA.locator('[data-chat-trigger]').click();
    await chatPanelA.locator('[data-chat-input]').fill('大家打得真不错！');
    await chatPanelA.locator('[data-chat-send]').click();
    await expect(chatPanelA).toContainText('大家打得真不错！');
    await chatPanelA.getByRole('button', { name: '关闭聊天面板' }).click();

    await expect(pageB.locator('[data-chat-unread]')).toHaveText('3');
    await pageB.locator('[data-chat-trigger]').click();
    const chatPanelB = pageB.locator('[data-chat-panel]');
    await expect(chatPanelB).toBeVisible();
    await expect(chatPanelB).toContainText('😄');
    await expect(chatPanelB).toContainText('这手炸弹漂亮！');
    await expect(chatPanelB).toContainText('大家打得真不错！');
    await expect(pageB.locator('[data-chat-unread]')).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(externalRequests).toEqual([]);
  } finally {
    await ctxA.close();
    await ctxB.close();
    await chatServer.close();
  }
});
