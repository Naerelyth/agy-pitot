'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const rpcClient = require('../src/main/rpc-client');

test('rpc-client: normalizeLoopbackOrigin accepts loopback and rejects non-loopback', () => {
  assert.equal(rpcClient.normalizeLoopbackOrigin('https://127.0.0.1:42100/foo'), 'https://127.0.0.1:42100');
  assert.equal(rpcClient.normalizeLoopbackOrigin('http://127.0.0.1:8080'), 'http://127.0.0.1:8080');
  assert.equal(rpcClient.normalizeLoopbackOrigin('https://example.com:443'), null);
  assert.equal(rpcClient.normalizeLoopbackOrigin('http://localhost:8080'), null);
  assert.equal(rpcClient.normalizeLoopbackOrigin('http://127.0.0.1:99999'), null);
  assert.equal(rpcClient.normalizeLoopbackOrigin('not-a-url'), null);
});

test('rpc-client: resolveCsrfToken prioritizes authBootstrap > daemon hub > HTML __APP_CONFIG__', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-rpc-'));
  try {
    const daemonDir = path.join(tmpDir, 'daemon');
    fs.mkdirSync(daemonDir, { recursive: true });
    fs.writeFileSync(
      path.join(daemonDir, 'hub_1.json'),
      JSON.stringify({ pid: process.pid, httpsPort: 45100, csrfToken: 'daemon-tok' }),
      'utf8'
    );

    const tokenFromBootstrap = await rpcClient.resolveCsrfToken('https://127.0.0.1:45100', {
      dataDir: tmpDir,
      authBootstrap: {
        getActiveLsBaseUrl: () => 'https://127.0.0.1:45100',
        getActiveLsCsrfToken: () => 'boot-tok'
      }
    });
    assert.equal(tokenFromBootstrap, 'boot-tok');

    // Different origin must NOT leak bootstrap token -> falls back to daemon hub
    const tokenMismatch = await rpcClient.resolveCsrfToken('https://127.0.0.1:45100', {
      dataDir: tmpDir,
      authBootstrap: {
        getActiveLsBaseUrl: () => 'https://127.0.0.1:45999',
        getActiveLsCsrfToken: () => 'wrong-origin-tok'
      }
    });
    assert.equal(tokenMismatch, 'daemon-tok');

    // Port without daemon hub falls back to HTML __APP_CONFIG__
    const tokenHtml = await rpcClient.resolveCsrfToken('http://127.0.0.1:45200', {
      dataDir: tmpDir,
      authBootstrap: null,
      fetchHtml: async () => '<html><script>window.__APP_CONFIG__ = {"csrfToken":"html-tok"};</script></html>'
    });
    assert.equal(tokenHtml, 'html-tok');

    // v2.40.0 HTTP WINDOW_ORIGIN authBootstrap (baseUrl and port-only fallback)
    const tokenHttpBase = await rpcClient.resolveCsrfToken('http://127.0.0.1:35997', {
      dataDir: tmpDir,
      authBootstrap: {
        getActiveLsBaseUrl: () => 'http://127.0.0.1:35997',
        getActiveLsPort: () => 35997,
        getActiveLsCsrfToken: () => 'v240-http-tok'
      }
    });
    assert.equal(tokenHttpBase, 'v240-http-tok');

    const tokenPortOnly = await rpcClient.resolveCsrfToken('http://127.0.0.1:35998', {
      dataDir: tmpDir,
      authBootstrap: {
        getActiveLsPort: () => 35998,
        getActiveLsCsrfToken: () => 'v240-port-tok'
      }
    });
    assert.equal(tokenPortOnly, 'v240-port-tok');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('rpc-client: createRpcClient sends Connect headers and retries once on 401/403', async () => {
  let tokenVersion = 1;
  const seenCalls = [];

  const client = rpcClient.createRpcClient('https://127.0.0.1:45300', {
    authBootstrap: {
      getActiveLsBaseUrl: () => 'https://127.0.0.1:45300',
      getActiveLsCsrfToken: () => `tok-${tokenVersion}`
    },
    transport: async ({ url, method, headers, body }) => {
      seenCalls.push({ url, method, headers, body });
      if (headers['x-codeium-csrf-token'] === 'tok-1') {
        tokenVersion = 2;
        return { statusCode: 401, text: 'Unauthorized' };
      }
      return { statusCode: 200, text: JSON.stringify({ ok: true, groups: [] }) };
    }
  });

  const res = await client.retrieveUserQuotaSummary();
  assert.deepEqual(res, { ok: true, groups: [] });
  assert.equal(seenCalls.length, 2);
  assert.equal(seenCalls[0].headers['Connect-Protocol-Version'], '1');
  assert.equal(seenCalls[0].headers['x-codeium-csrf-token'], 'tok-1');
  assert.equal(seenCalls[1].headers['x-codeium-csrf-token'], 'tok-2');
  assert.ok(seenCalls[0].url.endsWith('/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary'));

  assert.throws(() => rpcClient.createRpcClient('https://evil.com:443'), /Invalid loopback origin/);
});

test('rpc-client: streamContextWindowUsage and getTokenBase send Connect envelopes and retry on 401', async () => {
  let tokenVersion = 1;
  const streamCalls = [];
  const unaryCalls = [];

  const client = rpcClient.createRpcClient('https://127.0.0.1:45301', {
    authBootstrap: {
      getActiveLsBaseUrl: () => 'https://127.0.0.1:45301',
      getActiveLsCsrfToken: () => `stok-${tokenVersion}`
    },
    transport: async ({ url, headers, body }) => {
      unaryCalls.push({ url, headers, body: JSON.parse(body || '{}') });
      return { statusCode: 200, text: JSON.stringify({ customizationTokenBase: { totalTokens: 1200, groups: [] } }) };
    },
    streamTransport: async ({ url, headers, envelope }) => {
      streamCalls.push({ url, headers, envelope });
      if (headers['x-codeium-csrf-token'] === 'stok-1') {
        tokenVersion = 2;
        const err = new Error('HTTP 401');
        err.statusCode = 401;
        throw err;
      }
      return {
        update: {
          contextWindowUsage: {
            estimatedTokensUsed: 50000,
            maxContextTokens: 512000,
            tokenGroups: [{ name: 'Skills', type: 'TOKEN_TYPE_SKILLS', numTokens: 3200 }]
          }
        }
      };
    }
  });

  const usage = await client.streamContextWindowUsage('conv-123');
  assert.equal(usage.maxContextTokens, 512000);
  assert.equal(usage.tokenGroups[0].type, 'TOKEN_TYPE_SKILLS');
  assert.equal(streamCalls.length, 2);
  assert.equal(streamCalls[0].headers['Content-Type'], 'application/connect+json');
  assert.equal(streamCalls[0].envelope[0], 0);
  const bodyLen = streamCalls[0].envelope.readUInt32BE(1);
  const bodyObj = JSON.parse(streamCalls[0].envelope.subarray(5, 5 + bodyLen).toString('utf8'));
  assert.equal(bodyObj.conversationId, 'conv-123');
  assert.deepEqual(bodyObj.initialStepsPageBounds, { startIndex: 0, endIndexExclusive: 0 });
  assert.deepEqual(bodyObj.initialGeneratorMetadatasPageBounds, { startIndex: 0, endIndexExclusive: 0 });
  assert.deepEqual(bodyObj.initialExecutorMetadatasPageBounds, { startIndex: 0, endIndexExclusive: 0 });
  assert.equal(bodyObj.trajectoryVerbosity, 2);

  const tokenBase = await client.getTokenBase({ workspaceUris: ['file:///repo/app'] });
  assert.equal(tokenBase.customizationTokenBase.totalTokens, 1200);
  assert.ok(unaryCalls[0].url.endsWith('/exa.language_server_pb.LanguageServerService/GetTokenBase'));
  assert.deepEqual(unaryCalls[0].body, { workspaceUris: ['file:///repo/app'] });
});

test('rpc-client: getLoadCodeAssist and retrieveUserQuotaSummary forward forceRefresh payload when requested', async () => {
  const seen = [];
  const client = rpcClient.createRpcClient('https://127.0.0.1:45302', {
    authBootstrap: {
      getActiveLsBaseUrl: () => 'https://127.0.0.1:45302',
      getActiveLsCsrfToken: () => 'tok-lca'
    },
    transport: async ({ url, body }) => {
      seen.push({ url, body: JSON.parse(body || '{}') });
      return { statusCode: 200, text: JSON.stringify({ response: {} }) };
    }
  });

  await client.getLoadCodeAssist();
  await client.getLoadCodeAssist({ forceRefresh: true });
  await client.retrieveUserQuotaSummary();
  await client.retrieveUserQuotaSummary({ forceRefresh: true });

  assert.equal(seen.length, 4);
  assert.ok(seen[0].url.endsWith('/GetLoadCodeAssist'));
  assert.deepEqual(seen[0].body, {});
  assert.deepEqual(seen[1].body, { forceRefresh: true });
  assert.ok(seen[2].url.endsWith('/RetrieveUserQuotaSummary'));
  assert.deepEqual(seen[2].body, {});
  assert.deepEqual(seen[3].body, { forceRefresh: true });
});
