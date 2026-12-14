'use strict';

/**
 * Loopback-only read-only RPC client for Antigravity 2.0 LanguageServerService.
 *
 * MIT Attribution: authBootstrap resolution, daemon/hub_*.json discovery, and
 * Connect-Protocol CSRF retry conventions reference `antigravity-context-viewer`
 * (Copyright (c) 2026 Antigravity Context Viewer Contributors, MIT License).
 */

const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');
const zlib = require('node:zlib');
const { DEFAULT_DATA_DIR } = require('./sqlite-reader');

const LOOPBACK_ORIGIN_RE = /^https?:\/\/127\.0\.0\.1:(\d+)$/;

function normalizeLoopbackOrigin(rawOrigin) {
  if (!rawOrigin || typeof rawOrigin !== 'string') return null;
  try {
    const parsed = new URL(rawOrigin.trim());
    const origin = parsed.origin;
    const m = origin.match(LOOPBACK_ORIGIN_RE);
    if (!m) return null;
    const port = Number(m[1]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    return origin;
  } catch {
    return null;
  }
}

function isPidAlive(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

function discoverLiveDaemonHubs(options = {}) {
  const dataDir = options.dataDir || DEFAULT_DATA_DIR;
  const checkPid = typeof options.isPidAliveFn === 'function' ? options.isPidAliveFn : isPidAlive;
  const daemonDir = path.join(dataDir, 'daemon');
  const hubs = [];
  if (!fs.existsSync(daemonDir)) return hubs;

  let files = [];
  try {
    files = fs.readdirSync(daemonDir).filter((f) => /^hub_.*\.json$/i.test(f));
  } catch {
    return hubs;
  }

  for (const file of files) {
    const filePath = path.join(daemonDir, file);
    try {
      const st = fs.statSync(filePath);
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const pid = Number(raw?.pid);
      const csrfToken = typeof raw?.csrfToken === 'string' ? raw.csrfToken.trim() : '';
      if (!csrfToken || !checkPid(pid)) continue;

      const httpsPort = Number(raw?.httpsPort);
      const httpPort = Number(raw?.httpPort);
      const httpsOrigin =
        Number.isInteger(httpsPort) && httpsPort >= 1 && httpsPort <= 65535
          ? normalizeLoopbackOrigin(`https://127.0.0.1:${httpsPort}`)
          : null;
      const httpOrigin =
        Number.isInteger(httpPort) && httpPort >= 1 && httpPort <= 65535
          ? normalizeLoopbackOrigin(`http://127.0.0.1:${httpPort}`)
          : null;
      const origin = httpsOrigin || httpOrigin;
      if (!origin) continue;

      hubs.push({
        origin,
        httpsOrigin,
        httpOrigin,
        csrfToken,
        pid,
        mtimeMs: Number(st.mtimeMs) || 0
      });
    } catch {}
  }

  hubs.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return hubs;
}

function loadHostAuthBootstrap(options = {}) {
  if (options.authBootstrap === null) return null;
  if (options.dataDir && !options.authBootstrap) return null;

  let mod = options.authBootstrap || null;
  if (!mod) {
    try {
      mod = require('../../authBootstrap');
    } catch {
      try {
        mod = require('./authBootstrap');
      } catch {
        return null;
      }
    }
  }
  if (!mod || typeof mod !== 'object') return null;

  let origin = null;
  let port = 0;
  try {
    if (typeof mod.getActiveLsBaseUrl === 'function') {
      origin = normalizeLoopbackOrigin(mod.getActiveLsBaseUrl());
      if (origin) port = Number(new URL(origin).port) || 0;
    }
  } catch {}

  if (!origin) {
    try {
      if (typeof mod.getActiveLsPort === 'function') {
        const p = Number(mod.getActiveLsPort());
        if (Number.isInteger(p) && p >= 1 && p <= 65535) {
          port = p;
          origin = normalizeLoopbackOrigin(`http://127.0.0.1:${p}`);
        }
      }
    } catch {}
  }

  let csrfToken = '';
  try {
    if (typeof mod.getActiveLsCsrfToken === 'function') {
      csrfToken = String(mod.getActiveLsCsrfToken() || '').trim();
    }
  } catch {}

  if (!origin || !csrfToken) return null;
  return { origin, port, csrfToken };
}

function parseLoopbackUrl(url) {
  const parsed = new URL(url);
  if (parsed.hostname !== '127.0.0.1') {
    throw new Error('Refusing non-loopback RPC request');
  }
  return parsed;
}

function isAuthStatusError(err) {
  return Boolean(err && (err.statusCode === 401 || err.statusCode === 403 || /^HTTP 40[13]\b/.test(err.message)));
}

function defaultTransport({ url, method = 'GET', headers = {}, body = null, timeoutMs = 15000 }) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = parseLoopbackUrl(url);
    } catch (err) {
      reject(err);
      return;
    }
    const lib = parsed.protocol === 'https:' ? https : http;
    const req = lib.request(
      parsed,
      {
        agent: false,
        rejectUnauthorized: false,
        method,
        headers
      },
      (res) => {
        let text = '';
        res.on('data', (chunk) => {
          text += chunk;
        });
        res.on('end', () => {
          resolve({ statusCode: res.statusCode || 0, text });
        });
      }
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error('Local RPC timeout')));
    req.on('error', reject);
    if (body !== null && body !== undefined) {
      req.end(typeof body === 'string' ? body : JSON.stringify(body));
    } else {
      req.end();
    }
  });
}

