'use strict';

/**
 * Main-process bridge and renderer injector for Antigravity 2.0.
 *
 * MIT Attribution: BaseWindow/contentView WebContents discovery and loopback
 * main-frame IPC sender verification reference `antigravity-context-viewer`
 * (Copyright (c) 2026 Antigravity Context Viewer Contributors, MIT License).
 */

const fs = require('node:fs');
const path = require('node:path');
const { readHostContextIndicatorSetting } = require('./paths');
const { normalizeLoopbackOrigin } = require('./rpc-client');
const { createCollector } = require('./collector');

const DEFAULT_RENDERER_DIR = path.join(__dirname, '..', 'renderer');
const RENDERER_FILES = [
  'theme.js',
  'format.js',
  'css-shared.js',
  'css-composer.js',
  'css-topbar.js',
  'styles.js',
  'ui-kit.js',
  'host-contracts.js',
  'dom-anchors.js',
  'composer-cards.js',
  'composer-bar.js',
  'topbar-bar.js',
  'mount.js'
];

const PRELOAD_BRIDGE_SNIPPET = `
try {
  if (typeof electron_1 !== "undefined" && electron_1.contextBridge && electron_1.ipcRenderer) {
    electron_1.contextBridge.exposeInMainWorld("agyPitotAPI", {
      ping: () => electron_1.ipcRenderer.invoke("agy-pitot:ping"),
      getSession: (payload) => electron_1.ipcRenderer.invoke("agy-pitot:get-session", payload),
      getContext: (payload) => electron_1.ipcRenderer.invoke("agy-pitot:get-context", payload),
      getQuota: (payload) => electron_1.ipcRenderer.invoke("agy-pitot:get-quota", payload),
      getUsage: (payload) => electron_1.ipcRenderer.invoke("agy-pitot:get-usage", payload),
      getToday: () => electron_1.ipcRenderer.invoke("agy-pitot:get-today")
    });
  }
} catch (_agyPitotPreloadErr) {}
`.trim();

const registeredIpcMains = new WeakSet();
const boundApps = new WeakSet();
const boundWindows = new WeakSet();
const boundWebContents = new WeakSet();
const injectionTimers = new WeakMap();
const probeTimers = new WeakMap();
const inFlightByWc = new WeakMap();

let defaultCollector = null;
function getDefaultCollector() {
  if (!defaultCollector) defaultCollector = createCollector();
  return defaultCollector;
}

function bindAppQuitFlush(collector, appOverride = null) {
  let app = appOverride;
  if (!app) {
    try {
      app = require('electron').app;
    } catch {}
  }
  if (!app || typeof app.once !== 'function' || boundApps.has(app)) return;
  boundApps.add(app);
  const flush = () => {
    try {
      collector?.flushUsageCacheSync?.();
    } catch {}
  };
  app.once('before-quit', flush);
  app.once('will-quit', flush);
}

function isLocalMainFrameSender(event) {
  try {
    const rawUrl = event?.senderFrame?.url || event?.sender?.getURL?.() || '';
    const origin = normalizeLoopbackOrigin(rawUrl);
    if (!origin) return null;
    if (event.senderFrame && event.sender?.mainFrame && event.senderFrame !== event.sender.mainFrame) {
      return null;
    }
    return new URL(rawUrl);
  } catch {
    return null;
  }
}

