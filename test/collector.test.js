'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { DatabaseSync } = require('node:sqlite');

const { createCollector, httpsGetLimited } = require('../src/main/collector');
const pricing = require('../src/core/pricing');

function encodeVarint(value) {
  let v = BigInt(value);
  const bytes = [];
  while (v >= 0x80n) {
    bytes.push(Number((v & 0x7fn) | 0x80n));
    v >>= 7n;
  }
  bytes.push(Number(v));
  return Buffer.from(bytes);
}
function fVarint(n, v) {
  return Buffer.concat([encodeVarint((n << 3) | 0), encodeVarint(v)]);
}
function fBytes(n, b) {
  const buf = Buffer.isBuffer(b) ? b : Buffer.from(String(b), 'utf8');
  return Buffer.concat([encodeVarint((n << 3) | 2), encodeVarint(buf.length), buf]);
}

function buildConversationDb(
  dbPath,
  {
    inputTokens = 1000,
    outputTokens = 200,
    cacheReadTokens = 3000,
    createdAtSec = 1795508720,
    modelDisplayName = 'Gemini 4 Hydrogen (High)',
    sectionText = 'System info'
  } = {}
) {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, error_details BLOB);
    CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER DEFAULT 0);
  `);
  const tsBuf = Buffer.concat([fVarint(1, createdAtSec), fVarint(2, 0)]);
  const stepMeta = fBytes(1, tsBuf);
  const toolMeta = Buffer.concat([
    fBytes(1, Buffer.concat([fVarint(1, createdAtSec + 1), fVarint(2, 0)])),
    fBytes(7, Buffer.concat([fVarint(1, createdAtSec + 5), fVarint(2, 0)]))
  ]);
  db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(0, 14, 3, stepMeta, null);
  db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(1, 15, 3, stepMeta, null);
  db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(2, 23, 3, stepMeta, null);
  db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(3, 5, 3, toolMeta, null);

  const cmBuf = Buffer.concat([
    fVarint(3, 1525),
    fBytes(4, Buffer.concat([fVarint(2, inputTokens), fVarint(3, outputTokens), fVarint(5, cacheReadTokens)])),
    fBytes(9, Buffer.concat([fVarint(1, 2), fBytes(10, fVarint(2, 2))])),
    fBytes(19, 'gemini-4-hydrogen'),
    fBytes(21, modelDisplayName),
    fBytes(16, Buffer.concat([fBytes(1, 'identity'), fBytes(2, sectionText), fVarint(6, 1)])),
    fBytes(2, Buffer.concat([fVarint(2, 1), fVarint(4, 1500)]))
  ]);
  db.prepare('INSERT INTO gen_metadata VALUES (?, ?, ?)').run(0, Buffer.concat([fBytes(1, cmBuf), fBytes(2, encodeVarint(1))]), 0);
  db.close();
}

test('collector: quota TTL, session RPC + SQLite fallback, on-demand context, usage stateDir isolation, avatar', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-col-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  const convDir = path.join(dataDir, 'conversations');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });

  try {
    const sumDb = new DatabaseSync(path.join(dataDir, 'conversation_summaries.db'));
    sumDb.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY, title TEXT DEFAULT '', preview TEXT DEFAULT '',
        step_count INTEGER DEFAULT 0, last_modified_time TEXT NOT NULL, status TEXT DEFAULT '',
        project_id TEXT DEFAULT '', agent_name TEXT DEFAULT '', parent_conversation_id TEXT DEFAULT '',
        nesting_depth INTEGER DEFAULT 0, killed INTEGER DEFAULT 0, last_user_input_time TEXT NOT NULL,
        raw_summary BLOB
      );
    `);
    const ins = sumDb.prepare('INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    ins.run('main-1', 'Main Session', 'Main Session', 2, '2026-11-24 08:00:00+00:00',
      'CASCADE_RUN_STATUS_IDLE', 'p1', '', '', 0, 0, '2026-11-24 08:00:00+00:00', fBytes(1, 'Main Session'));
    ins.run('sub-1', '', '', 2, '2026-11-24 08:01:00+00:00',
      'CASCADE_RUN_STATUS_RUNNING', 'p1', 'self', 'main-1', 1, 0, '2026-11-24 08:01:00+00:00',
      fBytes(17, Buffer.concat([fBytes(5, 'main-1'), fBytes(6, 'main-1'), fBytes(8, Buffer.concat([fBytes(1, 'self'), fBytes(2, 'Worker')]))])));
    sumDb.close();

    buildConversationDb(path.join(convDir, 'main-1.db'), { inputTokens: 1000 });
    buildConversationDb(path.join(convDir, 'sub-1.db'), { inputTokens: 2000 });

    let nowMs = Date.parse('2026-11-24T10:00:00Z');
    let quotaRpcCount = 0;
    let rpcShouldFail = false;

    const collector = createCollector({
      dataDir,
      stateDir,
      pricingSyncEnabled: false,
      nowFn: () => nowMs,
      fetchUrlFn: async () => ({ contentType: 'image/png', buffer: Buffer.from('fakepng') }),
      createRpcClientFn: () => ({
        retrieveUserQuotaSummary: async () => {
          quotaRpcCount++;
          return {
            response: {
              groups: [
                {
                  groupId: 'gemini-main',
                  displayName: 'Gemini',
                  buckets: [{ bucketId: 'b1', window: '5h', remainingFraction: 0.8, resetTime: '2026-11-24T12:00:00Z' }]
                }
              ]
            }
          };
        },
        getUserStatus: async () => ({
          userStatus: {
            name: 'Pilot',
            email: 'pilot@example.com',
            profilePictureUrl: 'https://example.com/pic.png',
            userTier: { id: 'g1-ultra-lite-tier' },
            cascadeModelConfigData: {
              clientModelConfigs: [{ label: 'Gemini 4 Hydrogen (High)', maxContextTokens: 1000000 }]
            }
          }
        }),
        getCascadeTrajectoryGeneratorMetadata: async (id, opts) => {
          if (rpcShouldFail) throw new Error('RPC down');
          if (opts.includeMessages) {
            return {
              generatorMetadata: [
                {
                  chatModel: {
                    modelDisplayName: 'Gemini 4 Hydrogen (High)',
                    usage: { inputTokens: 5000, cacheReadTokens: 15000 },
                    promptSections: [{ title: 'identity', content: 'A'.repeat(400), tokenType: 'TOKEN_TYPE_SYSTEM_PROMPT' }],
                    tools: [{ name: 'read_file', description: 'read', jsonSchemaString: '{}', serverName: '' }],
                    messagePrompts: [{ numTokens: 12000 }]
                  }
                }
              ]
            };
          }
          return {
            generatorMetadata: [
              {
                chatModel: {
                  modelDisplayName: 'Gemini 4 Hydrogen (High)',
                  usage: { inputTokens: id === 'main-1' ? 5000 : 2000, outputTokens: 300, cacheReadTokens: 10000 },
                  chatStartMetadata:
                    id === 'main-1'
                      ? { startStepIndex: 2, contextWindowMetadata: { truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT' } }
                      : undefined,
                  timeToFirstToken: '1.5s',
                  streamingDuration: '3.0s'
                }
              }
            ]
          };
        }
      })
    });

    // 1. Quota TTL cache + avatar caching
    const q1 = await collector.getQuotaSnapshot({ origin: 'https://127.0.0.1:45000' });
    assert.equal(q1.ok, true);
    assert.equal(q1.cached, false);
    assert.equal(q1.data.profile.planBadge, 'Ultra');
    assert.ok(q1.data.profile.avatarDataUrl.startsWith('data:image/png;base64,'));
    assert.equal(quotaRpcCount, 1);

    const q2 = await collector.getQuotaSnapshot({ origin: 'https://127.0.0.1:45000' });
    assert.equal(q2.cached, true);
    assert.equal(quotaRpcCount, 1);

    nowMs += 5 * 60 * 1000;
    const q3 = await collector.getQuotaSnapshot({ origin: 'https://127.0.0.1:45000' });
    assert.equal(q3.cached, false);
    assert.equal(quotaRpcCount, 2);

    // 2. Session snapshot via RPC + subagent (recovers lastCallTimestampMs & toolTimeMs from SQLite fast path)
    const s1 = await collector.getSessionSnapshot({ origin: 'https://127.0.0.1:45000', conversationId: 'main-1' });
    assert.equal(s1.ok, true);
    assert.equal(s1.source, 'rpc');
    assert.equal(s1.data.main.turns, 1);
    assert.equal(s1.data.main.lastCallTimestampMs, 1795508721000);
    assert.equal(s1.data.main.toolTimeMs, 4000);
    assert.equal(s1.data.main.waterline.contextLimit, 1000000);
    assert.equal(s1.data.main.compaction.compacted, true);
    assert.equal(s1.data.main.compaction.count, 1);
    assert.equal(s1.data.subagentSummary.badgeText, '1/1');

    // 3. Context breakdown on-demand (RPC) and fallback (SQLite)
    const c1 = await collector.getContextBreakdown({ origin: 'https://127.0.0.1:45000', conversationId: 'main-1' });
    assert.equal(c1.ok, true);
    assert.equal(c1.source, 'rpc');
    assert.equal(c1.data.exactPromptTokens, 20000);

    rpcShouldFail = true;
    const sFallback = await collector.getSessionSnapshot({ origin: 'https://127.0.0.1:45000', conversationId: 'main-1' });
    assert.equal(sFallback.ok, true);
    assert.equal(sFallback.source, 'sqlite');
    assert.equal(sFallback.data.main.compaction.compacted, true);
    assert.equal(sFallback.data.main.compaction.count, 1);

    const cFallback = await collector.getContextBreakdown({ origin: 'https://127.0.0.1:45000', conversationId: 'main-1' });
    assert.equal(cFallback.ok, true);
    assert.equal(cFallback.source, 'sqlite');
    assert.equal(cFallback.data.exactPromptTokens, 4000);

    // 4. Usage report writes SQLite cache ONLY in stateDir (never dataDir)
    const u1 = await collector.getUsageReport({ period: '7D' });
    assert.equal(u1.ok, true);
    assert.equal(u1.profile.planBadge, 'Ultra');
    assert.ok(fs.existsSync(path.join(stateDir, 'usage-cache-v1.db')));
    assert.equal(fs.existsSync(path.join(dataDir, 'usage-cache-v1.db')), false);
    assert.equal(fs.existsSync(path.join(dataDir, 'conversations-cache-v1.json')), false);

    // 5. Inline data-URL avatar is returned directly without remote fetch
    let avatarFetched = false;
    const inlineCollector = createCollector({
      dataDir,
      stateDir,
      pricingSyncEnabled: false,
      fetchUrlFn: async () => {
        avatarFetched = true;
        return { contentType: 'image/png', buffer: Buffer.from('x') };
      }
    });
    const inlineUrl = await inlineCollector.resolveAvatarDataUrl({
      profilePictureUrl: 'data:image/jpeg;base64,AAAA',
      email: 'pilot@example.com'
    });
    assert.equal(inlineUrl, 'data:image/jpeg;base64,AAAA');
    assert.equal(avatarFetched, false);

    // 6. Custom local avatar overrides cached remote avatar
    fs.writeFileSync(path.join(stateDir, 'avatar-custom.png'), Buffer.from('custompng'));
    const customUrl = await collector.resolveAvatarDataUrl({ email: 'pilot@example.com' });
    assert.equal(customUrl, `data:image/png;base64,${Buffer.from('custompng').toString('base64')}`);
  } finally {
    pricing.clearDynamicPricing();
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});

