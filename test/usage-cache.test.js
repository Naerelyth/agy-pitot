'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const usageCache = require('../src/main/usage-cache');
const usage = require('../src/core/usage');

test('usage-cache: slims heavy non-usage fields, rejects legacy non-tuple payloads, and roundtrips losslessly', () => {
  const bloated = {
    turns: 7,
    checkpointCount: 2,
    errorStepCount: 1,
    lastStepHasError: true,
    toolIntervals: [[1000, 2000], [3000, 5000]],
    latestCheckpoint: { idx: 10, tokens: 12000 },
    executorMaxContextTokens: 512000,
    contextChatModel: { huge: 'x'.repeat(2000) },
    calls: [
      {
        idx: 0,
        stepIndices: [1, 2, 3, 4],
        timestampMs: Date.parse('2026-11-26T10:00:00Z'),
        dateKey: '2026-11-26',
        modelNum: 1525,
        modelEnum: 'MODEL_GEMINI_4_HYDROGEN',
        responseModel: 'gemini-4-hydrogen',
        modelDisplayName: 'Gemini 4 Hydrogen (High)',
        inputTokens: 150000,
        outputTokens: 3200,
        cacheReadTokens: 80000,
        cacheWriteTokens: 500,
        thinkingOutputTokens: 2100,
        responseOutputTokens: 1100,
        ttftMs: 1200,
        streamingMs: 3400,
        maxContextTokens: 1000000,
        startStepIndex: 2,
        checkpointIndex: 1,
        truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT',
        executionModelEnum: 1600,
        role: 'planner',
        contextBreakdown: {
          totalTokens: 230000,
          items: [
            { label: 'System Prompt', tokens: 20000, children: [{ label: 'identity', tokens: 20000 }] },
            { label: 'Messages', tokens: 210000, children: Array.from({ length: 20 }, (_, i) => ({ label: `msg-${i}`, tokens: 10500 })) }
          ]
        }
      },
      {
        idx: 1,
        stepIndices: [5, 6],
        timestampMs: Date.parse('2026-11-26T10:05:00Z'),
        dateKey: '2026-11-26',
        modelNum: 1525,
        modelEnum: 'MODEL_GEMINI_4_HYDROGEN',
        responseModel: 'gemini-4-hydrogen',
        modelDisplayName: 'Gemini 4 Hydrogen (High)',
        inputTokens: 4000,
        outputTokens: 600,
        cacheReadTokens: 90000,
        cacheWriteTokens: 0,
        ttftMs: 800,
        streamingMs: 1500,
        contextBreakdown: { totalTokens: 94000, items: [{ label: 'Messages', tokens: 94000, children: [] }] }
      }
    ]
  };

  const rawJsonLen = JSON.stringify(bloated).length;
  const encoded = usageCache.encodeUsagePayload(bloated);
  assert.ok(encoded.length < rawJsonLen * 0.25, `expected >75% shrink, got ${encoded.length} vs ${rawJsonLen}`);

  const decoded = usageCache.decodeUsagePayload(encoded);
  assert.equal(decoded.turns, 7);
  assert.equal(decoded.errorStepCount, 1);
  assert.equal(decoded.lastStepHasError, true);
  assert.equal('toolIntervals' in decoded, false);
  assert.equal('latestCheckpoint' in decoded, false);
  assert.equal('executorMaxContextTokens' in decoded, false);
  assert.equal('contextChatModel' in decoded, false);
  assert.equal(decoded.calls.length, 2);
  assert.equal('contextBreakdown' in decoded.calls[0], false);
  assert.equal('stepIndices' in decoded.calls[0], false);
  assert.equal('startStepIndex' in decoded.calls[0], false);
  assert.equal(decoded.calls[0].inputTokens, 150000);
  assert.equal(decoded.calls[0].cacheReadTokens, 80000);
  assert.equal(decoded.calls[0].cacheWriteTokens, 500);
  assert.equal(decoded.calls[0].ttftMs, 1200);
  assert.equal(decoded.calls[0].streamingMs, 3400);
  assert.equal(decoded.calls[1].modelDisplayName, 'Gemini 4 Hydrogen (High)');

  // Legacy unversioned object payload is rejected cleanly
  assert.equal(usageCache.decodeUsagePayload(JSON.stringify({ turns: 1, calls: [] })), null);

  // Exact Usage report parity (including >200K prompt-tier pricing!)
  const nowMs = Date.parse('2026-11-26T12:00:00Z');
  const fullReport = usage.computeUsageReport([{ conversationId: 'c1', calls: bloated.calls }], { period: '7D', nowMs });
  const slimReport = usage.computeUsageReport([{ conversationId: 'c1', calls: decoded.calls }], { period: '7D', nowMs });
  assert.equal(slimReport.summary.tokens, fullReport.summary.tokens);
  assert.equal(slimReport.summary.estUsd, fullReport.summary.estUsd);
  assert.equal(slimReport.summary.dailyTimeMs, fullReport.summary.dailyTimeMs);
});

