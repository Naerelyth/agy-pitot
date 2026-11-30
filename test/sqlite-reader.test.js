'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const reader = require('../src/main/sqlite-reader');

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

function buildRawSummary({ title = '', parent = '', root = '', role = '', agent = '' } = {}) {
  const inner = [];
  if (parent) inner.push(fBytes(5, parent));
  if (root) inner.push(fBytes(6, root));
  if (role || agent) {
    inner.push(fBytes(8, Buffer.concat([fBytes(1, agent), fBytes(2, role), fVarint(7, 1525)])));
  }
  const parts = [];
  if (title) parts.push(fBytes(1, title));
  if (inner.length) parts.push(fBytes(17, Buffer.concat(inner)));
  return Buffer.concat(parts);
}

function buildConversationFixture(dbPath, { wal = false, inputTokens = 1000 } = {}) {
  const db = new DatabaseSync(dbPath);
  if (wal) db.exec('PRAGMA journal_mode=WAL;');
  db.exec(`
    CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, error_details BLOB);
    CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER DEFAULT 0);
  `);

  const tsBuf = Buffer.concat([fVarint(1, 1795508720), fVarint(2, 0)]);
  const stepMeta = fBytes(1, tsBuf);
  db.prepare('INSERT INTO steps (idx, step_type, status, metadata, error_details) VALUES (?, ?, ?, ?, ?)').run(
    0, 14, 3, stepMeta, null
  );
  db.prepare('INSERT INTO steps (idx, step_type, status, metadata, error_details) VALUES (?, ?, ?, ?, ?)').run(
    1, 15, 3, stepMeta, null
  );
  db.prepare('INSERT INTO steps (idx, step_type, status, metadata, error_details) VALUES (?, ?, ?, ?, ?)').run(
    2, 23, 3, stepMeta, null
  );

  const csmBuf = Buffer.concat([
    fVarint(1, 2),
    fVarint(2, 0),
    fBytes(10, Buffer.concat([fVarint(1, 5000), fVarint(2, 2), fVarint(4, 512000)]))
  ]);
  const cmBuf = Buffer.concat([
    fVarint(3, 1525),
    fBytes(4, Buffer.concat([fVarint(2, inputTokens), fVarint(3, 250), fVarint(5, 4000)])),
    fBytes(9, csmBuf),
    fBytes(11, Buffer.concat([fVarint(1, 1), fVarint(2, 500000000)])),
    fBytes(12, Buffer.concat([fVarint(1, 2), fVarint(2, 0)])),
    fBytes(19, 'gemini-4-hydrogen'),
    fBytes(21, 'Gemini 4 Hydrogen (High)'),
    fBytes(16, Buffer.concat([fBytes(1, 'identity'), fBytes(2, 'hello world'), fVarint(6, 1)])),
    fBytes(2, Buffer.concat([fVarint(2, 1), fVarint(4, 1000)]))
  ]);
  const gmBuf = Buffer.concat([fBytes(1, cmBuf), fBytes(2, encodeVarint(1))]);
  db.prepare('INSERT INTO gen_metadata (idx, data, size) VALUES (?, ?, ?)').run(0, gmBuf, 0);
  db.close();
}

