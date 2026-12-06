'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const injectMain = require('../src/main/inject-main');

test('inject-main: isLocalMainFrameSender validates loopback and mainFrame', () => {
  const mf = { url: 'https://127.0.0.1:43000/c/123' };
  const okUrl = injectMain.isLocalMainFrameSender({
    senderFrame: mf,
    sender: { mainFrame: mf, getURL: () => mf.url }
  });
  assert.equal(okUrl.origin, 'https://127.0.0.1:43000');

  // Subframe rejected
  const subRejected = injectMain.isLocalMainFrameSender({
    senderFrame: { url: 'https://127.0.0.1:43000/iframe' },
    sender: { mainFrame: mf, getURL: () => mf.url }
  });
  assert.equal(subRejected, null);

  // External host rejected
  const extRejected = injectMain.isLocalMainFrameSender({
    senderFrame: { url: 'https://evil.example/c/123' },
    sender: { getURL: () => 'https://evil.example/c/123' }
  });
  assert.equal(extRejected, null);
});

test('inject-main: getWindowWebContents supports BrowserWindow, utils, and BaseWindow contentView', () => {
  const directWc = { isDestroyed: () => false, getURL: () => 'https://127.0.0.1:1000/' };
  assert.equal(injectMain.getWindowWebContents({ webContents: directWc }), directWc);

  const hubWc = { isDestroyed: () => false, getURL: () => 'https://127.0.0.1:2000/' };
  assert.equal(
    injectMain.getWindowWebContents({}, { utils: { getHubWebContents: () => hubWc } }),
    hubWc
  );

  const curtainWc = { isDestroyed: () => false, getURL: () => 'data:text/html,loading' };
  const mainViewWc = { isDestroyed: () => false, getURL: () => 'https://127.0.0.1:3000/' };
  assert.equal(
    injectMain.getWindowWebContents({
      contentView: { children: [{ webContents: curtainWc }, { webContents: mainViewWc }] }
    }),
    mainViewWc
  );
});

test('inject-main: registerIpcHandlers binds 6 channels once and enforces loopback origin', async () => {
  const handlers = new Map();
  const fakeIpcMain = {
    handle(channel, fn) {
      handlers.set(channel, fn);
    }
  };
  let seenOrigin = null;
  const fakeCollector = {
    getSessionSnapshot: async ({ origin }) => {
      seenOrigin = origin;
      return { ok: true, data: {} };
    },
    getContextBreakdown: async () => ({ ok: true, data: {} }),
    getQuotaSnapshot: async () => ({ ok: true, data: {} }),
    getUsageReport: async () => ({ ok: true, data: {} }),
    getTodayUsageSummary: async () => ({ ok: true, data: {} })
  };

  assert.equal(injectMain.registerIpcHandlers({ ipcMain: fakeIpcMain, collector: fakeCollector }), true);
  assert.equal(handlers.size, 6);
  for (const ch of [
    'agy-pitot:ping',
    'agy-pitot:get-session',
    'agy-pitot:get-context',
    'agy-pitot:get-quota',
    'agy-pitot:get-usage',
    'agy-pitot:get-today'
  ]) {
    assert.ok(handlers.has(ch));
  }

  // Unauthorized sender rejected
  const badRes = await handlers.get('agy-pitot:get-session')(
    { sender: { getURL: () => 'https://example.com/' } },
    { conversationId: '1' }
  );
  assert.equal(badRes.ok, false);

  // Authorized sender passes origin from event (not payload)
  const mf = { url: 'http://127.0.0.1:44444/c/abc' };
  const goodRes = await handlers.get('agy-pitot:get-session')(
    { senderFrame: mf, sender: { mainFrame: mf, getURL: () => mf.url } },
    { conversationId: '1', origin: 'https://spoofed.example' }
  );
  assert.equal(goodRes.ok, true);
  assert.equal(seenOrigin, 'http://127.0.0.1:44444');
});

test('inject-main: buildRendererBundle compiles cleanly with vm.Script', () => {
  const bundle = injectMain.buildRendererBundle();
  assert.ok(bundle.length > 5000);
  const script = new vm.Script(bundle, { filename: 'agy-pitot-renderer-bundle.js' });
  assert.ok(script);
  assert.ok(injectMain.PRELOAD_BRIDGE_SNIPPET.includes('agyPitotAPI'));
});


test('inject-main: buildRendererBundle caches default dir and bypasses cache for custom rendererDir', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');

  // Warm default cache
  const first = injectMain.buildRendererBundle();
  const origRead = fs.readFileSync;
  let reads = 0;
  fs.readFileSync = function (...args) {
    reads++;
    return origRead.apply(this, args);
  };
  try {
    const second = injectMain.buildRendererBundle();
    assert.equal(second, first);
    assert.equal(reads, 0);

    const customDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-rnd-'));
    try {
      for (const f of injectMain.RENDERER_FILES) {
        fs.writeFileSync(path.join(customDir, f), `/* custom ${f} */`, 'utf8');
      }
      const customBundle = injectMain.buildRendererBundle({ rendererDir: customDir });
      assert.equal(reads, injectMain.RENDERER_FILES.length);
      assert.ok(customBundle.includes('/* custom mount.js */'));
    } finally {
      fs.rmSync(customDir, { recursive: true, force: true });
    }
  } finally {
    fs.readFileSync = origRead;
  }
});

