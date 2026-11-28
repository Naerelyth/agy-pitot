'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { toNonNegInt, toOptFiniteNum } = require('../core/primitives');

const USAGE_CACHE_VERSION = 1;
const USAGE_CACHE_FILENAME = 'usage-cache-v1.db';

function slimUsageCall(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const timestampMs = toOptFiniteNum(raw.timestampMs);
  const dateKey = typeof raw.dateKey === 'string' && raw.dateKey.length > 0 ? raw.dateKey : null;
  const modelNum = toOptFiniteNum(raw.modelNum);
  const modelEnum = typeof raw.modelEnum === 'string' ? raw.modelEnum : '';
  const responseModel = typeof raw.responseModel === 'string' ? raw.responseModel : '';
  const modelDisplayName = typeof raw.modelDisplayName === 'string' ? raw.modelDisplayName : '';

  return {
    timestampMs,
    dateKey,
    modelNum,
    modelEnum,
    responseModel,
    modelDisplayName,
    inputTokens: toNonNegInt(raw.inputTokens),
    outputTokens: toNonNegInt(raw.outputTokens),
    cacheReadTokens: toNonNegInt(raw.cacheReadTokens),
    cacheWriteTokens: toNonNegInt(raw.cacheWriteTokens),
    ttftMs: toOptFiniteNum(raw.ttftMs),
    streamingMs: toOptFiniteNum(raw.streamingMs)
  };
}

/**
 * Strip conversation scan data down to only the fields required by
 * Usage reports and Quota cycle-usage attribution.
 */
function slimUsageConversationData(dbData) {
  const rawCalls = Array.isArray(dbData?.calls) ? dbData.calls : [];
  const calls = [];
  for (let i = 0; i < rawCalls.length; i++) {
    const slim = slimUsageCall(rawCalls[i]);
    if (slim) calls.push(slim);
  }
  return {
    turns: toNonNegInt(dbData?.turns),
    errorStepCount: toNonNegInt(dbData?.errorStepCount),
    lastStepHasError: Boolean(dbData?.lastStepHasError),
    calls
  };
}

/**
 * Encode slim conversation usage data into compact JSON with per-conversation
 * deduplicated model tuples and positional call tuples.
 */
function encodeUsagePayload(dbData) {
  const slim = slimUsageConversationData(dbData);
  const models = [];
  const modelIdxByKey = new Map();
  const tuples = new Array(slim.calls.length);

  for (let i = 0; i < slim.calls.length; i++) {
    const c = slim.calls[i];
    const mKey = `${c.modelNum ?? ''}\0${c.modelEnum}\0${c.responseModel}\0${c.modelDisplayName}`;
    let mIdx = modelIdxByKey.get(mKey);
    if (mIdx === undefined) {
      mIdx = models.length;
      modelIdxByKey.set(mKey, mIdx);
      models.push([c.modelNum, c.modelEnum, c.responseModel, c.modelDisplayName]);
    }
    tuples[i] = [
      c.timestampMs,
      c.dateKey,
      mIdx,
      c.inputTokens,
      c.outputTokens,
      c.cacheReadTokens,
      c.cacheWriteTokens,
      c.ttftMs,
      c.streamingMs
    ];
  }

  return JSON.stringify({
    v: USAGE_CACHE_VERSION,
    t: slim.turns,
    e: slim.errorStepCount,
    l: slim.lastStepHasError ? 1 : 0,
    m: models,
    c: tuples
  });
}

function decodeUsagePayload(rawPayload) {
  let parsed = rawPayload;
  if (typeof rawPayload === 'string') {
    parsed = JSON.parse(rawPayload);
  }
  if (!parsed || typeof parsed !== 'object') return null;
  if (parsed.v !== USAGE_CACHE_VERSION || !Array.isArray(parsed.c)) return null;

  const models = Array.isArray(parsed.m) ? parsed.m : [];
  const calls = new Array(parsed.c.length);
  for (let i = 0; i < parsed.c.length; i++) {
    const row = parsed.c[i];
    if (!Array.isArray(row)) {
      calls[i] = null;
      continue;
    }
    const m = models[row[2]] || [];
    calls[i] = {
      timestampMs: toOptFiniteNum(row[0]),
      dateKey: typeof row[1] === 'string' && row[1].length > 0 ? row[1] : null,
      modelNum: toOptFiniteNum(m[0]),
      modelEnum: typeof m[1] === 'string' ? m[1] : '',
      responseModel: typeof m[2] === 'string' ? m[2] : '',
      modelDisplayName: typeof m[3] === 'string' ? m[3] : '',
      inputTokens: toNonNegInt(row[3]),
      outputTokens: toNonNegInt(row[4]),
      cacheReadTokens: toNonNegInt(row[5]),
      cacheWriteTokens: toNonNegInt(row[6]),
      ttftMs: toOptFiniteNum(row[7]),
      streamingMs: toOptFiniteNum(row[8])
    };
  }
  return {
    turns: toNonNegInt(parsed.t),
    errorStepCount: toNonNegInt(parsed.e),
    lastStepHasError: Boolean(parsed.l),
    calls: calls.filter(Boolean)
  };
}

function removeDbFilesQuietly(dbPath) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    try {
      fs.rmSync(`${dbPath}${suffix}`, { force: true });
    } catch {}
  }
}