async function resolveCsrfToken(rawOrigin, options = {}) {
  const origin = normalizeLoopbackOrigin(rawOrigin);
  if (!origin) return null;

  const bootstrap = loadHostAuthBootstrap(options);
  if (
    bootstrap &&
    (bootstrap.origin === origin || (bootstrap.port > 0 && Number(new URL(origin).port) === bootstrap.port))
  ) {
    return bootstrap.csrfToken;
  }

  const hubs = discoverLiveDaemonHubs(options);
  for (const hub of hubs) {
    if (hub.httpsOrigin === origin || hub.httpOrigin === origin) {
      return hub.csrfToken;
    }
  }

  const transport = typeof options.transport === 'function' ? options.transport : defaultTransport;
  try {
    let html = '';
    if (typeof options.fetchHtml === 'function') {
      html = await options.fetchHtml(origin);
    } else {
      const res = await transport({
        url: `${origin}/`,
        method: 'GET',
        headers: {},
        timeoutMs: options.timeoutMs || 3000
      });
      if (res && res.statusCode === 200) html = res.text || '';
    }
    const m = String(html || '').match(/window\.__APP_CONFIG__\s*=\s*(\{.*?\})\s*;/s);
    if (m) {
      const cfg = JSON.parse(m[1]);
      const token = typeof cfg?.csrfToken === 'string' ? cfg.csrfToken.trim() : '';
      if (token) return token;
    }
  } catch {}

  return null;
}

function defaultStreamFirstFrame({
  url,
  headers = {},
  envelope,
  timeoutMs = 2500,
  maxFrameBytes = 16 * 1024 * 1024
}) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = parseLoopbackUrl(url);
    } catch (err) {
      reject(err);
      return;
    }
    const lib = parsed.protocol === 'https:' ? https : http;
    let settled = false;
    let res = null;
    let req = null;
    let headerBuf = Buffer.alloc(0);
    let frameLen = -1;
    let frameFlags = 0;
    let payloadChunks = [];
    let payloadBytes = 0;

    const finish = (err, value = null) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      try {
        res?.destroy();
      } catch {}
      try {
        req?.destroy();
      } catch {}
      if (err) reject(err);
      else resolve(value);
    };

    const deadline = setTimeout(() => finish(new Error('Local stream RPC timeout')), timeoutMs);
    deadline.unref?.();

    req = lib.request(
      parsed,
      {
        agent: false,
        rejectUnauthorized: false,
        method: 'POST',
        headers
      },
      (response) => {
        res = response;
        const statusCode = res.statusCode || 0;
        if (statusCode !== 200) {
          let errText = '';
          res.on('data', (c) => {
            if (errText.length < 300) errText += c.toString('utf8');
          });
          res.on('end', () => {
            const err = new Error(`HTTP ${statusCode}: ${errText.slice(0, 200)}`);
            err.statusCode = statusCode;
            finish(err);
          });
          res.on('error', (err) => finish(err));
          return;
        }

        res.on('error', (err) => finish(err));
        res.on('data', (rawChunk) => {
          if (settled) return;
          const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
          let offset = 0;

          if (frameLen < 0) {
            const need = 5 - headerBuf.length;
            const take = Math.min(need, chunk.length);
            headerBuf = headerBuf.length
              ? Buffer.concat([headerBuf, chunk.subarray(0, take)])
              : chunk.subarray(0, take);
            offset += take;
            if (headerBuf.length < 5) return;
            frameFlags = headerBuf[0];
            frameLen = headerBuf.readUInt32BE(1);
            if ((frameFlags & 2) !== 0 || frameLen <= 0 || frameLen > maxFrameBytes) {
              finish(null, null);
              return;
            }
          }

          if (offset < chunk.length && payloadBytes < frameLen) {
            const take = Math.min(chunk.length - offset, frameLen - payloadBytes);
            payloadChunks.push(chunk.subarray(offset, offset + take));
            payloadBytes += take;
          }

          if (payloadBytes >= frameLen) {
            try {
              let payload = Buffer.concat(payloadChunks, payloadBytes);
              if ((frameFlags & 1) !== 0) {
                payload = zlib.gunzipSync(payload);
              }
              const parsedJson = JSON.parse(payload.toString('utf8'));
              finish(null, parsedJson);
            } catch (parseErr) {
              finish(new Error(`Invalid stream frame JSON: ${parseErr.message}`));
            }
          }
        });
        res.on('end', () => {
          if (!settled) finish(null, null);
        });
      }
    );

    req.setTimeout(timeoutMs, () => finish(new Error('Local stream RPC timeout')));
    req.on('error', (err) => finish(err));
    req.end(envelope);
  });
}