test('inject-main: ensureInjected coalesces concurrent calls, skips when alive, and installAgyPitot avoids double injection', async () => {
  const { EventEmitter } = require('node:events');

  function makeFakeWin() {
    const wc = new EventEmitter();
    wc.isDestroyed = () => false;
    wc.getURL = () => 'https://127.0.0.1:43000/c/11111111-1111-1111-1111-111111111111';
    const scripts = [];
    let alive = false;
    let releaseCheck;
    let pauseFirstCheck = false;
    wc.executeJavaScript = async (code) => {
      scripts.push(code);
      if (code.includes('isAlive()')) {
        if (pauseFirstCheck) {
          pauseFirstCheck = false;
          await new Promise((r) => {
            releaseCheck = r;
          });
        }
        return alive;
      }
      alive = true;
      return true;
    };
    const win = new EventEmitter();
    win.isDestroyed = () => false;
    win.webContents = wc;
    return {
      win,
      wc,
      scripts,
      pauseNextAliveCheck: () => {
        pauseFirstCheck = true;
      },
      releaseAliveCheck: () => releaseCheck?.(),
      bundleExecCount: () => scripts.filter((s) => !s.includes('isAlive()')).length
    };
  }

  // 1. Concurrent non-forced ensureInjected calls coalesce via inFlightByWc
  const fake1 = makeFakeWin();
  fake1.pauseNextAliveCheck();
  const p1 = injectMain.ensureInjected(fake1.win, { force: false });
  const p2 = injectMain.ensureInjected(fake1.win, { force: false });
  await new Promise((r) => setTimeout(r, 5));
  fake1.releaseAliveCheck();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1, true);
  assert.equal(r2, true);
  assert.equal(fake1.bundleExecCount(), 1);

  // 2. Subsequent non-forced call sees isAlive() === true and skips bundle execution
  const r3 = await injectMain.ensureInjected(fake1.win, { force: false });
  assert.equal(r3, true);
  assert.equal(fake1.bundleExecCount(), 1);

  // 3. installAgyPitot handles dom-ready followed by did-finish-load without double-injecting
  const fake2 = makeFakeWin();
  const fakeIpcMain = { handle() {} };
  injectMain.installAgyPitot(fake2.win, { ipcMain: fakeIpcMain, collector: {} });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(fake2.bundleExecCount(), 1);

  fake2.wc.emit('dom-ready');
  fake2.wc.emit('did-finish-load');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(fake2.bundleExecCount(), 1);
});

test('inject-main: registerIpcHandlers binds before-quit/will-quit flush hook on Electron app once', () => {
  const { EventEmitter } = require('node:events');
  const fakeApp = new EventEmitter();
  const fakeIpcMain = { handle() {} };
  let flushes = 0;
  const fakeCollector = {
    flushUsageCacheSync() {
      flushes++;
    }
  };

  assert.equal(
    injectMain.registerIpcHandlers({ ipcMain: fakeIpcMain, collector: fakeCollector, app: fakeApp }),
    true
  );
  fakeApp.emit('before-quit');
  assert.equal(flushes, 1);
  // Second before-quit does not double-fire because once() was used
  fakeApp.emit('before-quit');
  assert.equal(flushes, 1);
});

test('inject-main: agy-pitot:ping reports contextUsageIndicatorEnabled for v2.38+ and legacy hosts', async () => {
  const mf = { url: 'http://127.0.0.1:41234/c/abc' };
  const senderEvt = { senderFrame: mf, sender: { mainFrame: mf, getURL: () => mf.url } };

  const handlers238 = new Map();
  injectMain.registerIpcHandlers({
    ipcMain: { handle: (ch, fn) => handlers238.set(ch, fn) },
    collector: {},
    hostVersion: '2.38.0',
    hostPathsOptions: {
      existsSync: () => true,
      readFileSync: () => JSON.stringify({ userSettings: { contextUsageIndicatorEnabled: true } })
    }
  });
  const res238 = await handlers238.get('agy-pitot:ping')(senderEvt, {});
  assert.equal(res238.ok, true);
  assert.equal(res238.hostVersion, '2.38.0');
  assert.equal(res238.contextUsageIndicatorEnabled, true);

  const handlersLegacy = new Map();
  injectMain.registerIpcHandlers({
    ipcMain: { handle: (ch, fn) => handlersLegacy.set(ch, fn) },
    collector: {},
    hostVersion: '2.36.0',
    hostPathsOptions: { existsSync: () => false }
  });
  const resLegacy = await handlersLegacy.get('agy-pitot:ping')(senderEvt, {});
  assert.equal(resLegacy.ok, true);
  assert.equal(resLegacy.contextUsageIndicatorEnabled, true);
});