test('collector: daily official pricing sync caches to stateDir, applies dynamic rates, and survives fetch errors', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-psync-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });

  const gemMd = `
## Gemini 4 Neon  {% id="gemini-4-neon" %}
{% tabs %}
  {% tab title="Standard" %}
  {% table %}
  * Feature
  * Free Tier
  * Paid Tier, per 1M tokens in USD
  ---
  * Input price
  * Not available
  * $3.20
  ---
  * Output price (including thinking tokens)
  * Not available
  * $16.00
  ---
  * Context caching price
  * Not available
  * $0.16
  {% /table %}
  {% /tab %}
{% /tabs %}
`;
  const claudeMd = `
## Model pricing
| Model | Base input tokens | 5m cache writes | 1h cache writes | Cache hits and refreshes | Output tokens |
| :---- | :---- | :---- | :---- | :---- | :---- |
| Claude Fable 5.2 | $8 / MTok | $10 / MTok | $16 / MTok | $0.20 / MTok | $40 / MTok |
`;

  try {
    let nowMs = Date.parse('2026-11-24T10:00:00Z');
    let fetches = 0;
    let shouldFail = false;

    const c1 = createCollector({
      dataDir,
      stateDir,
      nowFn: () => nowMs,
      fetchTextFn: async (url) => {
        fetches++;
        if (shouldFail) throw new Error('offline');
        if (url.includes('ai.google.dev')) return gemMd;
        return claudeMd;
      }
    });

    const r1 = await c1.refreshPricing();
    assert.equal(r1.ok, true);
    assert.equal(r1.updated, true);
    assert.equal(r1.count, 2);
    assert.equal(fetches, 2);
    assert.ok(fs.existsSync(path.join(stateDir, 'pricing-cache-v1.json')));
    assert.equal(fs.existsSync(path.join(dataDir, 'pricing-cache-v1.json')), false);

    // Dynamic rate ($3.20/1M) overrides built-in ($3.00/1M) and adds Claude Fable 5.2
    const neonCost = pricing.calculateCallCost({ inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0 }, 'Gemini 4 Neon (High)');
    assert.ok(Math.abs(neonCost.costUsd - 3.2) < 1e-9);
    const fableCost = pricing.calculateCallCost({ inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0 }, 'Claude Fable 5.2');
    assert.equal(fableCost.priced, true);
    assert.ok(Math.abs(fableCost.costUsd - 8) < 1e-9);

    // Within 24h TTL -> cached, no refetch
    nowMs += 2 * 3600 * 1000;
    const r2 = await c1.refreshPricing();
    assert.equal(r2.ok, true);
    assert.equal(r2.updated, false);
    assert.equal(r2.cached, true);
    assert.equal(fetches, 2);

    // After 24h TTL, if fetch fails, cached dynamic rates stay intact
    pricing.clearDynamicPricing();
    nowMs += 25 * 3600 * 1000;
    shouldFail = true;
    const c2 = createCollector({
      dataDir,
      stateDir,
      nowFn: () => nowMs,
      fetchTextFn: async () => {
        fetches++;
        throw new Error('offline');
      }
    });
    // Loaded cache synchronously on construction
    const cachedNeon = pricing.calculateCallCost({ inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0 }, 'Gemini 4 Neon (High)');
    assert.ok(Math.abs(cachedNeon.costUsd - 3.2) < 1e-9);

    const r3 = await c2.refreshPricing({ force: true });
    assert.equal(r3.ok, false);
    assert.equal(r3.updated, false);
    const stillCached = pricing.calculateCallCost({ inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0 }, 'Gemini 4 Neon (High)');
    assert.ok(Math.abs(stillCached.costUsd - 3.2) < 1e-9);
  } finally {
    pricing.clearDynamicPricing();
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});