function createRpcClient(rawOrigin, options = {}) {
  const origin = normalizeLoopbackOrigin(rawOrigin);
  if (!origin) {
    throw new Error(`Invalid loopback origin: ${String(rawOrigin || '')}`);
  }

  const transport = typeof options.transport === 'function' ? options.transport : defaultTransport;
  const streamTransport =
    typeof options.streamTransport === 'function' ? options.streamTransport : defaultStreamFirstFrame;
  const timeoutMs = Number.isFinite(Number(options.timeoutMs)) ? Number(options.timeoutMs) : 15000;
  let activeToken = '';

  async function ensureToken(forceRefresh = false) {
    if (activeToken && !forceRefresh) return activeToken;
    const token = await resolveCsrfToken(origin, options);
    if (!token) {
      throw new Error(`Unable to resolve CSRF token for ${origin}`);
    }
    activeToken = token;
    return activeToken;
  }

  async function sendOnce(method, body, token) {
    const endpoint = `${origin}/exa.language_server_pb.LanguageServerService/${method}`;
    const res = await transport({
      url: endpoint,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-codeium-csrf-token': token
      },
      body: JSON.stringify(body || {}),
      timeoutMs
    });
    if (res.statusCode !== 200) {
      const err = new Error(`HTTP ${res.statusCode}: ${String(res.text || '').slice(0, 200)}`);
      err.statusCode = res.statusCode;
      throw err;
    }
    try {
      return JSON.parse(res.text || '{}');
    } catch (parseErr) {
      throw new Error(`Invalid JSON from ${method}: ${parseErr.message}`);
    }
  }

  async function withCsrfRetry(fn) {
    const token = await ensureToken(false);
    try {
      return await fn(token);
    } catch (err) {
      if (isAuthStatusError(err)) {
        activeToken = '';
        const refreshed = await ensureToken(true);
        return fn(refreshed);
      }
      throw err;
    }
  }

  async function call(method, body = {}) {
    return withCsrfRetry((token) => sendOnce(method, body, token));
  }

  async function streamContextWindowUsage(
    conversationId,
    { timeoutMs: streamTimeoutMs = 2500, maxFrameBytes = 16 * 1024 * 1024 } = {}
  ) {
    if (!conversationId || typeof conversationId !== 'string') return null;
    const emptyBounds = { startIndex: 0, endIndexExclusive: 0 };
    const bodyJson = JSON.stringify({
      conversationId,
      initialStepsPageBounds: emptyBounds,
      initialGeneratorMetadatasPageBounds: emptyBounds,
      initialExecutorMetadatasPageBounds: emptyBounds,
      trajectoryVerbosity: 2,
      disableRehydration: true
    });
    const bodyBuf = Buffer.from(bodyJson, 'utf8');
    const envelope = Buffer.allocUnsafe(5 + bodyBuf.length);
    envelope[0] = 0;
    envelope.writeUInt32BE(bodyBuf.length, 1);
    bodyBuf.copy(envelope, 5);

    const endpoint = `${origin}/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates`;
    const parsed = await withCsrfRetry((token) =>
      streamTransport({
        url: endpoint,
        headers: {
          'Content-Type': 'application/connect+json',
          'Connect-Protocol-Version': '1',
          'Accept-Encoding': 'identity',
          'x-codeium-csrf-token': token,
          'Content-Length': envelope.length
        },
        envelope,
        timeoutMs: streamTimeoutMs,
        maxFrameBytes
      })
    );
    return parsed?.update?.contextWindowUsage || parsed?.contextWindowUsage || null;
  }

  return {
    origin,
    call,
    getUserStatus: () => call('GetUserStatus', {}),
    getLoadCodeAssist: ({ forceRefresh = false } = {}) =>
      call('GetLoadCodeAssist', forceRefresh ? { forceRefresh: true } : {}),
    retrieveUserQuotaSummary: ({ forceRefresh = false } = {}) =>
      call('RetrieveUserQuotaSummary', forceRefresh ? { forceRefresh: true } : {}),
    getTokenBase: ({ workspaceUris = null } = {}) =>
      call(
        'GetTokenBase',
        Array.isArray(workspaceUris) && workspaceUris.length > 0 ? { workspaceUris } : {}
      ),
    streamContextWindowUsage,
    getCascadeTrajectory: (cascadeId) =>
      call('GetCascadeTrajectory', { cascadeId, trajectoryVerbosity: 2 }),
    getCascadeTrajectorySteps: (cascadeId, stepOffset = 0) =>
      call('GetCascadeTrajectorySteps', { cascadeId, stepOffset, trajectoryVerbosity: 2 }),
    getCascadeTrajectoryGeneratorMetadata: (cascadeId, { offset = 0, includeMessages = false } = {}) =>
      call('GetCascadeTrajectoryGeneratorMetadata', {
        cascadeId,
        generatorMetadataOffset: offset,
        includeMessages
      })
  };
}

module.exports = {
  normalizeLoopbackOrigin,
  isPidAlive,
  discoverLiveDaemonHubs,
  loadHostAuthBootstrap,
  resolveCsrfToken,
  createRpcClient
};