test('sqlite-reader: WAL-safe read-only summaries, incremental cache, and context breakdown', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-test-'));
  try {
    const convDir = path.join(tmpDir, 'conversations');
    fs.mkdirSync(convDir, { recursive: true });

    // Create conversation_summaries.db with 1 main, 1 subagent, 1 workflow child
    const sumDb = new DatabaseSync(path.join(tmpDir, 'conversation_summaries.db'));
    sumDb.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY, title TEXT DEFAULT '', preview TEXT DEFAULT '',
        step_count INTEGER DEFAULT 0, last_modified_time TEXT NOT NULL, status TEXT DEFAULT '',
        project_id TEXT DEFAULT '', agent_name TEXT DEFAULT '', parent_conversation_id TEXT DEFAULT '',
        nesting_depth INTEGER DEFAULT 0, killed INTEGER DEFAULT 0, last_user_input_time TEXT NOT NULL,
        raw_summary BLOB
      );
    `);
    const ins = sumDb.prepare(`
      INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    ins.run('main-1', 'Main Conversation', 'Main Conversation', 2, '2026-11-24 08:00:00+00:00',
      'CASCADE_RUN_STATUS_IDLE', 'proj-1', '', '', 0, 0, '2026-11-24 08:00:00+00:00',
      buildRawSummary({ title: 'Main Conversation', root: 'main-1' }));
    ins.run('sub-1', '', '', 2, '2026-11-24 08:01:00+00:00',
      'CASCADE_RUN_STATUS_RUNNING', 'proj-1', 'self', 'main-1', 1, 0, '2026-11-24 08:01:00+00:00',
      buildRawSummary({ parent: 'main-1', root: 'main-1', role: 'Code Verifier', agent: 'self' }));
    ins.run('wf-1', '', 'Analyze batch 1\nDetails', 2, '2026-11-24 08:02:00+00:00',
      'CASCADE_RUN_STATUS_IDLE', 'proj-1', 'research', '', 0, 0, '2026-11-24 08:02:00+00:00',
      buildRawSummary({ title: 'Analyze batch 1', root: 'main-1' }));
    sumDb.close();

    buildConversationFixture(path.join(convDir, 'main-1.db'), { wal: false, inputTokens: 1000 });
    buildConversationFixture(path.join(convDir, 'sub-1.db'), { wal: true, inputTokens: 2000 });
    buildConversationFixture(path.join(convDir, 'wf-1.db'), { wal: false, inputTokens: 3000 });

    const cachePath = path.join(tmpDir, 'cache.db');

    // First scan: 3 scanned, 0 cache hits
    const first = reader.scanConversationsIncremental({ dataDir: tmpDir, cachePath });
    assert.equal(first.stats.totalDbs, 3);
    assert.equal(first.stats.scanned, 3);
    assert.equal(first.stats.cacheHits, 0);
    assert.equal(first.stats.errors.length, 0);
    assert.equal(first.summaries.childrenByRoot.get('main-1').length, 2);
    assert.equal(first.summaries.byId.get('sub-1').title, 'Code Verifier');
    assert.equal(first.summaries.byId.get('sub-1').normalizedStatus, 'Running');
    assert.equal(first.summaries.byId.get('wf-1').kind, 'workflow');
    assert.equal(first.summaries.byId.get('wf-1').rootConversationId, 'main-1');

    // Second scan: 3 cache hits, 0 scanned
    const second = reader.scanConversationsIncremental({ dataDir: tmpDir, cachePath });
    assert.equal(second.stats.cacheHits, 3);
    assert.equal(second.stats.scanned, 0);

    // Mutate sub-1.db in WAL mode without checkpointing -> cache invalidates via WAL fingerprint
    const subDbMut = new DatabaseSync(path.join(convDir, 'sub-1.db'));
    subDbMut.prepare('UPDATE steps SET step_type = 14 WHERE idx = 1').run();
    subDbMut.close();

    const third = reader.scanConversationsIncremental({ dataDir: tmpDir, cachePath });
    assert.equal(third.stats.scanned, 1);
    assert.equal(third.stats.cacheHits, 2);

    // On-demand context breakdown
    const ctx = reader.readConversationContext(tmpDir, 'main-1', { contextLimit: 1000000 });
    assert.equal(ctx.breakdownAvailable, true);
    assert.equal(ctx.exactPromptTokens, 5000);
    assert.equal(ctx.categories.reduce((s, c) => s + c.tokens, 0), 5000);

    // Direct DB read exposes checkpointCount and chatStartMetadata compaction fields
    const mainDetail = reader.readConversationDb(path.join(convDir, 'main-1.db'), { includeContext: false });
    assert.equal(mainDetail.checkpointCount, 1);
    assert.equal(mainDetail.calls[0].startStepIndex, 2);
    assert.equal(mainDetail.calls[0].checkpointIndex, 0);
    assert.equal(mainDetail.calls[0].truncationReason, 'TRUNCATION_REASON_MAX_TOKEN_LIMIT');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sqlite-reader: includeCalls=false lightweight mode, empty steps, getDbFingerprintInfo, and async incremental scan', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sq-opt-'));
  try {
    const convDir = path.join(tmpDir, 'conversations');
    fs.mkdirSync(convDir, { recursive: true });

    const db1 = path.join(convDir, 'conv-1.db');
    buildConversationFixture(db1, { wal: false, inputTokens: 1200 });
    const db1Write = new DatabaseSync(db1);
    const toolMeta = Buffer.concat([
      fBytes(1, Buffer.concat([fVarint(1, 1795508721), fVarint(2, 0)])),
      fBytes(7, Buffer.concat([fVarint(1, 1795508725), fVarint(2, 500000000)]))
    ]);
    db1Write.prepare('INSERT INTO steps (idx, step_type, status, metadata, error_details) VALUES (?, ?, ?, ?, ?)').run(
      3, 5, 3, toolMeta, null
    );
    db1Write.close();

    const fpInfo = reader.getDbFingerprintInfo(db1);
    assert.equal(fpInfo.fingerprint, reader.getDbFingerprint(db1));
    assert.ok(fpInfo.mtimeMs > 0);
    assert.ok(fpInfo.size > 0);

    const light = reader.readConversationDb(db1, { includeCalls: false, includeContext: false });
    assert.equal(light.turns, 1);
    assert.equal(light.checkpointCount, 1);
    assert.equal(light.errorStepCount, 0);
    assert.equal(light.lastStepHasError, false);
    assert.equal(light.lastStepCreatedAtMs, 1795508721000);
    assert.deepEqual(light.toolIntervals, [[1795508721000, 1795508725500]]);
    assert.deepEqual(light.calls, []);
    assert.equal(light.contextChatModel, null);

    // Empty steps table returns zeroed counts cleanly
    const emptyDbPath = path.join(convDir, 'conv-empty.db');
    const emptyDb = new DatabaseSync(emptyDbPath);
    emptyDb.exec(`
      CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, error_details BLOB);
      CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER DEFAULT 0);
    `);
    emptyDb.close();
    const emptyLight = reader.readConversationDb(emptyDbPath, { includeCalls: false });
    assert.equal(emptyLight.turns, 0);
    assert.equal(emptyLight.checkpointCount, 0);
    assert.equal(emptyLight.errorStepCount, 0);
    assert.equal(emptyLight.lastStepHasError, false);

    // Async incremental scan with timeSliceMs=0 yields and persists atomically
    const cachePath = path.join(tmpDir, 'async-cache.db');
    const asyncRes1 = await reader.scanConversationsIncrementalAsync({
      dataDir: tmpDir,
      cachePath,
      timeSliceMs: 0
    });
    assert.equal(asyncRes1.stats.totalDbs, 2);
    assert.equal(asyncRes1.stats.scanned, 2);
    assert.equal(asyncRes1.cacheDirty, true);
    assert.ok(fs.existsSync(cachePath));

    const asyncRes2 = await reader.scanConversationsIncrementalAsync({
      dataDir: tmpDir,
      cachePath,
      timeSliceMs: 0
    });
    assert.equal(asyncRes2.stats.cacheHits, 2);
    assert.equal(asyncRes2.stats.scanned, 0);
    assert.equal(asyncRes2.cacheDirty, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sqlite-reader: resolveConversationDbPath rejects traversal and readConversationContext returns null', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sq-sec-'));
  try {
    assert.equal(
      reader.resolveConversationDbPath(tmpDir, '11111111-1111-1111-1111-111111111111'),
      path.join(tmpDir, 'conversations', '11111111-1111-1111-1111-111111111111.db')
    );
    assert.equal(reader.resolveConversationDbPath(tmpDir, 'main-1'), path.join(tmpDir, 'conversations', 'main-1.db'));

    for (const bad of ['../x', 'a/b', 'a\\b', '.', '..', '', null, undefined, 123, 'a'.repeat(129)]) {
      assert.equal(reader.resolveConversationDbPath(tmpDir, bad), null);
      assert.equal(reader.readConversationContext(tmpDir, bad), null);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sqlite-reader: sync and async incremental scans prune deleted conversation entries from cache', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sq-prune-'));
  try {
    const convDir = path.join(tmpDir, 'conversations');
    fs.mkdirSync(convDir, { recursive: true });
    buildConversationFixture(path.join(convDir, 'keep-1.db'), { inputTokens: 500 });
    buildConversationFixture(path.join(convDir, 'drop-1.db'), { inputTokens: 600 });

    const syncCachePath = path.join(tmpDir, 'sync-cache.db');
    const asyncCachePath = path.join(tmpDir, 'async-cache.db');

    reader.scanConversationsIncremental({ dataDir: tmpDir, cachePath: syncCachePath });
    await reader.scanConversationsIncrementalAsync({ dataDir: tmpDir, cachePath: asyncCachePath, timeSliceMs: 0 });
    assert.ok(reader.loadCache(syncCachePath).entries['drop-1']);
    assert.ok(reader.loadCache(asyncCachePath).entries['drop-1']);

    fs.unlinkSync(path.join(convDir, 'drop-1.db'));

    const syncAfter = reader.scanConversationsIncremental({ dataDir: tmpDir, cachePath: syncCachePath });
    assert.equal(syncAfter.cacheDirty, true);
    assert.equal(syncAfter.sessions.length, 1);
    assert.equal('drop-1' in reader.loadCache(syncCachePath).entries, false);
    assert.ok(reader.loadCache(syncCachePath).entries['keep-1']);

    const asyncAfter = await reader.scanConversationsIncrementalAsync({
      dataDir: tmpDir,
      cachePath: asyncCachePath,
      timeSliceMs: 0
    });
    assert.equal(asyncAfter.cacheDirty, true);
    assert.equal(asyncAfter.sessions.length, 1);
    assert.equal('drop-1' in reader.loadCache(asyncCachePath).entries, false);
    assert.ok(reader.loadCache(asyncCachePath).entries['keep-1']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sqlite-reader: reads latestCheckpoint tokens when step_payload column exists and returns null when absent', () => {
  const { DatabaseSync } = require('node:sqlite');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sq-cp-'));
  try {
    const noPayloadPath = path.join(tmpDir, 'no-payload.db');
    buildConversationFixture(noPayloadPath, { inputTokens: 500, outputTokens: 100 });
    assert.equal(reader.readConversationDb(noPayloadPath, { includeCalls: false }).latestCheckpoint, null);

    const cpDbPath = path.join(tmpDir, 'with-payload.db');
    const db = new DatabaseSync(cpDbPath);
    db.exec(`
      CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, error_details BLOB, step_payload BLOB);
      CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);
    `);
    const gm = Buffer.concat([
      fBytes(1, Buffer.concat([fVarint(3, 1525), fBytes(4, fVarint(1, 500))])),
      fVarint(2, 1),
      fBytes(3, fBytes(60, fVarint(1, 1600)))
    ]);
    const cpPayload = fBytes(30, fBytes(5, 'X'.repeat(2400)));
    db.prepare('INSERT INTO steps (idx, step_type, status, metadata, error_details, step_payload) VALUES (?, ?, ?, ?, ?, ?)').run(
      1, 14, 3, null, null, null
    );
    db.prepare('INSERT INTO steps (idx, step_type, status, metadata, error_details, step_payload) VALUES (?, ?, ?, ?, ?, ?)').run(
      5, 23, 3, null, null, cpPayload
    );
    db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(1, gm);
    db.close();

    const fast = reader.readConversationDb(cpDbPath, { includeCalls: false });
    assert.equal(fast.checkpointCount, 1);
    assert.equal(fast.latestCheckpoint.idx, 5);
    assert.equal(fast.latestCheckpoint.tokens, 600);

    const full = reader.readConversationDb(cpDbPath, { includeCalls: true });
    assert.equal(full.latestCheckpoint.tokens, 600);
    assert.deepEqual(full.calls[0].stepIndices, [1]);
    assert.equal(full.calls[0].executionModelEnum, 1600);
    assert.equal(full.calls[0].role, 'planner');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sqlite-reader: reads executorMaxContextTokens, toolIntervals, and readSwarmMembers safely', () => {
  const { DatabaseSync } = require('node:sqlite');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sq-swarm-'));
  try {
    const convDir = path.join(tmpDir, 'conversations');
    const brainSwarmDir = path.join(tmpDir, 'brain', 'conv-swarm-1', '.system_generated', 'swarm');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(brainSwarmDir, { recursive: true });

    const dbPath = path.join(convDir, 'conv-swarm-1.db');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, error_details BLOB);
      CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);
      CREATE TABLE executor_metadata (data BLOB);
    `);
    const ts1 = Buffer.concat([fVarint(1, 1795508720), fVarint(2, 0)]);
    const ts2 = Buffer.concat([fVarint(1, 1795508723), fVarint(2, 0)]);
    const toolMeta = Buffer.concat([fBytes(1, ts1), fBytes(7, ts2)]);
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(0, 14, 3, fBytes(1, ts1), null);
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(1, 7, 3, toolMeta, null);
    db.prepare('INSERT INTO executor_metadata VALUES (?)').run(fBytes(10, fBytes(2, fVarint(5, 256000))));
    db.close();

    const detail = reader.readConversationDb(dbPath, { includeCalls: true });
    assert.equal(detail.executorMaxContextTokens, 256000);
    assert.deepEqual(detail.toolIntervals, [[1795508720000, 1795508723000]]);

    const light = reader.readConversationDb(dbPath, { includeCalls: false });
    assert.equal(light.executorMaxContextTokens, 256000);

    fs.writeFileSync(
      path.join(brainSwarmDir, 'members.json'),
      JSON.stringify({
        members: [
          { conversationId: 'sub-worker-1', name: 'researcher', role: 'Worker', status: 'working' },
          { conversationId: '../bad-id', role: 'Evil' }
        ]
      })
    );
    const members = reader.readSwarmMembers(tmpDir, 'conv-swarm-1');
    assert.equal(members.size, 1);
    assert.equal(members.get('sub-worker-1').role, 'Worker');
    assert.equal(reader.readSwarmMembers(tmpDir, '../escape').size, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sqlite-reader: /btw side-question chats stay independent from main subagent lineage and own their own subagents', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sq-btw-'));
  try {
    const sumDb = new DatabaseSync(path.join(tmpDir, 'conversation_summaries.db'));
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
    // Main conversation + its subagent
    ins.run('main-1', 'Main Chat', 'Main Chat', 4, '2026-11-24 08:00:00+00:00',
      'CASCADE_RUN_STATUS_IDLE', 'proj-1', '', '', 0, 0, '2026-11-24 08:00:00+00:00',
      buildRawSummary({ title: 'Main Chat', root: 'main-1' }));
    ins.run('main-sub-1', '', '', 2, '2026-11-24 08:01:00+00:00',
      'CASCADE_RUN_STATUS_IDLE', 'proj-1', 'research', 'main-1', 1, 0, '2026-11-24 08:01:00+00:00',
      buildRawSummary({ parent: 'main-1', root: 'main-1', role: 'Main Researcher', agent: 'research' }));
    // Independent /btw side-question chat (nesting_depth=0, no agent_name, no subagentSpec — even if parent/root points to main-1)
    ins.run('btw-1', 'Side Question', 'Quick question', 2, '2026-11-24 08:02:00+00:00',
      'CASCADE_RUN_STATUS_IDLE', 'proj-1', '', 'main-1', 0, 0, '2026-11-24 08:02:00+00:00',
      buildRawSummary({ title: 'Side Question', parent: 'main-1', root: 'main-1' }));
    // Subagent spawned INSIDE /btw chat (even if raw_summary root still mentions main-1)
    ins.run('btw-sub-1', '', '', 2, '2026-11-24 08:03:00+00:00',
      'CASCADE_RUN_STATUS_RUNNING', 'proj-1', 'research', 'btw-1', 1, 0, '2026-11-24 08:03:00+00:00',
      buildRawSummary({ parent: 'btw-1', root: 'main-1', role: 'Btw Helper', agent: 'research' }));
    sumDb.close();

    const summaries = reader.readConversationSummaries(tmpDir);
    assert.equal(summaries.byId.get('btw-1').kind, 'main');
    assert.equal(summaries.byId.get('btw-1').isChild, false);
    assert.deepEqual(
      (summaries.childrenByRoot.get('main-1') || []).map((c) => c.conversationId),
      ['main-sub-1']
    );
    assert.deepEqual(
      (summaries.childrenByRoot.get('btw-1') || []).map((c) => c.conversationId),
      ['btw-sub-1']
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sqlite-reader: usageOnly fast path, delta tracking, and .db SQLite WAL incremental cache', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sq-walcache-'));
  try {
    const convDir = path.join(tmpDir, 'conversations');
    fs.mkdirSync(convDir, { recursive: true });
    buildConversationFixture(path.join(convDir, 'conv-a.db'), { inputTokens: 1000 });
    buildConversationFixture(path.join(convDir, 'conv-b.db'), { inputTokens: 2000 });

    // usageOnly skips heavy non-usage fields while keeping exact token/timing/model fields
    const usageDetail = reader.readConversationDb(path.join(convDir, 'conv-a.db'), { usageOnly: true });
    assert.equal(usageDetail.turns, 1);
    assert.equal(usageDetail.calls.length, 1);
    assert.equal(usageDetail.calls[0].inputTokens, 1000);
    assert.equal(usageDetail.calls[0].cacheReadTokens, 4000);
    assert.equal('toolIntervals' in usageDetail, false);
    assert.equal('latestCheckpoint' in usageDetail, false);
    assert.equal('executorMaxContextTokens' in usageDetail, false);
    assert.equal('contextBreakdown' in usageDetail.calls[0], false);
    assert.equal('stepIndices' in usageDetail.calls[0], false);

    // .db cachePath persists via SQLite WAL deltas and reports exact dirtyUpserts / dirtyDeletes
    const dbCachePath = path.join(tmpDir, 'usage-cache-v1.db');
    const first = await reader.scanConversationsIncrementalAsync({
      dataDir: tmpDir,
      cachePath: dbCachePath,
      timeSliceMs: 0
    });
    assert.equal(first.stats.scanned, 2);
    assert.deepEqual(first.dirtyUpserts.sort(), ['conv-a', 'conv-b']);
    assert.deepEqual(first.dirtyDeletes, []);
    assert.equal(fs.existsSync(dbCachePath), true);

    // Reload from .db hits cache with zero dirty deltas
    const second = await reader.scanConversationsIncrementalAsync({
      dataDir: tmpDir,
      cachePath: dbCachePath,
      timeSliceMs: 0
    });
    assert.equal(second.stats.cacheHits, 2);
    assert.equal(second.stats.scanned, 0);
    assert.equal(second.cacheDirty, false);
    assert.deepEqual(second.dirtyUpserts, []);
    assert.deepEqual(second.dirtyDeletes, []);

    // Delete conv-b and mutate conv-a -> exact delta persisted to .db
    fs.unlinkSync(path.join(convDir, 'conv-b.db'));
    const mutDb = new DatabaseSync(path.join(convDir, 'conv-a.db'));
    mutDb.prepare('UPDATE steps SET step_type = 14 WHERE idx = 1').run();
    mutDb.close();

    const third = reader.scanConversationsIncremental({ dataDir: tmpDir, cachePath: dbCachePath });
    assert.deepEqual(third.dirtyUpserts, ['conv-a']);
    assert.deepEqual(third.dirtyDeletes, ['conv-b']);
    const loaded = reader.loadCache(dbCachePath);
    assert.deepEqual(Object.keys(loaded.entries), ['conv-a']);
    assert.equal(loaded.entries['conv-a'].data.turns, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sqlite-reader: includeContext anchors trailing 0-token payload row to last valid call usage', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sq-zerotail-'));
  try {
    const dbPath = path.join(tmpDir, 'zero-tail.db');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, error_details BLOB);
      CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB, size INTEGER DEFAULT 0);
    `);
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(0, 14, 3, null, null);
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?)').run(1, 15, 3, null, null);

    // Row 0: completed valid call whose prompt payload was stripped
    const validCm = Buffer.concat([
      fVarint(3, 1525),
      fBytes(4, Buffer.concat([fVarint(2, 2500), fVarint(3, 300), fVarint(5, 97500)])),
      fBytes(21, 'Gemini 4 Hydrogen (High)')
    ]);
    // Row 1: aborted 0-token tail call holding the only context payload
    const abortedCm = Buffer.concat([
      fVarint(3, 1525),
      fBytes(4, Buffer.concat([fVarint(2, 0), fVarint(3, 0), fVarint(5, 0)])),
      fBytes(16, Buffer.concat([fBytes(1, 'identity'), fBytes(2, 'system text'), fVarint(6, 1)])),
      fBytes(2, Buffer.concat([fVarint(2, 1), fVarint(4, 150000)]))
    ]);
    db.prepare('INSERT INTO gen_metadata VALUES (?, ?, ?)').run(0, Buffer.concat([fBytes(1, validCm), fBytes(2, encodeVarint(1))]), 0);
    db.prepare('INSERT INTO gen_metadata VALUES (?, ?, ?)').run(1, fBytes(1, abortedCm), 0);
    db.close();

    const detail = reader.readConversationDb(dbPath, { includeCalls: true, includeContext: true });
    assert.ok(detail.contextChatModel);
    assert.equal(detail.contextChatModel.usage.inputTokens, 2500);
    assert.equal(detail.contextChatModel.usage.cacheReadTokens, 97500);
    assert.equal(detail.contextChatModel.promptSections.length, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sqlite-reader: filters pending, errored, intentOnly, and failed checkpoints from checkpointCount and latestCheckpoint', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sq-cpfilter-'));
  try {
    const dbPath = path.join(tmpDir, 'cp-filter.db');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, error_details BLOB, step_payload BLOB);
      CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);
    `);
    const validCp = fBytes(30, fBytes(5, 'V'.repeat(3200))); // 800 tokens
    const intentOnlyCp = fBytes(30, Buffer.concat([fBytes(5, 'I'.repeat(8000)), fVarint(9, 1)]));
    const failedCp = fBytes(30, Buffer.concat([fBytes(5, 'F'.repeat(8000)), fVarint(16, 1)]));
    const pendingCp = fBytes(30, fBytes(5, 'P'.repeat(8000)));

    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?, ?)').run(1, 14, 3, null, null, null);
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?, ?)').run(10, 23, 3, null, null, validCp); // DONE valid
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?, ?)').run(15, 23, 3, null, null, intentOnlyCp); // DONE intent_only -> ignore
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?, ?)').run(20, 23, 3, null, null, failedCp); // DONE failed no fallback -> ignore
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?, ?)').run(25, 23, 1, null, null, pendingCp); // PENDING -> ignore
    db.prepare('INSERT INTO steps VALUES (?, ?, ?, ?, ?, ?)').run(30, 23, 4, null, null, pendingCp); // ERROR -> ignore
    db.close();

    for (const includeCalls of [false, true]) {
      const res = reader.readConversationDb(dbPath, { includeCalls });
      assert.equal(res.checkpointCount, 1, `includeCalls=${includeCalls}: counts only valid DONE compaction`);
      assert.equal(res.latestCheckpoint?.idx, 10);
      assert.equal(res.latestCheckpoint?.tokens, 800);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sqlite-reader: extracts workspace_uris JSON column when present in conversation_summaries', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-sq-ws-'));
  try {
    const sumDb = new DatabaseSync(path.join(tmpDir, 'conversation_summaries.db'));
    sumDb.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY, title TEXT DEFAULT '', preview TEXT DEFAULT '',
        step_count INTEGER DEFAULT 0, last_modified_time TEXT NOT NULL, status TEXT DEFAULT '',
        project_id TEXT DEFAULT '', agent_name TEXT DEFAULT '', parent_conversation_id TEXT DEFAULT '',
        nesting_depth INTEGER DEFAULT 0, killed INTEGER DEFAULT 0, last_user_input_time TEXT NOT NULL,
        workspace_uris TEXT NOT NULL DEFAULT '', raw_summary BLOB
      );
    `);
    sumDb
      .prepare('INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(
        'ws-conv-1',
        'Workspace Test',
        '',
        2,
        '2026-11-30 00:00:00',
        'CASCADE_RUN_STATUS_IDLE',
        '',
        '',
        '',
        0,
        0,
        '2026-11-30 00:00:00',
        '["file:///home/moon/project-a"]',
        null
      );
    sumDb.close();

    const summaries = reader.readConversationSummaries(tmpDir);
    const entry = summaries.byId.get('ws-conv-1');
    assert.ok(entry);
    assert.equal(entry.workspaceUri, 'file:///home/moon/project-a');
    assert.deepEqual(entry.workspaceUris, ['file:///home/moon/project-a']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