test('collector: split-slot LRU preserves SQLite fallback after RPC, caches done subagents and summaries, and deduplicates usage scans', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-col-cache-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  const convDir = path.join(dataDir, 'conversations');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });

  const sqliteReader = require('../src/main/sqlite-reader');
  const origReadConvDb = sqliteReader.readConversationDb;
  const origReadSummaries = sqliteReader.readConversationSummaries;
  const origScanAsync = sqliteReader.scanConversationsIncrementalAsync;

  try {
    const sumDb = new DatabaseSync(path.join(dataDir, 'conversation_summaries.db'));
    sumDb.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY, title TEXT DEFAULT '', preview TEXT DEFAULT '',
        step_count INTEGER DEFAULT 0, last_modified_time TEXT NOT NULL, status TEXT DEFAULT '',
        project_id TEXT DEFAULT '', agent_name TEXT DEFAULT '', parent_conversation_id TEXT DEFAULT '',
        nesting_depth INTEGER DEFAULT 0, killed INTEGER DEFAULT 0, last_user_input_time TEXT NOT NULL,
        raw_summary BLOB
      );
    `);
    const ins = sumDb.prepare('INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    ins.run('main-1', 'Main', 'Main', 2, '2026-11-24 08:00:00+00:00',
      'CASCADE_RUN_STATUS_IDLE', 'p1', '', '', 0, 0, '2026-11-24 08:00:00+00:00', fBytes(1, 'Main'));
    ins.run('sub-done', '', '', 2, '2026-11-24 08:01:00+00:00',
      'CASCADE_RUN_STATUS_IDLE', 'p1', 'self', 'main-1', 1, 0, '2026-11-24 08:01:00+00:00',
      fBytes(17, Buffer.concat([fBytes(5, 'main-1'), fBytes(6, 'main-1'), fBytes(8, Buffer.concat([fBytes(1, 'self'), fBytes(2, 'DoneWorker')]))])));
    sumDb.close();

    buildConversationDb(path.join(convDir, 'main-1.db'), { inputTokens: 1100 });
    buildConversationDb(path.join(convDir, 'sub-done.db'), { inputTokens: 2200 });

    let rpcDown = false;
    let convDbReads = [];
    let summaryReads = 0;
    let asyncScanCalls = 0;

    sqliteReader.readConversationDb = function (dbPath, opts = {}) {
      convDbReads.push({ base: path.basename(dbPath), includeCalls: opts.includeCalls !== false });
      return origReadConvDb.call(this, dbPath, opts);
    };
    sqliteReader.readConversationSummaries = function (dir) {
      summaryReads++;
      return origReadSummaries.call(this, dir);
    };
    sqliteReader.scanConversationsIncrementalAsync = async function (opts) {
      asyncScanCalls++;
      return origScanAsync.call(this, opts);
    };

    const col = createCollector({
      dataDir,
      stateDir,
      pricingSyncEnabled: false,
      createRpcClientFn: () => ({
        retrieveUserQuotaSummary: async () => ({ response: { groups: [] } }),
        getUserStatus: async () => ({ userStatus: {} }),
        getCascadeTrajectoryGeneratorMetadata: async () => {
          if (rpcDown) throw new Error('RPC unavailable');
          return {
            generatorMetadata: [
              {
                chatModel: {
                  modelDisplayName: 'Gemini 4 Hydrogen (High)',
                  usage: { inputTokens: 5000, outputTokens: 200, cacheReadTokens: 10000 }
                }
              }
            ]
          };
        }
      })
    });

    // 1. First poll: RPC succeeds -> main-1 uses lightweight includeCalls=false, sub-done uses full, summary read once
    const s1 = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45000', conversationId: 'main-1' });
    assert.equal(s1.source, 'rpc');
    assert.equal(summaryReads, 1);
    assert.deepEqual(convDbReads, [
      { base: 'main-1.db', includeCalls: false },
      { base: 'sub-done.db', includeCalls: true }
    ]);

    // 2. Second poll with unchanged files: 0 SQLite DB reads, 0 summary reads
    convDbReads = [];
    const s2 = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45000', conversationId: 'main-1' });
    assert.equal(s2.source, 'rpc');
    assert.equal(summaryReads, 1);
    assert.equal(convDbReads.length, 0);

    // 3. RPC fails while main-1.db fingerprint is unchanged -> MUST NOT return empty calls from stepsOnly slot!
    rpcDown = true;
    const sFallback = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45000', conversationId: 'main-1' });
    assert.equal(sFallback.source, 'sqlite');
    assert.equal(sFallback.data.main.inputTokens, 1100);
    assert.equal(sFallback.data.main.steps, 1);
    assert.deepEqual(convDbReads, [{ base: 'main-1.db', includeCalls: true }]);

    // 4. Subsequent poll with RPC still down hits the newly populated `full` slot
    convDbReads = [];
    const sFallbackCached = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45000', conversationId: 'main-1' });
    assert.equal(sFallbackCached.data.main.inputTokens, 1100);
    assert.equal(convDbReads.length, 0);

    // 5. Mutating sub-done.db invalidates its fingerprint and re-reads only sub-done.db
    const subMut = new DatabaseSync(path.join(convDir, 'sub-done.db'));
    subMut.exec('PRAGMA journal_mode=WAL;');
    subMut.prepare('UPDATE steps SET step_type = 14 WHERE idx = 1').run();
    subMut.close();
    const sAfterMut = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45000', conversationId: 'main-1' });
    assert.equal(sAfterMut.ok, true);
    assert.deepEqual(convDbReads, [{ base: 'sub-done.db', includeCalls: true }]);

    // 6. Concurrent usage scans share a single in-flight scan
    const [u1, u2] = await Promise.all([
      col.getUsageReport({ period: '7D', force: true }),
      col.getUsageReport({ period: '7D', force: true })
    ]);
    assert.equal(u1.ok, true);
    assert.equal(u2.ok, true);
    assert.equal(asyncScanCalls, 1);
  } finally {
    sqliteReader.readConversationDb = origReadConvDb;
    sqliteReader.readConversationSummaries = origReadSummaries;
    sqliteReader.scanConversationsIncrementalAsync = origScanAsync;
    pricing.clearDynamicPricing();
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});


test('collector: retries failed async usage cache persistence even when next scan hits memory cache', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-col-retry-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  const convDir = path.join(dataDir, 'conversations');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });

  const usageCache = require('../src/main/usage-cache');
  const origApplyDelta = usageCache.applyUsageCacheDelta;
  try {
    buildConversationDb(path.join(convDir, 'conv-1.db'), { inputTokens: 900 });

    let saveAttempts = 0;
    let shouldFailSave = true;
    usageCache.applyUsageCacheDelta = function (dbPath, cacheObj, opts) {
      saveAttempts++;
      if (shouldFailSave) throw new Error('disk busy');
      return origApplyDelta.call(this, dbPath, cacheObj, opts);
    };

    const col = createCollector({ dataDir, stateDir, pricingSyncEnabled: false });

    // First scan fails to persist cache, but still returns report
    const r1 = await col.getUsageReport({ period: '7D', force: true });
    assert.equal(r1.ok, true);
    assert.equal(r1.scanStats.scanned, 1);
    assert.equal(saveAttempts, 1);
    assert.equal(fs.existsSync(path.join(stateDir, 'usage-cache-v1.db')), false);

    // Second scan hits memory cache (scanned === 0) and retries persistence
    shouldFailSave = false;
    const r2 = await col.getUsageReport({ period: '7D', force: true });
    assert.equal(r2.ok, true);
    assert.equal(r2.scanStats.scanned, 0);
    assert.equal(saveAttempts, 2);
    assert.equal(fs.existsSync(path.join(stateDir, 'usage-cache-v1.db')), true);

    // Third scan sees pending deltas cleared and does not rewrite unchanged cache
    const r3 = await col.getUsageReport({ period: '7D', force: true });
    assert.equal(r3.ok, true);
    assert.equal(saveAttempts, 2);
  } finally {
    usageCache.applyUsageCacheDelta = origApplyDelta;
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});

test('collector: getSessionSnapshot and getContextBreakdown reject traversal conversationId', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-col-sec-'));
  try {
    let rpcCalls = 0;
    const col = createCollector({
      dataDir: rootTmp,
      stateDir: rootTmp,
      pricingSyncEnabled: false,
      createRpcClientFn: () => ({
        getCascadeTrajectoryGeneratorMetadata: async () => {
          rpcCalls++;
          return {};
        }
      })
    });

    const sessRes = await col.getSessionSnapshot({
      origin: 'https://127.0.0.1:45000',
      conversationId: '../conversation_summaries'
    });
    assert.equal(sessRes.ok, false);
    assert.match(sessRes.error, /Invalid conversationId/);

    const ctxRes = await col.getContextBreakdown({
      origin: 'https://127.0.0.1:45000',
      conversationId: '../conversation_summaries'
    });
    assert.equal(ctxRes.ok, false);
    assert.match(ctxRes.error, /Invalid conversationId/);
    assert.equal(rpcCalls, 0);
  } finally {
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});

test('collector: httpsGetLimited handles 302 redirects, https-only, image type, size limit, and timeout', async () => {
  function makeMockGet(handler) {
    return (parsed, opts, cb) => {
      const req = new EventEmitter();
      req.destroyed = false;
      req.destroy = (err) => {
        if (req.destroyed) return;
        req.destroyed = true;
        if (err) queueMicrotask(() => req.emit('error', err));
      };
      req.setTimeout = (_ms, onTimeout) => {
        req._onTimeout = onTimeout;
      };
      queueMicrotask(() => handler(parsed, opts, req, cb));
      return req;
    };
  }

  function makeRes(statusCode, headers, chunks = []) {
    const res = new EventEmitter();
    res.statusCode = statusCode;
    res.headers = headers;
    res.resume = () => {};
    queueMicrotask(() => {
      for (const ch of chunks) res.emit('data', ch);
      res.emit('end');
    });
    return res;
  }

  // 1. Image 302 redirect (relative Location) succeeds with User-Agent: agy-pitot
  const seenUrls = [];
  let seenUa = null;
  const imgRes = await httpsGetLimited('https://example.com/avatar', {
    requireImage: true,
    getFn: makeMockGet((parsed, opts, _req, cb) => {
      seenUrls.push(parsed.toString());
      seenUa = opts.headers['User-Agent'];
      if (parsed.pathname === '/avatar') {
        cb(makeRes(302, { location: '/cdn/pic.png' }));
      } else {
        cb(makeRes(200, { 'content-type': 'image/png; charset=utf-8' }, [Buffer.from('PNGDATA')]));
      }
    })
  });
  assert.deepEqual(seenUrls, ['https://example.com/avatar', 'https://example.com/cdn/pic.png']);
  assert.equal(seenUa, 'agy-pitot');
  assert.equal(imgRes.contentType, 'image/png');
  assert.equal(imgRes.buffer.toString('utf8'), 'PNGDATA');

  // 2. Redirect downgrading https -> http rejects
  await assert.rejects(
    httpsGetLimited('https://example.com/avatar', {
      requireImage: true,
      getFn: makeMockGet((_p, _o, _r, cb) => cb(makeRes(302, { location: 'http://insecure.example/a.png' })))
    }),
    /Only HTTPS URLs are permitted/
  );

  // 3. requireImage rejects non-image content-type
  await assert.rejects(
    httpsGetLimited('https://example.com/avatar', {
      requireImage: true,
      getFn: makeMockGet((_p, _o, _r, cb) => cb(makeRes(200, { 'content-type': 'text/html' }, [Buffer.from('<html/>')])))
    }),
    /Non-image content type/
  );

  // 4. Size limit destroys request and rejects
  await assert.rejects(
    httpsGetLimited('https://example.com/big', {
      maxBytes: 4,
      getFn: makeMockGet((_p, _o, _r, cb) => cb(makeRes(200, { 'content-type': 'text/plain' }, [Buffer.from('12345')])))
    }),
    /exceeds size limit/
  );

  // 5. Timeout triggers req.destroy and rejects
  await assert.rejects(
    httpsGetLimited('https://example.com/slow', {
      timeoutMs: 50,
      getFn: makeMockGet((_p, _o, req, _cb) => {
        req._onTimeout();
      })
    }),
    /Request timeout/
  );
});

test('collector: resolveAvatarDataUrl never falls back to Gravatar', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-avatar-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });

  try {
    const requestedUrls = [];
    const col = createCollector({
      dataDir,
      stateDir,
      pricingSyncEnabled: false,
      fetchUrlFn: async (url) => {
        requestedUrls.push(url);
        throw new Error('fetch failed');
      }
    });

    const noUrlRes = await col.resolveAvatarDataUrl({ email: 'pilot@example.com' });
    assert.equal(noUrlRes, null);
    assert.deepEqual(requestedUrls, []);

    const failedUrlRes = await col.resolveAvatarDataUrl({
      profilePictureUrl: 'https://example.com/missing.png',
      email: 'pilot@example.com'
    });
    assert.equal(failedUrlRes, null);
    assert.deepEqual(requestedUrls, ['https://example.com/missing.png']);
  } finally {
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});

test('collector: subagent snapshots omit subagents and /btw snapshots never inherit main conversation subagents', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sub-btw-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  const convDir = path.join(dataDir, 'conversations');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });

  try {
    const sumDb = new DatabaseSync(path.join(dataDir, 'conversation_summaries.db'));
    sumDb.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY, title TEXT DEFAULT '', preview TEXT DEFAULT '',
        step_count INTEGER DEFAULT 0, last_modified_time TEXT NOT NULL, status TEXT DEFAULT '',
        project_id TEXT DEFAULT '', agent_name TEXT DEFAULT '', parent_conversation_id TEXT DEFAULT '',
        nesting_depth INTEGER DEFAULT 0, killed INTEGER DEFAULT 0, last_user_input_time TEXT NOT NULL,
        raw_summary BLOB
      );
    `);
    const ins = sumDb.prepare('INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    ins.run('main-1', 'Main Chat', 'Main Chat', 2, '2026-11-24 08:00:00+00:00',
      'CASCADE_RUN_STATUS_IDLE', 'p1', '', '', 0, 0, '2026-11-24 08:00:00+00:00', fBytes(1, 'Main Chat'));
    ins.run('sub-1', '', '', 2, '2026-11-24 08:01:00+00:00',
      'CASCADE_RUN_STATUS_IDLE', 'p1', 'research', 'main-1', 1, 0, '2026-11-24 08:01:00+00:00',
      fBytes(17, Buffer.concat([fBytes(5, 'main-1'), fBytes(6, 'main-1'), fBytes(8, Buffer.concat([fBytes(1, 'research'), fBytes(2, 'Auditor')]))])));
    ins.run('btw-1', 'Side Question', 'Side Question', 2, '2026-11-24 08:02:00+00:00',
      'CASCADE_RUN_STATUS_IDLE', 'p1', '', 'main-1', 0, 0, '2026-11-24 08:02:00+00:00',
      fBytes(17, Buffer.concat([fBytes(5, 'main-1'), fBytes(6, 'main-1')])));
    sumDb.close();

    buildConversationDb(path.join(convDir, 'main-1.db'), { inputTokens: 1000 });
    buildConversationDb(path.join(convDir, 'sub-1.db'), { inputTokens: 2000 });
    buildConversationDb(path.join(convDir, 'btw-1.db'), { inputTokens: 1500 });

    const col = createCollector({ dataDir, stateDir, pricingSyncEnabled: false });

    const mainSnap = await col.getSessionSnapshot({ conversationId: 'main-1' });
    assert.equal(mainSnap.ok, true);
    assert.deepEqual(mainSnap.data.subagentSummary.items.map((i) => i.conversationId), ['sub-1']);

    const subSnap = await col.getSessionSnapshot({ conversationId: 'sub-1' });
    assert.equal(subSnap.ok, true);
    assert.equal(subSnap.data.subagentSummary.totalCount, 0);

    const btwSnap = await col.getSessionSnapshot({ conversationId: 'btw-1' });
    assert.equal(btwSnap.ok, true);
    assert.equal(btwSnap.data.subagentSummary.totalCount, 0);
  } finally {
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});