function rejectSymlinkTarget(targetPath) {
  try {
    const st = fs.lstatSync(targetPath);
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing symbolic link cache path: ${targetPath}`);
    }
  } catch (err) {
    if (err && err.code === 'ENOENT') return;
    throw err;
  }
}

function openWritableUsageCacheDb(dbPath) {
  const resolved = path.resolve(dbPath);
  const dir = path.dirname(resolved);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  rejectSymlinkTarget(dir);
  rejectSymlinkTarget(resolved);
  try {
    fs.chmodSync(dir, 0o700);
  } catch {}
  const db = new DatabaseSync(resolved);
  try {
    fs.chmodSync(resolved, 0o600);
  } catch {}
  try {
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA busy_timeout = 1000;
      PRAGMA temp_store = MEMORY;
      CREATE TABLE IF NOT EXISTS conversation_cache (
        conversation_id TEXT PRIMARY KEY,
        fingerprint     TEXT NOT NULL,
        payload         TEXT NOT NULL,
        updated_at_ms   INTEGER NOT NULL
      ) WITHOUT ROWID;
    `);
    const verRow = db.prepare('PRAGMA user_version').get();
    const curVer = Number(verRow?.user_version) || 0;
    if (curVer !== USAGE_CACHE_VERSION) {
      if (curVer > 0) {
        db.exec('DELETE FROM conversation_cache');
      }
      db.exec(`PRAGMA user_version = ${USAGE_CACHE_VERSION}`);
    }
    return db;
  } catch (err) {
    try {
      db.close();
    } catch {}
    throw err;
  }
}

function isRecoverableCorruptionError(err) {
  const msg = String(err?.message || '').toLowerCase();
  const code = String(err?.errstr || err?.code || '').toLowerCase();
  return (
    msg.includes('not a database') ||
    msg.includes('malformed') ||
    msg.includes('corrupt') ||
    msg.includes('disk image') ||
    code.includes('corrupt') ||
    code.includes('notadb')
  );
}

/**
 * Load cached conversation usage entries from SQLite WAL store.
 * Self-heals on corruption or schema version mismatch by clearing and rebuilding on demand.
 */
function loadUsageCacheDb(dbPath) {
  const empty = {
    version: USAGE_CACHE_VERSION,
    entries: {},
    existsOnDisk: false
  };
  if (!dbPath || !fs.existsSync(dbPath)) return empty;

  let db = null;
  try {
    db = openWritableUsageCacheDb(dbPath);
    const rows = db.prepare('SELECT conversation_id, fingerprint, payload FROM conversation_cache').all();
    const entries = {};
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || typeof r.conversation_id !== 'string' || typeof r.fingerprint !== 'string') continue;
      try {
        const data = decodeUsagePayload(r.payload);
        if (data) {
          entries[r.conversation_id] = { fingerprint: r.fingerprint, data };
        }
      } catch {}
    }
    return {
      version: USAGE_CACHE_VERSION,
      entries,
      existsOnDisk: true
    };
  } catch (err) {
    if (isRecoverableCorruptionError(err)) {
      removeDbFilesQuietly(dbPath);
    }
    return empty;
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
  }
}

function writeDeltaToDb(db, cacheObj, { upserts, deletes, nowMs }) {
  const upsertStmt = db.prepare(
    `INSERT OR REPLACE INTO conversation_cache (conversation_id, fingerprint, payload, updated_at_ms)
     VALUES (?, ?, ?, ?)`
  );
  const deleteStmt = db.prepare('DELETE FROM conversation_cache WHERE conversation_id = ?');

  db.exec('BEGIN IMMEDIATE');
  try {
    for (let i = 0; i < deletes.length; i++) {
      deleteStmt.run(deletes[i]);
    }
    for (let i = 0; i < upserts.length; i++) {
      const id = upserts[i];
      const entry = cacheObj?.entries?.[id];
      if (!entry || typeof entry.fingerprint !== 'string' || !entry.data) {
        deleteStmt.run(id);
        continue;
      }
      upsertStmt.run(id, entry.fingerprint, encodeUsagePayload(entry.data), nowMs);
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {}
    throw err;
  }
}

/**
 * Apply ONLY changed conversation upserts and deletes to usage-cache-v1.db in a single
 * atomic SQLite WAL transaction. Self-heals on corruption.
 */
function applyUsageCacheDelta(
  dbPath,
  cacheObj,
  { upserts = [], deletes = [], nowMs = Date.now() } = {}
) {
  if (!dbPath) return { written: 0, deleted: 0 };
  const resolved = path.resolve(dbPath);
  rejectSymlinkTarget(path.dirname(resolved));
  rejectSymlinkTarget(resolved);
  const upsertList = Array.from(new Set(upserts));
  const deleteSet = new Set(deletes);
  for (let i = 0; i < upsertList.length; i++) deleteSet.delete(upsertList[i]);
  const deleteList = Array.from(deleteSet);

  if (upsertList.length === 0 && deleteList.length === 0 && fs.existsSync(resolved)) {
    return { written: 0, deleted: 0 };
  }

  let db = null;
  try {
    db = openWritableUsageCacheDb(dbPath);
    writeDeltaToDb(db, cacheObj, { upserts: upsertList, deletes: deleteList, nowMs });
  } catch (err) {
    if (db) {
      try {
        db.close();
      } catch {}
      db = null;
    }
    if (!isRecoverableCorruptionError(err)) {
      throw err;
    }
    // Self-heal corrupted cache DB by recreating and writing all current in-memory entries
    removeDbFilesQuietly(dbPath);
    const allIds = Object.keys(cacheObj?.entries || {});
    db = openWritableUsageCacheDb(dbPath);
    writeDeltaToDb(db, cacheObj, { upserts: allIds, deletes: [], nowMs });
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
  }

  return { written: upsertList.length, deleted: deleteList.length };
}

module.exports = {
  USAGE_CACHE_VERSION,
  USAGE_CACHE_FILENAME,
  slimUsageCall,
  slimUsageConversationData,
  encodeUsagePayload,
  decodeUsagePayload,
  loadUsageCacheDb,
  applyUsageCacheDelta
};