test('usage-cache: SQLite WAL delta upserts/deletes, user_version reset, and corruption self-healing', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-ucache-'));
  try {
    const dbPath = path.join(tmpDir, usageCache.USAGE_CACHE_FILENAME);

    // 1. Missing DB returns empty cache cleanly
    const initial = usageCache.loadUsageCacheDb(dbPath);
    assert.equal(initial.existsOnDisk, false);
    assert.deepEqual(initial.entries, {});

    // 2. Write conv-1 then delta upsert conv-2 and delete conv-1
    const cacheObj = {
      version: 1,
      entries: {
        'conv-1': {
          fingerprint: 'fp-1',
          data: {
            turns: 2,
            errorStepCount: 0,
            lastStepHasError: false,
            calls: [
              {
                timestampMs: Date.parse('2026-11-25T10:00:00Z'),
                dateKey: '2026-11-25',
                modelDisplayName: 'Gemini 4 Neon (High)',
                inputTokens: 1000,
                outputTokens: 200,
                cacheReadTokens: 3000,
                cacheWriteTokens: 0,
                ttftMs: 500,
                streamingMs: 900
              }
            ]
          }
        }
      }
    };
    const w1 = usageCache.applyUsageCacheDelta(dbPath, cacheObj, {
      upserts: ['conv-1'],
      nowMs: 1000
    });
    assert.deepEqual(w1, { written: 1, deleted: 0 });
    assert.equal(fs.existsSync(dbPath), true);

    cacheObj.entries['conv-2'] = {
      fingerprint: 'fp-2',
      data: {
        turns: 1,
        errorStepCount: 0,
        lastStepHasError: false,
        calls: [
          {
            timestampMs: Date.parse('2026-11-26T10:00:00Z'),
            dateKey: '2026-11-26',
            modelDisplayName: 'Gemini 4 Carbon',
            inputTokens: 500,
            outputTokens: 100,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            ttftMs: 400,
            streamingMs: 600
          }
        ]
      }
    };
    delete cacheObj.entries['conv-1'];
    const w2 = usageCache.applyUsageCacheDelta(dbPath, cacheObj, {
      upserts: ['conv-2'],
      deletes: ['conv-1'],
      nowMs: 2000
    });
    assert.deepEqual(w2, { written: 1, deleted: 1 });

    // Reload from disk -> only conv-2 remains with exact values
    const reloaded = usageCache.loadUsageCacheDb(dbPath);
    assert.equal(reloaded.existsOnDisk, true);
    assert.deepEqual(Object.keys(reloaded.entries), ['conv-2']);
    assert.equal(reloaded.entries['conv-2'].fingerprint, 'fp-2');
    assert.equal(reloaded.entries['conv-2'].data.calls[0].inputTokens, 500);

    // 3. PRAGMA user_version mismatch clears stale rows automatically
    const bumpDb = new DatabaseSync(dbPath);
    bumpDb.exec('PRAGMA user_version = 99');
    bumpDb.close();
    const afterVerMismatch = usageCache.loadUsageCacheDb(dbPath);
    assert.equal(afterVerMismatch.existsOnDisk, true);
    assert.deepEqual(afterVerMismatch.entries, {});

    // 4. Corrupted DB self-heals on write (recreating DB from current cacheObj) and on load
    fs.writeFileSync(dbPath, 'NOT A VALID SQLITE DATABASE FILE!!!');
    const healed = usageCache.applyUsageCacheDelta(dbPath, cacheObj, { upserts: ['conv-2'], nowMs: 3000 });
    assert.equal(healed.written, 1);
    const afterHeal = usageCache.loadUsageCacheDb(dbPath);
    assert.equal(afterHeal.existsOnDisk, true);
    assert.equal(afterHeal.entries['conv-2'].data.calls[0].inputTokens, 500);

    // Verify DB uses WITHOUT ROWID table cleanly
    const inspectDb = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const schemaRow = inspectDb
        .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'conversation_cache'")
        .get();
      assert.match(schemaRow.sql, /WITHOUT ROWID/i);
    } finally {
      inspectDb.close();
    }

    fs.writeFileSync(dbPath, 'CORRUPTED AGAIN');
    const resetLoad = usageCache.loadUsageCacheDb(dbPath);
    assert.equal(resetLoad.existsOnDisk, false);
    assert.deepEqual(resetLoad.entries, {});
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