test('collector: getContextBreakdown enriches coarse RPC payload via StreamAgentStateUpdates and GetTokenBase', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-host-ctx-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  fs.mkdirSync(path.join(dataDir, 'conversations'), { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });

  try {
    let streamCalls = 0;
    let tokenBaseCalls = 0;
    const col = createCollector({
      dataDir,
      stateDir,
      pricingSyncEnabled: false,
      createRpcClientFn: () => ({
        getCascadeTrajectoryGeneratorMetadata: async () => ({
          generatorMetadata: [
            {
              chatModel: {
                modelDisplayName: 'Gemini 4 Neon (High)',
                usage: { inputTokens: 10000, cacheReadTokens: 90000 },
                chatStartMetadata: {
                  contextWindowMetadata: {
                    estimatedTokensUsed: 100000,
                    maxContextTokens: 512000,
                    tokenBreakdown: {
                      groups: [
                        { name: 'System Prompt', numTokens: 20000 },
                        { name: 'Tools', numTokens: 10000 },
                        { name: 'Chat Messages', numTokens: 70000 }
                      ]
                    }
                  }
                }
              }
            }
          ]
        }),
        streamContextWindowUsage: async () => {
          streamCalls++;
          return {
            estimatedTokensUsed: 100000,
            maxContextTokens: 512000,
            tokenGroups: [
              { name: 'System Prompt', type: 'TOKEN_TYPE_SYSTEM_PROMPT', numTokens: 5000 },
              { name: 'Mcp Tools', type: 'TOKEN_TYPE_MCP_TOOLS', numTokens: 1000 },
              { name: 'Subagents', type: 'TOKEN_TYPE_SUBAGENTS', numTokens: 2000 },
              { name: 'Skills', type: 'TOKEN_TYPE_SKILLS', numTokens: 5000 },
              { name: 'Plugins', type: 'TOKEN_TYPE_PLUGINS', numTokens: 2000 },
              { name: 'Rules', type: 'TOKEN_TYPE_RULES', numTokens: 5000 },
              { name: 'Tools', type: 'TOKEN_TYPE_TOOLS', numTokens: 10000 },
              { name: 'Chat Messages', type: 'TOKEN_TYPE_CHAT_MESSAGES', numTokens: 70000 }
            ]
          };
        },
        getTokenBase: async (opts) => {
          tokenBaseCalls++;
          assert.equal(opts === undefined || Array.isArray(opts.workspaceUris), true);
          return {
            customizationTokenBase: {
              totalTokens: 10000,
              groups: [
                {
                  name: 'Rules',
                  type: 'TOKEN_TYPE_RULES',
                  numTokens: 5000,
                  children: [{ name: '/home/moon/project/AGENTS.md', numTokens: 5000 }]
                }
              ]
            }
          };
        }
      })
    });

    const ctx1 = await col.getContextBreakdown({
      origin: 'https://127.0.0.1:45500',
      conversationId: 'conv-host-8cat'
    });
    assert.equal(ctx1.ok, true);
    assert.equal(ctx1.data.breakdownSource, 'host');
    assert.equal(ctx1.data.isEstimated, false);
    assert.equal(ctx1.data.categories.length, 8);
    assert.equal(ctx1.data.categories.find((c) => c.key === 'skills').tokens, 5000);
    assert.equal(ctx1.data.categories.find((c) => c.key === 'rules').tokens, 5000);
    assert.equal(ctx1.data.categories.find((c) => c.key === 'rules').children[0].label, 'AGENTS.md');
    assert.equal(ctx1.data.categories.find((c) => c.key === 'subagents').tokens, 2000);
    assert.equal(ctx1.data.categories.find((c) => c.key === 'plugins').tokens, 2000);
    assert.equal(streamCalls, 1);
    assert.equal(tokenBaseCalls, 1);

    // Second call within TTL hits caches for both streamContextWindowUsage and getTokenBase
    const ctx2 = await col.getContextBreakdown({
      origin: 'https://127.0.0.1:45500',
      conversationId: 'conv-host-8cat'
    });
    assert.equal(ctx2.ok, true);
    assert.equal(streamCalls, 1);
    assert.equal(tokenBaseCalls, 1);
  } finally {
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});