function getWindowWebContents(win, options = {}) {
  if (!win || win.isDestroyed?.()) return null;
  if (win.webContents && !win.webContents.isDestroyed?.()) return win.webContents;

  let utils = options.utils || null;
  if (!utils) {
    try {
      utils = require('../../utils');
    } catch {
      try {
        utils = require('./utils');
      } catch {}
    }
  }
  try {
    if (utils && typeof utils.getHubWebContents === 'function') {
      const wc = utils.getHubWebContents(win);
      if (wc && !wc.isDestroyed?.()) return wc;
    }
  } catch {}

  try {
    const children = win.contentView?.children;
    if (Array.isArray(children)) {
      for (const child of children) {
        const wc = child?.webContents;
        if (wc && !wc.isDestroyed?.()) {
          const url = wc.getURL?.() || '';
          if (/^https?:\/\/127\.0\.0\.1:\d+\//.test(url)) return wc;
        }
      }
      for (const child of children) {
        const wc = child?.webContents;
        if (wc && !wc.isDestroyed?.()) {
          const url = wc.getURL?.() || '';
          if (!url.startsWith('data:')) return wc;
        }
      }
    }
  } catch {}

  return null;
}

const RESOLVED_DEFAULT_RENDERER_DIR = path.resolve(DEFAULT_RENDERER_DIR);
let cachedDefaultBundle = null;

function buildRendererBundle(options = {}) {
  const rendererDir = options.rendererDir || DEFAULT_RENDERER_DIR;
  const useCache = !options.rendererDir || path.resolve(rendererDir) === RESOLVED_DEFAULT_RENDERER_DIR;
  if (useCache && cachedDefaultBundle !== null) {
    return cachedDefaultBundle;
  }
  const parts = RENDERER_FILES.map((filename) =>
    fs.readFileSync(path.join(rendererDir, filename), 'utf8')
  );
  const bundle = [
    '(function(){',
    '"use strict";',
    parts.join('\n'),
    'try{if(globalThis.__AgyPitotModules&&globalThis.__AgyPitotModules.mount){globalThis.__AgyPitotModules.mount.start();}}catch(_e){}',
    '})();',
    'true;'
  ].join('\n');
  if (useCache) cachedDefaultBundle = bundle;
  return bundle;
}

function isHostBefore238(versionStr) {
  const m = typeof versionStr === 'string' ? versionStr.trim().match(/^(\d+)\.(\d+)/) : null;
  if (!m) return false;
  const maj = Number(m[1]);
  const min = Number(m[2]);
  return maj < 2 || (maj === 2 && min < 38);
}

function registerIpcHandlers(options = {}) {
  let ipcMain = options.ipcMain || null;
  if (!ipcMain) {
    try {
      ipcMain = require('electron').ipcMain;
    } catch {}
  }
  if (!ipcMain || typeof ipcMain.handle !== 'function') return false;
  if (registeredIpcMains.has(ipcMain)) return true;
  registeredIpcMains.add(ipcMain);

  const collector = options.collector || getDefaultCollector();
  let electronApp = options.app || null;
  if (!electronApp) {
    try {
      electronApp = require('electron').app;
    } catch {}
  }
  bindAppQuitFlush(collector, electronApp);

  const guardAndRun = (handler) => async (event, payload) => {
    const url = isLocalMainFrameSender(event);
    if (!url) {
      return { ok: false, error: 'Unauthorized sender' };
    }
    try {
      return await handler({ origin: url.origin, payload: payload && typeof payload === 'object' ? payload : {} });
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  };

  ipcMain.handle(
    'agy-pitot:ping',
    guardAndRun(async ({ origin }) => {
      let hostVersion = options.hostVersion || null;
      if (!hostVersion) {
        try {
          hostVersion = electronApp?.getVersion?.() || null;
        } catch {}
      }
      const contextUsageIndicatorEnabled = isHostBefore238(hostVersion)
        ? true
        : readHostContextIndicatorSetting(options.hostPathsOptions);
      return { ok: true, origin, hostVersion, contextUsageIndicatorEnabled };
    })
  );

  ipcMain.handle(
    'agy-pitot:get-session',
    guardAndRun(async ({ origin, payload }) =>
      collector.getSessionSnapshot({
        origin,
        conversationId: payload.conversationId || '',
        contextLimitHint: payload.contextLimitHint ?? null
      })
    )
  );

  ipcMain.handle(
    'agy-pitot:get-context',
    guardAndRun(async ({ origin, payload }) =>
      collector.getContextBreakdown({
        origin,
        conversationId: payload.conversationId || '',
        contextLimitHint: payload.contextLimitHint ?? null
      })
    )
  );

  ipcMain.handle(
    'agy-pitot:get-quota',
    guardAndRun(async ({ origin, payload }) =>
      collector.getQuotaSnapshot({
        origin,
        force: payload.force === true,
        manual: payload.manual === true,
        freshProfile: payload.freshProfile === true,
        currentModel: payload.currentModel || null
      })
    )
  );

  ipcMain.handle(
    'agy-pitot:get-usage',
    guardAndRun(async ({ origin, payload }) =>
      collector.getUsageReport({
        origin,
        period: payload.period || '7D',
        selectedDateKey: payload.selectedDateKey || null,
        force: payload.force === true
      })
    )
  );

  ipcMain.handle(
    'agy-pitot:get-today',
    guardAndRun(async () => collector.getTodayUsageSummary())
  );

  return true;
}

async function ensureInjected(win, options = {}) {
  try {
    if (!win || win.isDestroyed?.()) return false;
    const wc = getWindowWebContents(win, options);
    const url = wc?.getURL?.() || '';
    if (!wc || wc.isDestroyed?.() || !/^https?:\/\/127\.0\.0\.1:\d+\//.test(url)) {
      const attempt = Number(options.attempt || 0);
      const delays = [300, 700, 1500];
      if (attempt < delays.length && !win.isDestroyed?.()) {
        const prev = injectionTimers.get(win);
        if (prev) clearTimeout(prev);
        const timer = setTimeout(() => {
          injectionTimers.delete(win);
          void ensureInjected(win, { ...options, attempt: attempt + 1 });
        }, delays[attempt]);
        injectionTimers.set(win, timer);
      }
      return false;
    }

    const existing = inFlightByWc.get(wc);
    if (existing) {
      if (!options.force) return existing;
      await existing.catch(() => {});
      if (win.isDestroyed?.() || wc.isDestroyed?.()) return false;
    }

    const run = (async () => {
      if (!options.force) {
        try {
          const alive = await wc.executeJavaScript('Boolean(window.__AgyPitot && window.__AgyPitot.isAlive())');
          if (alive === true) return true;
        } catch {}
      }

      const bundle = buildRendererBundle(options);
      await wc.executeJavaScript(bundle);
      return true;
    })();

    inFlightByWc.set(wc, run);
    try {
      return await run;
    } finally {
      if (inFlightByWc.get(wc) === run) {
        inFlightByWc.delete(wc);
      }
    }
  } catch {
    return false;
  }
}

function installAgyPitot(win, options = {}) {
  registerIpcHandlers(options);
  if (!win || win.isDestroyed?.()) return;

  if (!boundWindows.has(win)) {
    boundWindows.add(win);
    const onActive = () => {
      void ensureInjected(win, { ...options, force: false });
    };
    win.on?.('show', onActive);
    win.on?.('focus', onActive);
  }

  const bindWc = (wc) => {
    if (!wc || boundWebContents.has(wc)) return;
    boundWebContents.add(wc);
    wc.on?.('did-finish-load', () => {
      void ensureInjected(win, { ...options, force: false });
    });
    wc.on?.('dom-ready', () => {
      void ensureInjected(win, { ...options, force: false });
    });
    wc.on?.('did-navigate', () => {
      void ensureInjected(win, { ...options, force: false });
    });
    wc.on?.('did-navigate-in-page', () => {
      void ensureInjected(win, { ...options, force: false });
    });
  };

  const initialWc = getWindowWebContents(win, options);
  if (initialWc) {
    bindWc(initialWc);
    void ensureInjected(win, { ...options, force: false });
  } else {
    const prevProbe = probeTimers.get(win);
    if (prevProbe) clearInterval(prevProbe);
    let retries = 0;
    const timer = setInterval(() => {
      retries++;
      const candidate = getWindowWebContents(win, options);
      if (candidate) {
        clearInterval(timer);
        probeTimers.delete(win);
        bindWc(candidate);
        void ensureInjected(win, { ...options, force: false });
      } else if (retries >= 10 || win.isDestroyed?.()) {
        clearInterval(timer);
        probeTimers.delete(win);
      }
    }, 150);
    probeTimers.set(win, timer);
    win.once?.('closed', () => {
      const t = probeTimers.get(win);
      if (t) {
        clearInterval(t);
        probeTimers.delete(win);
      }
    });
  }
}

module.exports = {
  PRELOAD_BRIDGE_SNIPPET,
  RENDERER_FILES,
  isLocalMainFrameSender,
  getWindowWebContents,
  buildRendererBundle,
  registerIpcHandlers,
  ensureInjected,
  installAgyPitot
};