test('collector: getQuotaSnapshot attaches per-pool local cycleUsage since Last reset on fresh and cached reads', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-quota-cycle-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  const convDir = path.join(dataDir, 'conversations');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });

  try {
    const nowMs = Date.parse('2026-11-26T17:00:00Z');
    const lastResetMs = Date.parse('2026-11-26T16:00:00Z');
    const nextWeeklyResetIso = new Date(lastResetMs + 7 * 24 * 3600 * 1000).toISOString();
    const untouchedWeeklyResetIso = new Date(nowMs + 7 * 24 * 3600 * 1000).toISOString();

    buildConversationDb(path.join(convDir, 'cycle-gem.db'), {
      createdAtSec: Math.floor((lastResetMs + 15 * 60 * 1000) / 1000),
      inputTokens: 400_000,
      outputTokens: 40_000,
      cacheReadTokens: 100_000,
      modelDisplayName: 'Gemini 4 Neon (High)'
    });
    buildConversationDb(path.join(convDir, 'before-reset.db'), {
      createdAtSec: Math.floor((lastResetMs - 30 * 60 * 1000) / 1000),
      inputTokens: 900_000,
      outputTokens: 50_000,
      cacheReadTokens: 0,
      modelDisplayName: 'Gemini 4 Neon (High)'
    });

    const col = createCollector({
      dataDir,
      stateDir,
      pricingSyncEnabled: false,
      nowFn: () => nowMs,
      createRpcClientFn: () => ({
        getUserStatus: async () => ({
          userStatus: { name: 'Pilot', email: 'pilot@example.com', userTier: { id: 'g1-ultra-tier' } }
        }),
        retrieveUserQuotaSummary: async () => ({
          response: {
            groups: [
              {
                groupId: 'gemini',
                displayName: 'Gemini',
                buckets: [
                  { bucketId: 'g-5h', window: '5h', remainingFraction: 0.99, resetTime: new Date(nowMs + 4 * 3600 * 1000).toISOString() },
                  { bucketId: 'g-7d', window: 'weekly', remainingFraction: 0.99, resetTime: nextWeeklyResetIso }
                ]
              },
              {
                groupId: '3p',
                displayName: 'Claude',
                buckets: [
                  { bucketId: 'c-5h', window: '5h', remainingFraction: 1, resetTime: new Date(nowMs + 5 * 3600 * 1000).toISOString() },
                  { bucketId: 'c-7d', window: 'weekly', remainingFraction: 1, resetTime: untouchedWeeklyResetIso }
                ]
              }
            ]
          }
        })
      })
    });

    const q1 = await col.getQuotaSnapshot({ origin: 'https://127.0.0.1:45600' });
    assert.equal(q1.ok, true);
    assert.equal(q1.cached, false);
    const gemPool1 = q1.data.pools.find((p) => p.poolKey === 'gemini_main');
    const claudePool1 = q1.data.pools.find((p) => p.poolKey === 'claude_3p');
    assert.equal(gemPool1.cycleUsage.totalTokens, 540_000);
    assert.equal(gemPool1.cycleUsage.isPriced, true);
    assert.ok(gemPool1.cycleUsage.costUsd > 0);
    assert.equal(claudePool1.cycleUsage.totalTokens, 0);

    // Cached quota read also includes cycleUsage
    const q2 = await col.getQuotaSnapshot({ origin: 'https://127.0.0.1:45600' });
    assert.equal(q2.ok, true);
    assert.equal(q2.cached, true);
    assert.equal(q2.data.pools.find((p) => p.poolKey === 'gemini_main').cycleUsage.totalTokens, 540_000);
  } finally {
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});

test('collector: debounces active-session SQLite WAL delta flushes and flushes pending deltas on dispose', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-col-debounce-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  const convDir = path.join(dataDir, 'conversations');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });

  const usageCache = require('../src/main/usage-cache');
  const origApplyDelta = usageCache.applyUsageCacheDelta;
  const deltaCalls = [];
  usageCache.applyUsageCacheDelta = function (dbPath, cacheObj, opts) {
    deltaCalls.push({
      upserts: [...(opts?.upserts || [])],
      deletes: [...(opts?.deletes || [])]
    });
    return origApplyDelta.call(this, dbPath, cacheObj, opts);
  };

  try {
    const conv1Path = path.join(convDir, 'conv-1.db');
    const conv2Path = path.join(convDir, 'conv-2.db');
    buildConversationDb(conv1Path, { inputTokens: 1000 });
    buildConversationDb(conv2Path, { inputTokens: 2000 });

    const col = createCollector({
      dataDir,
      stateDir,
      pricingSyncEnabled: false,
      usagePersistDebounceMs: 80
    });

    try {
      // Cold build flushes immediately to initialize usage-cache-v1.db
      const r1 = await col.getUsageReport({ period: '7D', force: true });
      assert.equal(r1.ok, true);
      assert.equal(deltaCalls.length, 1);
      assert.deepEqual(deltaCalls[0].upserts.sort(), ['conv-1', 'conv-2']);
      assert.deepEqual(deltaCalls[0].deletes, []);
      assert.equal(fs.existsSync(path.join(stateDir, 'usage-cache-v1.db')), true);

      // Mutate conv-1 twice within debounce window -> coalesced, zero immediate disk writes
      const m1 = new DatabaseSync(conv1Path);
      m1.prepare('UPDATE steps SET step_type = 14 WHERE idx = 1').run();
      m1.close();
      await col.getUsageReport({ period: '7D', force: true });
      assert.equal(deltaCalls.length, 1);

      const m2 = new DatabaseSync(conv1Path);
      m2.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(10, 14, 3, null, null);
      m2.close();
      await col.getUsageReport({ period: '7D', force: true });
      assert.equal(deltaCalls.length, 1);

      // After debounce interval -> single delta write touching ONLY conv-1
      await new Promise((r) => setTimeout(r, 120));
      assert.equal(deltaCalls.length, 2);
      assert.deepEqual(deltaCalls[1].upserts, ['conv-1']);
      assert.deepEqual(deltaCalls[1].deletes, []);

      // Delete conv-2 then call dispose() (quit flush) -> flushes immediately without waiting for timer
      fs.unlinkSync(conv2Path);
      await col.getUsageReport({ period: '7D', force: true });
      assert.equal(deltaCalls.length, 2);

      col.dispose();
      assert.equal(deltaCalls.length, 3);
      assert.deepEqual(deltaCalls[2].upserts, []);
      assert.deepEqual(deltaCalls[2].deletes, ['conv-2']);

      // Fresh reload from SQLite reflects both latest conv-1 and deleted conv-2
      const reloaded = usageCache.loadUsageCacheDb(path.join(stateDir, 'usage-cache-v1.db'));
      assert.deepEqual(Object.keys(reloaded.entries), ['conv-1']);
      assert.equal(reloaded.entries['conv-1'].data.turns, 3);
    } finally {
      col.dispose();
    }
  } finally {
    usageCache.applyUsageCacheDelta = origApplyDelta;
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});

test('collector: compacted conversation never falsely triggers postCompact across repeated getContextBreakdown clicks and matches getSessionSnapshot', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-ctx-stable-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  const convDir = path.join(dataDir, 'conversations');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });

  try {
    // Build a realistic compacted conversation DB: checkpoint at step 315 (tokens ~6893),
    // followed by a completed LLM call covering step 414 with 113,756 prompt tokens.
    const dbPath = path.join(convDir, 'conv-compacted.db');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, error_details BLOB, step_payload BLOB);
      CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER DEFAULT 0);
      CREATE TABLE executor_metadata (data BLOB);
    `);
    const cpPayload = fBytes(30, fBytes(5, 'S'.repeat(27572))); // ~6893 tokens
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?, ?)').run(0, 14, 3, null, null, null);
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?, ?)').run(315, 23, 3, null, null, cpPayload);
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?, ?)').run(414, 15, 3, null, null, null);
    db.prepare('INSERT INTO executor_metadata VALUES (?)').run(fBytes(10, fBytes(2, fVarint(5, 512000))));

    const gmCm = Buffer.concat([
      fVarint(3, 1533),
      fBytes(4, Buffer.concat([fVarint(2, 2609), fVarint(3, 702), fVarint(5, 111147)])),
      fBytes(9, Buffer.concat([fVarint(1, 315), fBytes(10, fVarint(4, 512000))])),
      fBytes(21, 'Gemini 4 Neon (High)')
    ]);
    db.prepare('INSERT INTO gen_metadata VALUES (?, ?, ?)').run(
      0,
      Buffer.concat([fBytes(1, gmCm), fBytes(2, encodeVarint(414))]),
      0
    );
    db.close();

    // Also build a conversation with a trailing 0-token aborted call holding the only context payload
    const zeroTailPath = path.join(convDir, 'conv-zero-tail.db');
    const zdb = new DatabaseSync(zeroTailPath);
    zdb.exec(`
      CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, error_details BLOB);
      CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER DEFAULT 0);
      CREATE TABLE executor_metadata (data BLOB);
    `);
    zdb.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(0, 14, 3, null, null);
    zdb.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(62, 15, 3, null, null);
    zdb.prepare('INSERT INTO executor_metadata VALUES (?)').run(fBytes(10, fBytes(2, fVarint(5, 256000))));
    const validCmBuf = Buffer.concat([
      fVarint(3, 1533),
      fBytes(4, Buffer.concat([fVarint(2, 2552), fVarint(3, 312), fVarint(5, 229606)])),
      fBytes(21, 'Gemini 4 Neon (High)')
    ]);
    const zeroTailCmBuf = Buffer.concat([
      fVarint(3, 1533),
      fBytes(4, Buffer.concat([fVarint(2, 0), fVarint(3, 0), fVarint(5, 0)])),
      fBytes(21, 'Gemini 4 Neon (High)'),
      fBytes(16, Buffer.concat([fBytes(1, 'identity'), fBytes(2, 'X'.repeat(4000)), fVarint(6, 1)])),
      fBytes(2, Buffer.concat([fVarint(2, 1), fVarint(4, 260000)]))
    ]);
    zdb.prepare('INSERT INTO gen_metadata VALUES (?, ?, ?)').run(
      0,
      Buffer.concat([fBytes(1, validCmBuf), fBytes(2, encodeVarint(62))]),
      0
    );
    zdb.prepare('INSERT INTO gen_metadata VALUES (?, ?, ?)').run(1, fBytes(1, zeroTailCmBuf), 0);
    zdb.close();

    const makeRpcClient = () => ({
      getUserStatus: async () => ({
        userStatus: {
          cascadeModelConfigData: {
            clientModelConfigs: [{ label: 'Gemini 4 Neon (High)', maxContextTokens: 1000000 }]
          }
        }
      }),
      retrieveUserQuotaSummary: async () => ({ response: { groups: [] } }),
      getCascadeTrajectoryGeneratorMetadata: async (convId) => {
        if (convId === 'conv-zero-tail') {
          return {
            generatorMetadata: [
              {
                stepIndices: ['62'],
                chatModel: {
                  modelDisplayName: 'Gemini 4 Neon (High)',
                  usage: { inputTokens: '2552', outputTokens: '312', cacheReadTokens: '229606' }
                }
              },
              {
                stepIndices: [],
                chatModel: {
                  modelDisplayName: 'Gemini 4 Neon (High)',
                  usage: { inputTokens: '0', outputTokens: '0', cacheReadTokens: '0' },
                  chatStartMetadata: {
                    contextWindowMetadata: {
                      estimatedTokensUsed: 263203,
                      tokenBreakdown: {
                        groups: [
                          { name: 'System Prompt', type: 'TOKEN_TYPE_SYSTEM_PROMPT', numTokens: 10000 },
                          { name: 'Tools', type: 'TOKEN_TYPE_TOOLS', numTokens: 10000 },
                          { name: 'Skills', type: 'TOKEN_TYPE_SKILLS', numTokens: 5000 },
                          { name: 'Chat Messages', type: 'TOKEN_TYPE_CHAT_MESSAGES', numTokens: 238203 }
                        ]
                      }
                    }
                  }
                }
              }
            ]
          };
        }
        return {
          generatorMetadata: [
            {
              stepIndices: ['414'],
              chatModel: {
                modelDisplayName: 'Gemini 4 Neon (High)',
                usage: { inputTokens: '2609', outputTokens: '702', cacheReadTokens: '111147' },
                chatStartMetadata: {
                  startStepIndex: '315',
                  contextWindowMetadata: {
                    estimatedTokensUsed: 125359,
                    tokenBreakdown: {
                      groups: [
                        { name: 'System Prompt', type: 'TOKEN_TYPE_SYSTEM_PROMPT', numTokens: 5115 },
                        { name: 'Mcp Tools', type: 'TOKEN_TYPE_MCP_TOOLS', numTokens: 220 },
                        { name: 'Subagents', type: 'TOKEN_TYPE_SUBAGENTS', numTokens: 2885 },
                        { name: 'Skills', type: 'TOKEN_TYPE_SKILLS', numTokens: 3628 },
                        { name: 'Plugins', type: 'TOKEN_TYPE_PLUGINS', numTokens: 1631 },
                        { name: 'Tools', type: 'TOKEN_TYPE_TOOLS', numTokens: 9524 },
                        { name: 'Chat Messages', type: 'TOKEN_TYPE_CHAT_MESSAGES', numTokens: 102356 }
                      ]
                    }
                  }
                }
              }
            }
          ]
        };
      }
    });

    // Test BOTH session-first (hits lastRpcContextCallByConv + stepsOnly cache) and context-first orders
    for (const order of ['session-first', 'context-first']) {
      const col = createCollector({
        dataDir,
        stateDir,
        pricingSyncEnabled: false,
        createRpcClientFn: makeRpcClient
      });
      await col.getQuotaSnapshot({ origin: 'https://127.0.0.1:45700' });

      let s1, c1, s2, c2, c3;
      if (order === 'session-first') {
        s1 = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-compacted' });
        c1 = await col.getContextBreakdown({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-compacted' });
        s2 = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-compacted' });
        c2 = await col.getContextBreakdown({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-compacted' });
        c3 = await col.getContextBreakdown({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-compacted' });
      } else {
        c1 = await col.getContextBreakdown({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-compacted' });
        s1 = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-compacted' });
        c2 = await col.getContextBreakdown({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-compacted' });
        s2 = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-compacted' });
        c3 = await col.getContextBreakdown({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-compacted' });
      }

      assert.equal(s1.data.main.currentContextTokens, 113756, `${order}: session exact prompt tokens`);
      assert.equal(s1.data.main.waterline.isEstimated, false, `${order}: session not falsely post-compact`);
      assert.equal(c1.data.exactPromptTokens, 113756, `${order}: c1 must not falsely drop to ~5.7%`);
      assert.equal(c1.data.waterline.isEstimated, false);
      assert.equal(c1.data.remainingTokens, 512000 - 113756);
      assert.equal(c1.data.modelMaxLimit, 1000000);
      assert.deepEqual(c1.data.waterline, s1.data.main.waterline);
      assert.deepEqual(c2.data.waterline, s2.data.main.waterline);
      assert.deepEqual(c3.data.waterline, c1.data.waterline);
      assert.deepEqual(c2.data.categories, c1.data.categories);
      assert.deepEqual(c3.data.categories, c1.data.categories);

      // Trailing 0-token call must stay anchored to last valid call's 232,158 exact prompt tokens
      const zs = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-zero-tail' });
      const zc1 = await col.getContextBreakdown({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-zero-tail' });
      const zc2 = await col.getContextBreakdown({ origin: 'https://127.0.0.1:45700', conversationId: 'conv-zero-tail' });
      assert.equal(zs.data.main.currentContextTokens, 232158);
      assert.equal(zc1.data.exactPromptTokens, 232158);
      assert.deepEqual(zc1.data.waterline, zs.data.main.waterline);
      assert.deepEqual(zc2.data.waterline, zc1.data.waterline);
      assert.equal(zc1.data.remainingTokens, 256000 - 232158);

      // SQLite-only fallback also preserves exact 232,158 prompt tokens
      const sqliteCtx = await col.getContextBreakdown({ conversationId: 'conv-zero-tail' });
      assert.equal(sqliteCtx.ok, true);
      assert.equal(sqliteCtx.source, 'sqlite');
      assert.equal(sqliteCtx.data.exactPromptTokens, 232158);
      assert.equal(sqliteCtx.data.waterline.contextLimit, 256000);
      assert.equal(sqliteCtx.data.remainingTokens, 256000 - 232158);
    }
  } finally {
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});

test('collector: detects isRunning for /btw side-question conversations absent from conversation_summaries.db', async () => {
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-btw-run-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  const convDir = path.join(dataDir, 'conversations');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });

  try {
    const nowMs = 1795508730 * 1000;
    const btwSqlId = 'btw-sqlite-running';
    const db = new DatabaseSync(path.join(convDir, `${btwSqlId}.db`));
    db.exec(`
      CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, error_details BLOB);
      CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER DEFAULT 0);
    `);
    const tsBuf = Buffer.concat([fVarint(1, 1795508725), fVarint(2, 0)]);
    const stepMeta = fBytes(1, tsBuf);
    // Step 0 DONE (3), Step 1 GENERATING (8) — not in conversation_summaries.db
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(0, 14, 3, stepMeta, null);
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(1, 15, 8, stepMeta, null);
    db.close();

    const col = createCollector({
      dataDir,
      stateDir,
      pricingSyncEnabled: false,
      nowFn: () => nowMs,
      createRpcClientFn: () => ({
        getCascadeTrajectoryGeneratorMetadata: async () => ({ generatorMetadata: [] }),
        getCascadeTrajectory: async (cid) =>
          cid === 'btw-rpc-only'
            ? {
                status: 'CASCADE_RUN_STATUS_RUNNING',
                trajectory: { steps: [{ type: 'CORTEX_STEP_TYPE_USER_INPUT', status: 'CORTEX_STEP_STATUS_RUNNING' }] }
              }
            : { trajectory: { steps: [] } }
      })
    });

    const snapSql = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45800', conversationId: btwSqlId });
    assert.equal(snapSql.ok, true);
    assert.equal(snapSql.data.main.isRunning, true);

    const snapRpc = await col.getSessionSnapshot({ origin: 'https://127.0.0.1:45800', conversationId: 'btw-rpc-only' });
    assert.equal(snapRpc.ok, true);
    assert.equal(snapRpc.data.main.isRunning, true);
  } finally {
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});

test('security & hardening: outbound SSRF/DNS-rebinding/redirect guards, quota force cooldown, 0o600 cache permissions, and symlink rejection', async () => {
  const { httpsGetLimited } = require('../src/main/remote-sync');
  const sqliteReader = require('../src/main/sqlite-reader');
  const usageCache = require('../src/main/usage-cache');

  // 1. Outbound SSRF guards reject loopback, RFC1918, link-local metadata, IPv6 loopback/mapped, credentials, non-443 ports, allowlist mismatches, and DNS rebinding
  const disallowedUrls = [
    'http://ai.google.dev/pricing',
    'https://127.0.0.1/secret',
    'https://localhost/secret',
    'https://sub.localhost/secret',
    'https://10.0.0.1/secret',
    'https://172.16.5.4/secret',
    'https://192.168.1.1/secret',
    'https://169.254.169.254/latest/meta-data/',
    'https://100.64.0.1/cgnat',
    'https://[::1]/secret',
    'https://[::ffff:127.0.0.1]/secret',
    'https://metadata.google.internal/computeMetadata/v1/',
    'https://user:pass@ai.google.dev/pricing',
    'https://ai.google.dev:8443/pricing'
  ];
  for (const badUrl of disallowedUrls) {
    await assert.rejects(() => httpsGetLimited(badUrl, { getFn: () => assert.fail('must not connect') }));
  }

  // Allowlist enforcement + DNS rebinding check
  await assert.rejects(
    () =>
      httpsGetLimited('https://evil.example.com/pricing', {
        allowedHosts: new Set(['ai.google.dev']),
        dnsLookupFn: async () => [{ address: '93.184.216.34' }],
        getFn: () => assert.fail('must not connect')
      }),
    /allowlist/
  );
  await assert.rejects(
    () =>
      httpsGetLimited('https://ai.google.dev/pricing', {
        allowedHosts: new Set(['ai.google.dev']),
        dnsLookupFn: async () => [{ address: '127.0.0.1' }],
        getFn: () => assert.fail('must not connect on DNS rebinding to loopback')
      }),
    /disallowed private or loopback IP/
  );

  // Redirect hop to internal IP is blocked before following
  await assert.rejects(
    () =>
      httpsGetLimited('https://lh3.googleusercontent.com/a/avatar', {
        dnsLookupFn: async () => [{ address: '142.250.190.78' }],
        getFn: (_parsed, _opts, cb) => {
          queueMicrotask(() =>
            cb({
              statusCode: 302,
              headers: { location: 'https://169.254.169.254/latest/meta-data/' },
              resume() {}
            })
          );
          return { setTimeout() {}, on() {}, destroy() {} };
        }
      }),
    /Disallowed private, loopback, or reserved outbound host/
  );

  // 2. Cache file 0o600 permissions + symlink rejection + quota force cooldown
  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sec-'));
  const dataDir = path.join(rootTmp, 'data');
  const stateDir = path.join(rootTmp, 'state');
  fs.mkdirSync(path.join(dataDir, 'conversations'), { recursive: true });

  try {
    const jsonCachePath = path.join(stateDir, 'test-cache.json');
    sqliteReader.saveCacheAtomic(jsonCachePath, { version: 1, entries: {} });
    if (process.platform !== 'win32') {
      assert.equal(fs.statSync(stateDir).mode & 0o777, 0o700);
      assert.equal(fs.statSync(jsonCachePath).mode & 0o777, 0o600);
    }

    const dbCachePath = path.join(stateDir, 'usage-cache-v1.db');
    usageCache.applyUsageCacheDelta(dbCachePath, { version: 1, entries: {} }, { upserts: [], deletes: [], nowMs: 1000 });
    if (process.platform !== 'win32') {
      assert.equal(fs.statSync(dbCachePath).mode & 0o777, 0o600);
    }

    // Symlink target rejection
    const outsideFile = path.join(rootTmp, 'outside.json');
    fs.writeFileSync(outsideFile, '{}');
    const symlinkCache = path.join(stateDir, 'symlink-cache.json');
    fs.symlinkSync(outsideFile, symlinkCache);
    assert.throws(() => sqliteReader.saveCacheAtomic(symlinkCache, { version: 1 }), /symbolic link|symlink/i);

    const symlinkDb = path.join(stateDir, 'symlink.db');
    fs.symlinkSync(outsideFile, symlinkDb);
    assert.throws(
      () => usageCache.applyUsageCacheDelta(symlinkDb, { version: 1, entries: {} }, { upserts: [], deletes: [] }),
      /symbolic link|symlink/i
    );

    // Quota force refresh backend cooldown (30s)
    let nowMs = 1_000_000;
    let rpcCalls = 0;
    const col = createCollector({
      dataDir,
      stateDir,
      pricingSyncEnabled: false,
      quotaForceCooldownMs: 30_000,
      nowFn: () => nowMs,
      createRpcClientFn: () => ({
        getUserStatus: async () => ({ userStatus: { name: 'Pilot' } }),
        retrieveUserQuotaSummary: async () => {
          rpcCalls++;
          return { response: { groups: [] } };
        }
      })
    });

    const r1 = await col.getQuotaSnapshot({ origin: 'https://127.0.0.1:45900', force: true });
    assert.equal(r1.ok, true);
    assert.equal(r1.cached, false);
    assert.equal(rpcCalls, 1);

    // Rapid force=true within 30s reuses cached snapshot with throttled=true
    nowMs += 5_000;
    const r2 = await col.getQuotaSnapshot({ origin: 'https://127.0.0.1:45900', force: true });
    assert.equal(r2.ok, true);
    assert.equal(r2.cached, true);
    assert.equal(r2.throttled, true);
    assert.equal(rpcCalls, 1);

    // After 30s cooldown expires, force=true hits RPC again
    nowMs += 26_000;
    const r3 = await col.getQuotaSnapshot({ origin: 'https://127.0.0.1:45900', force: true });
    assert.equal(r3.ok, true);
    assert.equal(r3.cached, false);
    assert.equal(rpcCalls, 2);

    // Runtime Google One subscription change refreshes via GetLoadCodeAssist(forceRefresh=true),
    // survives background force cooldown when manual=true, and updates getUsageReport().profile
    let activeG1Tier = { id: 'free-tier', name: 'Free' };
    let cachedLsUserTier = { id: 'free-tier', name: 'Free' };
    let quotaForceCount = 0;
    let lcaForceCount = 0;
    const g1Col = createCollector({
      dataDir,
      stateDir,
      pricingSyncEnabled: false,
      quotaForceCooldownMs: 30_000,
      nowFn: () => nowMs,
      createRpcClientFn: () => ({
        getLoadCodeAssist: async ({ forceRefresh = false } = {}) => {
          if (forceRefresh) {
            lcaForceCount++;
            cachedLsUserTier = { ...activeG1Tier };
          }
          return { response: { currentTier: { ...cachedLsUserTier }, paidTier: cachedLsUserTier.id !== 'free-tier' ? { ...cachedLsUserTier } : null } };
        },
        getUserStatus: async () => ({
          userStatus: { name: 'Pilot', email: 'pilot@example.com', userTier: { ...cachedLsUserTier } }
        }),
        retrieveUserQuotaSummary: async ({ forceRefresh = false } = {}) => {
          if (forceRefresh) quotaForceCount++;
          return { response: { groups: [] } };
        }
      })
    });

    const g1Init = await g1Col.getQuotaSnapshot({ origin: 'https://127.0.0.1:45901', force: true });
    assert.equal(g1Init.data.profile.planBadge, 'Free');
    assert.equal(quotaForceCount, 1);
    assert.equal(lcaForceCount, 1);

    // User upgrades Google One to Pro while Antigravity is running, and clicks manual Refresh within 30s of background poll
    activeG1Tier = { id: 'g1-pro-tier', name: 'Google AI Pro' };
    nowMs += 6_000;
    const g1Manual = await g1Col.getQuotaSnapshot({ origin: 'https://127.0.0.1:45901', force: true, manual: true });
    assert.equal(g1Manual.ok, true);
    assert.equal(g1Manual.throttled, true); // RetrieveUserQuotaSummary stayed protected by 30s cooldown
    assert.equal(quotaForceCount, 1);
    assert.equal(lcaForceCount, 2); // GetLoadCodeAssist(forceRefresh=true) refreshed Google One subscription!
    assert.equal(g1Manual.data.profile.planBadge, 'Pro');
    assert.equal(g1Manual.data.profile.planFullName, 'Google AI Pro');

    // Usage report also receives the updated Google One profile
    const usageAfterUpgrade = await g1Col.getUsageReport({ origin: 'https://127.0.0.1:45901', period: '7D' });
    assert.equal(usageAfterUpgrade.profile.planBadge, 'Pro');
  } finally {
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});
