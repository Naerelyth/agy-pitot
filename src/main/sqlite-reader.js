'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { DatabaseSync } = require('node:sqlite');

const { extractMaxContextTokens } = require('../core/primitives');
const {
  parseRawSummary,
  parseStepMetadata,
  parseGenMetadata,
  parseContextSupplement,
  isCompactionCheckpointPayload,
  parseCheckpointPayloadTokens,
  parseExecutorMetadataLimit
} = require('../core/pb');
const { getDefaultDataDir } = require('./paths');
const { resolveModelIdentity } = require('../core/pricing');
const { computeContextBreakdown, parsePromptSectionDetails } = require('../core/context');
const {
  toLocalDateKey,
  pickFirstValidModel,
  normalizeSubagentStatus
} = require('../core/session');
const usageCache = require('./usage-cache');

const DEFAULT_DATA_DIR = getDefaultDataDir();
const CACHE_VERSION = 1;
const CONVERSATION_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function resolveConversationDbPath(dataDir, conversationId) {
  if (typeof conversationId !== 'string' || !CONVERSATION_ID_RE.test(conversationId)) {
    return null;
  }
  return path.join(dataDir, 'conversations', `${conversationId}.db`);
}

function toSqliteFileUri(dbPath, immutable) {
  const abs = path.resolve(dbPath);
  const encodedPath = abs
    .split('/')
    .map((seg, idx) => (idx === 0 && seg === '' ? '' : encodeURIComponent(seg)))
    .join('/');
  return immutable
    ? `file:${encodedPath}?mode=ro&immutable=1`
    : `file:${encodedPath}?mode=ro`;
}

function hasActiveWal(dbPath) {
  const walPath = `${dbPath}-wal`;
  const shmPath = `${dbPath}-shm`;
  try {
    if (!fs.existsSync(shmPath)) return false;
    return fs.statSync(walPath).size > 0;
  } catch {
    return false;
  }
}

/**
 * Open a SQLite database strictly read-only in a WAL-safe manner.
 * When -shm is absent, immutable=1 avoids creating a -shm file in ~/.gemini/antigravity/,
 * intentionally trading off visibility of uncheckpointed -wal frames after an abnormal host exit.
 */
function openReadOnlyDb(dbPath) {
  const immutable = !hasActiveWal(dbPath);
  const uri = toSqliteFileUri(dbPath, immutable);
  const db = new DatabaseSync(uri, { open: true, readOnly: true });
  if (!immutable) {
    try {
      db.exec('PRAGMA busy_timeout = 100');
    } catch (err) {
      db.close();
      throw err;
    }
  }
  return db;
}

function parseSqlTimestampMs(value) {
  if (!value || typeof value !== 'string') return null;
  const isoLike = value.trim().replace(' ', 'T');
  const ms = Date.parse(isoLike);
  return Number.isFinite(ms) ? ms : null;
}

function firstLine(text, maxLen = 80) {
  const line = String(text || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .find(Boolean) || '';
  return line.length > maxLen ? `${line.slice(0, maxLen - 1)}…` : line;
}

/**
 * Read conversation_summaries.db and classify main, regular subagent, and workflow child sessions.
 */
function readConversationSummaries(dataDir = DEFAULT_DATA_DIR) {
  const dbPath = path.join(dataDir, 'conversation_summaries.db');
  const byId = new Map();
  const list = [];
  const childrenByRoot = new Map();

  if (!fs.existsSync(dbPath)) {
    return { byId, list, childrenByRoot };
  }

  const db = openReadOnlyDb(dbPath);
  try {
    let hasWsCol = false;
    try {
      const cols = db.prepare('PRAGMA table_info(conversation_summaries)').all();
      hasWsCol = cols.some((c) => c && c.name === 'workspace_uris');
    } catch {}
    const rows = db
      .prepare(
        `SELECT conversation_id, title, preview, step_count, last_modified_time,
                status, project_id, agent_name, parent_conversation_id,
                nesting_depth, killed, last_user_input_time${hasWsCol ? ', workspace_uris' : ''}, raw_summary
         FROM conversation_summaries`
      )
      .all();

    for (const r of rows) {
      const id = r.conversation_id;
      const pbInfo = r.raw_summary ? parseRawSummary(r.raw_summary) : {};
      let workspaceUris = [];
      if (typeof r.workspace_uris === 'string') {
        const rawWs = r.workspace_uris.trim();
        if (rawWs.startsWith('[')) {
          try {
            const parsedWs = JSON.parse(rawWs);
            if (Array.isArray(parsedWs)) {
              workspaceUris = parsedWs
                .filter((u) => typeof u === 'string' && u.trim().length > 0)
                .map((u) => u.trim());
            }
          } catch {}
        } else if (rawWs) {
          workspaceUris = [rawWs];
        }
      }
      if (workspaceUris.length === 0 && pbInfo.workspaceUri) {
        workspaceUris = [pbInfo.workspaceUri];
      }
      const parentId = r.parent_conversation_id || pbInfo.parentConversationId || '';
      const rootFromPb = pbInfo.rootConversationId || '';
      const agentName = r.agent_name || pbInfo.subagentSpec?.typeName || '';
      const nestingDepth = Number(r.nesting_depth) || 0;

      const hasSubagentIdentity = Boolean(
        nestingDepth > 0 || pbInfo.subagentSpec || (parentId && agentName)
      );
      let kind = 'main';
      if (hasSubagentIdentity) {
        kind = 'subagent';
      } else if (agentName) {
        kind = 'workflow';
      }

      let rootConversationId = id;
      if (kind !== 'main') {
        rootConversationId = rootFromPb || parentId || id;
      }

      const role = pbInfo.subagentSpec?.role || '';
      const displayTitle =
        r.title ||
        role ||
        pbInfo.rawTitle ||
        firstLine(r.preview) ||
        agentName ||
        id.slice(0, 8);

      const lastModifiedMs = parseSqlTimestampMs(r.last_modified_time) || 0;
      const item = {
        conversationId: id,
        kind,
        isChild: kind !== 'main',
        title: displayTitle,
        role,
        agentName,
        parentConversationId:
          kind === 'main'
            ? ''
            : parentId || (kind === 'workflow' && rootConversationId !== id ? rootConversationId : ''),
        rootConversationId,
        status: r.status || '',
        killed: Boolean(r.killed),
        normalizedStatus: normalizeSubagentStatus({ status: r.status, killed: Boolean(r.killed) }),
        stepCount: Number(r.step_count) || 0,
        lastModifiedMs,
        subagentModelNum: pbInfo.subagentSpec?.modelEnum || null,
        workspaceUris,
        workspaceUri: workspaceUris[0] || pbInfo.workspaceUri || ''
      };

      byId.set(id, item);
      list.push(item);
    }

    // Resolve each child's effective owning chat by walking parentConversationId up to the
    // nearest independent (kind === 'main') conversation. This keeps /btw side-question chats
    // independent from the main chat while attributing any subagents spawned inside /btw only to /btw.
    for (const item of list) {
      if (!item.isChild) continue;
      let ownerRoot = '';
      let curParent = item.parentConversationId;
      const visited = new Set([item.conversationId]);
      for (let depth = 0; depth < 8 && curParent && !visited.has(curParent); depth++) {
        visited.add(curParent);
        const parentItem = byId.get(curParent);
        if (!parentItem) break;
        if (!parentItem.isChild) {
          ownerRoot = parentItem.conversationId;
          break;
        }
        curParent = parentItem.parentConversationId;
      }
      const resolvedRoot = ownerRoot || item.rootConversationId || item.parentConversationId || '';
      if (resolvedRoot && resolvedRoot !== item.conversationId) {
        item.rootConversationId = resolvedRoot;
        const kids = childrenByRoot.get(resolvedRoot) || [];
        kids.push(item);
        childrenByRoot.set(resolvedRoot, kids);
      }
    }
  } finally {
    db.close();
  }

  return { byId, list, childrenByRoot };
}

/**
 * Read a single conversations/<id>.db file read-only.
 */
function mergeContextCallUsage(payloadCm, usageCm, { preferPayloadLimit = false } = {}) {
  if (!payloadCm || typeof payloadCm !== 'object') return payloadCm;
  if (!usageCm || typeof usageCm !== 'object') return payloadCm;
  const srcUsage = usageCm.usage && typeof usageCm.usage === 'object' ? usageCm.usage : usageCm;
  const limit = preferPayloadLimit
    ? extractMaxContextTokens(payloadCm) ?? extractMaxContextTokens(usageCm)
    : extractMaxContextTokens(usageCm) ?? extractMaxContextTokens(payloadCm);
  return {
    ...payloadCm,
    modelNum: payloadCm.modelNum ?? usageCm.modelNum,
    modelEnum: payloadCm.modelEnum || usageCm.modelEnum,
    responseModel: payloadCm.responseModel || usageCm.responseModel,
    modelDisplayName: payloadCm.modelDisplayName || usageCm.modelDisplayName,
    maxContextTokens: limit,
    usage: usageCm.usage || {
      ...(payloadCm.usage || {}),
      inputTokens: srcUsage.inputTokens || 0,
      outputTokens: srcUsage.outputTokens || 0,
      cacheReadTokens: srcUsage.cacheReadTokens || 0,
      cacheWriteTokens: srcUsage.cacheWriteTokens || 0
    }
  };
}

function isCompletedStepStatus(status) {
  if (status === null || status === undefined) return true;
  const n = Number(status);
  return n === 0 || n === 3;
}

function hasStepPayloadColumn(db) {
  try {
    const cols = db.prepare('PRAGMA table_info(steps)').all();
    return cols.some((c) => c && c.name === 'step_payload');
  } catch {
    return false;
  }
}

function readValidCheckpointsSummary(db) {
  const hasStepPayload = hasStepPayloadColumn(db);
  const rows = db
    .prepare(
      hasStepPayload
        ? 'SELECT idx, status, step_payload FROM steps WHERE step_type = 23 ORDER BY idx ASC'
        : 'SELECT idx, status FROM steps WHERE step_type = 23 ORDER BY idx ASC'
    )
    .all();

  let count = 0;
  let latestCheckpoint = null;
  for (const row of rows) {
    if (!isCompletedStepStatus(row.status)) continue;
    if (hasStepPayload && row.step_payload && !isCompactionCheckpointPayload(row.step_payload)) {
      continue;
    }
    count++;
    if (hasStepPayload && row.step_payload) {
      const parsed = parseCheckpointPayloadTokens(row.step_payload);
      if (parsed) {
        latestCheckpoint = {
          idx: Number(row.idx),
          status: Number(row.status) || 0,
          tokens: parsed.tokens,
          summaryChars: parsed.summaryChars,
          requestChars: parsed.requestChars,
          requestCount: parsed.requestCount,
          artifactCount: parsed.artifactCount
        };
      }
    }
  }
  return { count, latestCheckpoint };
}

function readLatestCheckpointPayloadTokens(db, checkpointIdx = null) {
  try {
    if (!hasStepPayloadColumn(db)) return null;
    const rows =
      checkpointIdx !== null && Number.isFinite(Number(checkpointIdx))
        ? db
            .prepare('SELECT idx, status, step_payload FROM steps WHERE idx <= ? AND step_type = 23 ORDER BY idx DESC')
            .all(Number(checkpointIdx))
        : db
            .prepare('SELECT idx, status, step_payload FROM steps WHERE step_type = 23 ORDER BY idx DESC')
            .all();

    for (const row of rows) {
      if (!isCompletedStepStatus(row.status) || !row.step_payload) continue;
      const parsed = parseCheckpointPayloadTokens(row.step_payload);
      if (!parsed) continue;
      return {
        idx: Number(row.idx),
        status: Number(row.status) || 0,
        tokens: parsed.tokens,
        summaryChars: parsed.summaryChars,
        requestChars: parsed.requestChars,
        requestCount: parsed.requestCount,
        artifactCount: parsed.artifactCount
      };
    }
    return null;
  } catch {
    return null;
  }
}

function readExecutorMaxContextTokens(db) {
  try {
    const tbl = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'executor_metadata' LIMIT 1")
      .get();
    if (!tbl) return null;
    const row = db.prepare('SELECT data FROM executor_metadata ORDER BY rowid DESC LIMIT 1').get();
    if (!row || !row.data) return null;
    return parseExecutorMetadataLimit(row.data);
  } catch {
    return null;
  }
}

function readSwarmMembers(dataDir = DEFAULT_DATA_DIR, conversationId) {
  const result = new Map();
  if (!dataDir || typeof conversationId !== 'string' || !CONVERSATION_ID_RE.test(conversationId)) {
    return result;
  }
  const membersPath = path.join(dataDir, 'brain', conversationId, '.system_generated', 'swarm', 'members.json');
  try {
    const brainRoot = fs.realpathSync(path.join(dataDir, 'brain'));
    const realMembers = fs.realpathSync(membersPath);
    if (!realMembers.startsWith(brainRoot + path.sep)) return result;
    const st = fs.statSync(realMembers);
    if (!st.isFile() || st.size <= 0 || st.size > 512 * 1024) return result;
    const parsed = JSON.parse(fs.readFileSync(realMembers, 'utf8'));
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.members)
        ? parsed.members
        : parsed && typeof parsed === 'object'
          ? Object.values(parsed)
          : [];
    for (const m of list) {
      if (!m || typeof m !== 'object') continue;
      const cid = String(m.conversationId || m.conversation_id || m.id || '').trim();
      if (!cid || !CONVERSATION_ID_RE.test(cid)) continue;
      const role = String(m.role || m.kind || (m.isCoordinator ? 'Coordinator' : '')).trim();
      const name = String(m.name || m.rosterName || '').trim();
      const status = String(m.status || '').trim();
      result.set(cid, { role, name, status });
    }
  } catch {}
  return result;
}

function isActiveStepStatus(status) {
  const n = Number(status);
  return n === 1 || n === 2 || n === 8 || n === 11;
}

function readConversationDb(
  dbPath,
  { includeCalls = true, includeContext = false, usageOnly = false, fallbackTimestampMs = null } = {}
) {
  const db = openReadOnlyDb(dbPath);
  try {
    const isUsageOnly = Boolean(usageOnly && !includeContext && includeCalls);
    const executorMaxContextTokens = isUsageOnly ? null : readExecutorMaxContextTokens(db);
    if (!includeCalls && !includeContext) {
      const agg = db
        .prepare(
          `SELECT
             SUM(CASE WHEN step_type = 14 THEN 1 ELSE 0 END) AS turns,
             SUM(CASE WHEN step_type = 23 THEN 1 ELSE 0 END) AS rawCheckpointCount,
             SUM(CASE WHEN error_details IS NOT NULL AND length(error_details) > 0 THEN 1 ELSE 0 END) AS errorStepCount
           FROM steps`
        )
        .get();
      const lastRow = db.prepare('SELECT status, metadata, error_details FROM steps ORDER BY idx DESC LIMIT 1').get();
      const lastMeta = lastRow?.metadata ? parseStepMetadata(lastRow.metadata) : null;
      const toolRows = db
        .prepare(
          'SELECT metadata FROM steps WHERE step_type NOT IN (14, 15, 23) AND metadata IS NOT NULL ORDER BY idx ASC'
        )
        .all();
      const toolIntervals = [];
      for (const r of toolRows) {
        const meta = parseStepMetadata(r.metadata);
        if (
          meta.createdAtMs !== null &&
          meta.finishedAtMs !== null &&
          meta.finishedAtMs > meta.createdAtMs &&
          meta.finishedAtMs - meta.createdAtMs < 3600000
        ) {
          toolIntervals.push([meta.createdAtMs, meta.finishedAtMs]);
        }
      }
      const cpSummary =
        Number(agg?.rawCheckpointCount) > 0
          ? readValidCheckpointsSummary(db)
          : { count: 0, latestCheckpoint: null };
      return {
        turns: Number(agg?.turns) || 0,
        checkpointCount: cpSummary.count,
        errorStepCount: Number(agg?.errorStepCount) || 0,
        lastStepHasError: Boolean(lastRow?.error_details && lastRow.error_details.length > 0),
        hasActiveStep: isActiveStepStatus(lastRow?.status),
        lastStepCreatedAtMs: lastMeta?.createdAtMs ?? null,
        calls: [],
        toolIntervals,
        contextChatModel: null,
        latestCheckpoint: cpSummary.latestCheckpoint,
        executorMaxContextTokens
      };
    }

    const stepRows = db
      .prepare(
        isUsageOnly
          ? 'SELECT idx, step_type, metadata, error_details FROM steps ORDER BY idx ASC'
          : 'SELECT idx, step_type, status, metadata, error_details FROM steps ORDER BY idx ASC'
      )
      .all();

    let turns = 0;
    let rawCheckpointRows = 0;
    let errorStepCount = 0;
    let lastStepHasError = false;
    let lastStepStatus = 0;
    let lastStepCreatedAtMs = null;
    const stepTimeByIdx = new Map();
    const toolIntervals = [];

    for (let i = 0; i < stepRows.length; i++) {
      const s = stepRows[i];
      const stepType = Number(s.step_type);
      if (stepType === 14) turns++;
      if (!isUsageOnly && stepType === 23 && isCompletedStepStatus(s.status)) {
        rawCheckpointRows++;
      }
      const hasErr = Boolean(s.error_details && s.error_details.length > 0);
      if (hasErr) errorStepCount++;
      if (i === stepRows.length - 1) {
        lastStepHasError = hasErr;
        if (!isUsageOnly) lastStepStatus = Number(s.status) || 0;
      }
      if (s.metadata) {
        const meta = parseStepMetadata(s.metadata);
        if (i === stepRows.length - 1) lastStepCreatedAtMs = meta.createdAtMs;
        if (meta.createdAtMs !== null) {
          stepTimeByIdx.set(s.idx, meta.createdAtMs);
          if (
            !isUsageOnly &&
            stepType !== 14 &&
            stepType !== 15 &&
            stepType !== 23 &&
            meta.finishedAtMs !== null &&
            meta.finishedAtMs > meta.createdAtMs &&
            meta.finishedAtMs - meta.createdAtMs < 3600000
          ) {
            toolIntervals.push([meta.createdAtMs, meta.finishedAtMs]);
          }
        }
      }
    }

    const gmRows = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx ASC').all();
    const calls = [];
    let lastValidPromptContextGmIdx = null;
    let lastValidTokenContextGmIdx = null;
    let lastAnyContextGmIdx = null;
    let lastValidCall = null;
    let lastKnownTs = fallbackTimestampMs;

    for (const gm of gmRows) {
      if (!gm.data) continue;
      const parsed = parseGenMetadata(gm.data, {
        includeContext: false,
        includeBreakdown: !isUsageOnly
      });
      const cm = parsed.chatModel;
      if (!cm) continue;

      const promptTok = (cm.usage.inputTokens || 0) + (cm.usage.cacheReadTokens || 0);
      const totalTok =
        promptTok + (cm.usage.outputTokens || 0) + (cm.usage.cacheWriteTokens || 0);
      if (!isUsageOnly && cm.hasContextPayload) {
        lastAnyContextGmIdx = gm.idx;
        if (promptTok > 0) lastValidPromptContextGmIdx = gm.idx;
        if (totalTok > 0) lastValidTokenContextGmIdx = gm.idx;
      }

      let timestampMs = null;
      for (const si of parsed.stepIndices) {
        if (stepTimeByIdx.has(si)) {
          timestampMs = stepTimeByIdx.get(si);
          break;
        }
      }
      if (timestampMs === null) timestampMs = lastKnownTs;
      else lastKnownTs = timestampMs;

      if (isUsageOnly) {
        calls.push({
          timestampMs,
          dateKey: timestampMs !== null ? toLocalDateKey(timestampMs) : null,
          modelNum: cm.modelNum ?? null,
          modelEnum: cm.modelEnum || '',
          responseModel: cm.responseModel || '',
          modelDisplayName: cm.modelDisplayName || '',
          inputTokens: cm.usage.inputTokens,
          outputTokens: cm.usage.outputTokens,
          cacheReadTokens: cm.usage.cacheReadTokens,
          cacheWriteTokens: cm.usage.cacheWriteTokens,
          ttftMs: cm.ttftMs,
          streamingMs: cm.streamingMs
        });
      } else {
        const callObj = {
          idx: gm.idx,
          stepIndices: parsed.stepIndices,
          timestampMs,
          dateKey: timestampMs !== null ? toLocalDateKey(timestampMs) : null,
          modelNum: cm.modelNum,
          modelEnum: cm.modelEnum,
          responseModel: cm.responseModel,
          modelDisplayName: cm.modelDisplayName,
          inputTokens: cm.usage.inputTokens,
          outputTokens: cm.usage.outputTokens,
          cacheReadTokens: cm.usage.cacheReadTokens,
          cacheWriteTokens: cm.usage.cacheWriteTokens,
          thinkingOutputTokens: cm.usage.thinkingOutputTokens,
          responseOutputTokens: cm.usage.responseOutputTokens,
          responseId: cm.usage.responseId || '',
          messageId: cm.usage.messageId || cm.usage.providerAssignedMessageId || '',
          hasAmbiguousRetryTiming: Boolean(cm.hasAmbiguousRetryTiming),
          ttftMs: cm.ttftMs,
          streamingMs: cm.streamingMs,
          maxContextTokens: cm.maxContextTokens ?? null,
          startStepIndex: cm.startStepIndex ?? null,
          checkpointIndex: cm.checkpointIndex ?? null,
          truncationReason: cm.truncationReason ?? null,
          executionModelEnum: cm.executionModelEnum ?? null,
          role: cm.role ?? null,
          contextBreakdown: cm.contextBreakdown ?? null
        };
        calls.push(callObj);
        if (totalTok > 0) lastValidCall = callObj;
      }
    }

    if (isUsageOnly) {
      return {
        turns,
        errorStepCount,
        lastStepHasError,
        calls
      };
    }

    const targetContextGmIdx =
      lastValidPromptContextGmIdx ?? lastValidTokenContextGmIdx ?? lastAnyContextGmIdx;
    let contextChatModel = null;
    if (includeContext && targetContextGmIdx !== null) {
      const ctxRow = db.prepare('SELECT data FROM gen_metadata WHERE idx = ?').get(targetContextGmIdx);
      if (ctxRow && ctxRow.data) {
        contextChatModel = parseGenMetadata(ctxRow.data, { includeContext: true }).chatModel;
        if (contextChatModel && lastValidCall) {
          const ctxPrompt =
            (contextChatModel.usage?.inputTokens || 0) + (contextChatModel.usage?.cacheReadTokens || 0);
          const validPrompt = (lastValidCall.inputTokens || 0) + (lastValidCall.cacheReadTokens || 0);
          if (ctxPrompt === 0 && validPrompt > 0) {
            contextChatModel = mergeContextCallUsage(contextChatModel, lastValidCall, { preferPayloadLimit: true });
          }
        }
      }
    }

    const cpSummary =
      rawCheckpointRows > 0
        ? readValidCheckpointsSummary(db)
        : { count: 0, latestCheckpoint: null };

    return {
      turns,
      checkpointCount: cpSummary.count,
      errorStepCount,
      lastStepHasError,
      hasActiveStep: isActiveStepStatus(lastStepStatus),
      lastStepCreatedAtMs,
      calls,
      toolIntervals,
      contextChatModel,
      latestCheckpoint: cpSummary.latestCheckpoint,
      executorMaxContextTokens
    };
  } finally {
    db.close();
  }
}

function getDbFingerprintInfo(dbPath) {
  const st = fs.statSync(dbPath);
  let walMtime = 0;
  let walSize = 0;
  try {
    const wst = fs.statSync(`${dbPath}-wal`, { throwIfNoEntry: false });
    if (wst) {
      walMtime = wst.mtimeMs;
      walSize = wst.size;
    }
  } catch {}
  return {
    fingerprint: `${st.mtimeMs}:${st.size}:${walMtime}:${walSize}`,
    mtimeMs: st.mtimeMs,
    size: st.size,
    walSize
  };
}

function getDbFingerprint(dbPath) {
  return getDbFingerprintInfo(dbPath).fingerprint;
}

function getSummaryDbFingerprint(dataDir = DEFAULT_DATA_DIR) {
  const dbPath = path.join(dataDir, 'conversation_summaries.db');
  try {
    return getDbFingerprintInfo(dbPath).fingerprint;
  } catch {
    return null;
  }
}

function loadCache(cachePath) {
  if (!cachePath) return { version: CACHE_VERSION, entries: {} };
  const loaded = usageCache.loadUsageCacheDb(cachePath);
  return {
    version: CACHE_VERSION,
    entries: loaded.entries
  };
}

function assertNotSymlink(targetPath) {
  try {
    const st = fs.lstatSync(targetPath);
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing symbolic link state path: ${targetPath}`);
    }
  } catch (err) {
    if (err && err.code === 'ENOENT') return;
    throw err;
  }
}

function saveCacheAtomic(cachePath, cacheObj) {
  if (!cachePath) return;
  const resolved = path.resolve(cachePath);
  const dir = path.dirname(resolved);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  assertNotSymlink(dir);
  assertNotSymlink(resolved);
  try {
    fs.chmodSync(dir, 0o700);
  } catch {}
  const tmpPath = `${resolved}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(cacheObj), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, resolved);
    try {
      fs.chmodSync(resolved, 0o600);
    } catch {}
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
    throw err;
  }
}

function scanSingleConversationFile({ file, convDir, summaries, cache, errors }) {
  const id = file.slice(0, -3);
  const dbPath = path.join(convDir, file);
  const sum = summaries.byId.get(id);

  let fpInfo;
  try {
    fpInfo = getDbFingerprintInfo(dbPath);
  } catch (err) {
    errors.push({ conversationId: id, error: err.message });
    return { conversationId: id, session: null, cacheHit: false, scanned: false, cacheDirty: false };
  }

  let dbData = null;
  let cacheHit = false;
  let scanned = false;
  let cacheDirty = false;
  const cached = cache.entries[id];
  if (cached && cached.fingerprint === fpInfo.fingerprint) {
    dbData = cached.data;
    cacheHit = true;
  } else {
    try {
      const fallbackTs = sum?.lastModifiedMs || fpInfo.mtimeMs;
      dbData = usageCache.slimUsageConversationData(
        readConversationDb(dbPath, {
          includeContext: false,
          usageOnly: true,
          fallbackTimestampMs: fallbackTs
        })
      );
      cache.entries[id] = { fingerprint: fpInfo.fingerprint, data: dbData };
      cacheDirty = true;
      scanned = true;
    } catch (err) {
      errors.push({ conversationId: id, error: err.message });
      return { conversationId: id, session: null, cacheHit: false, scanned: false, cacheDirty: false };
    }
  }

  const calls = Array.isArray(dbData.calls) ? dbData.calls : [];
  const primaryModel = calls.length > 0
    ? pickFirstValidModel(calls)
    : resolveModelIdentity(sum?.subagentModelNum ? { modelNum: sum.subagentModelNum } : null);

  const session = {
    conversationId: id,
    kind: sum?.kind || 'main',
    isChild: sum ? sum.isChild : false,
    title: sum?.title || id.slice(0, 8),
    role: sum?.role || '',
    agentName: sum?.agentName || '',
    parentConversationId: sum?.parentConversationId || '',
    rootConversationId: sum?.rootConversationId || id,
    status: sum?.status || '',
    killed: sum?.killed || false,
    normalizedStatus: normalizeSubagentStatus({
      status: sum?.status,
      killed: sum?.killed,
      lastStepHasError: dbData.lastStepHasError
    }),
    lastModifiedMs: sum?.lastModifiedMs || fpInfo.mtimeMs,
    turns: dbData.turns || 0,
    errorStepCount: dbData.errorStepCount || 0,
    lastStepHasError: Boolean(dbData.lastStepHasError),
    primaryModel,
    calls
  };

  return { conversationId: id, session, cacheHit, scanned, cacheDirty };
}

function prepareScanContext({ dataDir, cachePath, summaries, cache }) {
  const activeSummaries = summaries || readConversationSummaries(dataDir);
  const convDir = path.join(dataDir, 'conversations');
  const activeCache = cache || loadCache(cachePath);
  const convDirExists = fs.existsSync(convDir);
  const files = convDirExists
    ? fs.readdirSync(convDir).filter((f) => f.endsWith('.db')).sort()
    : [];
  return { activeSummaries, convDir, convDirExists, activeCache, files };
}

function pruneStaleCacheEntries(cache, files, convDirExists) {
  const deletedIds = [];
  if (!convDirExists || !cache?.entries) return deletedIds;
  const presentIds = new Set(files.map((f) => f.slice(0, -3)));
  for (const id of Object.keys(cache.entries)) {
    if (!presentIds.has(id)) {
      delete cache.entries[id];
      deletedIds.push(id);
    }
  }
  return deletedIds;
}

function createIncrementalScanState({ dataDir, cachePath, summaries, cache }) {
  const ctx = prepareScanContext({ dataDir, cachePath, summaries, cache });
  const dirtyDeletes = pruneStaleCacheEntries(ctx.activeCache, ctx.files, ctx.convDirExists);
  return {
    startMs: Date.now(),
    ...ctx,
    dirtyDeletes,
    dirtyUpserts: [],
    cacheDirty: dirtyDeletes.length > 0,
    cacheHits: 0,
    scanned: 0,
    errors: [],
    sessions: []
  };
}

function recordScannedFile(state, res) {
  if (res.cacheHit) state.cacheHits++;
  if (res.scanned) state.scanned++;
  if (res.cacheDirty) {
    state.cacheDirty = true;
    state.dirtyUpserts.push(res.conversationId);
  }
  if (res.session) state.sessions.push(res.session);
}

function finalizeIncrementalScan(state, { persist, cachePath }) {
  if (persist && cachePath && state.cacheDirty) {
    usageCache.applyUsageCacheDelta(cachePath, state.activeCache, {
      upserts: state.dirtyUpserts,
      deletes: state.dirtyDeletes
    });
  }
  return {
    summaries: state.activeSummaries,
    sessions: state.sessions,
    cacheDirty: state.cacheDirty,
    dirtyUpserts: state.dirtyUpserts,
    dirtyDeletes: state.dirtyDeletes,
    stats: {
      totalDbs: state.files.length,
      cacheHits: state.cacheHits,
      scanned: state.scanned,
      errors: state.errors,
      elapsedMs: Date.now() - state.startMs
    }
  };
}

/**
 * Incrementally scan conversations/*.db using mtime+size+wal fingerprints.
 * Pass cachePath = null (or persist = false) for disk-write-free runs.
 * Persists incremental deltas directly to the SQLite WAL cache at cachePath.
 */
function scanConversationsIncremental({
  dataDir = DEFAULT_DATA_DIR,
  cachePath = null,
  summaries = null,
  cache = null,
  persist = true
} = {}) {
  const state = createIncrementalScanState({ dataDir, cachePath, summaries, cache });
  for (const file of state.files) {
    const res = scanSingleConversationFile({
      file,
      convDir: state.convDir,
      summaries: state.activeSummaries,
      cache: state.activeCache,
      errors: state.errors
    });
    recordScannedFile(state, res);
  }
  return finalizeIncrementalScan(state, { persist, cachePath });
}

/**
 * Time-sliced async incremental scan yielding via setImmediate so cold scans
 * do not block the Electron main-process event loop.
 */
async function scanConversationsIncrementalAsync({
  dataDir = DEFAULT_DATA_DIR,
  cachePath = null,
  summaries = null,
  cache = null,
  persist = true,
  timeSliceMs = 12
} = {}) {
  const state = createIncrementalScanState({ dataDir, cachePath, summaries, cache });
  let sliceStart = performance.now();
  let scannedInSlice = 0;
  let processedInSlice = 0;

  for (const file of state.files) {
    const res = scanSingleConversationFile({
      file,
      convDir: state.convDir,
      summaries: state.activeSummaries,
      cache: state.activeCache,
      errors: state.errors
    });
    processedInSlice++;
    if (res.scanned) scannedInSlice++;
    recordScannedFile(state, res);

    if ((scannedInSlice > 0 || processedInSlice >= 16) && performance.now() - sliceStart >= timeSliceMs) {
      await new Promise((r) => setImmediate(r));
      sliceStart = performance.now();
      scannedInSlice = 0;
      processedInSlice = 0;
    }
  }

  return finalizeIncrementalScan(state, { persist, cachePath });
}

function readLatestContextSupplement(dbPath, { limit = 5 } = {}) {
  const db = openReadOnlyDb(dbPath);
  try {
    const rows = db
      .prepare('SELECT idx, data FROM gen_metadata ORDER BY rowid DESC LIMIT ?')
      .all(Math.max(1, Math.floor(Number(limit) || 5)));
    let bestValid = null;
    let trailingSections = null;

    for (const row of rows) {
      if (!row?.data) continue;
      const sup = parseContextSupplement(row.data);
      if (!sup) continue;
      const promptTokens = (sup.usage?.inputTokens || 0) + (sup.usage?.cacheReadTokens || 0);
      const totalTokens =
        promptTokens + (sup.usage?.outputTokens || 0) + (sup.usage?.cacheWriteTokens || 0);
      if (totalTokens > 0) {
        if (!bestValid) {
          bestValid = { idx: row.idx, promptTokens, ...sup };
        }
        if (sup.promptSections.length > 0 && sup.contextBreakdown) {
          break;
        }
      } else if (!bestValid && !trailingSections && sup.promptSections.length > 0) {
        trailingSections = sup;
      }
    }

    const chosen = bestValid || trailingSections;
    if (!chosen) return null;
    const sectionSrc =
      chosen.promptSections.length > 0
        ? chosen
        : trailingSections && trailingSections.promptSections.length > 0
          ? trailingSections
          : chosen;
    const sectionDetails = parsePromptSectionDetails(sectionSrc.promptSections, sectionSrc.tools);
    return {
      idx: chosen.idx ?? null,
      promptTokens: chosen.promptTokens ?? 0,
      maxContextTokens: chosen.maxContextTokens ?? null,
      contextBreakdown: chosen.contextBreakdown ?? null,
      sectionDetails
    };
  } catch {
    return null;
  } finally {
    db.close();
  }
}

function readConversationContext(dataDir = DEFAULT_DATA_DIR, conversationId, { contextLimit = null } = {}) {
  const dbPath = resolveConversationDbPath(dataDir, conversationId);
  if (!dbPath || !fs.existsSync(dbPath)) return null;
  const detail = readConversationDb(dbPath, { includeContext: true });
  if (!detail.contextChatModel) return null;
  return computeContextBreakdown(detail.contextChatModel, { contextLimit });
}

module.exports = {
  DEFAULT_DATA_DIR,
  resolveConversationDbPath,
  toSqliteFileUri,
  hasActiveWal,
  openReadOnlyDb,
  parseSqlTimestampMs,
  readConversationSummaries,
  readConversationDb,
  readLatestContextSupplement,
  readSwarmMembers,
  getDbFingerprintInfo,
  getDbFingerprint,
  getSummaryDbFingerprint,
  loadCache,
  saveCacheAtomic,
  mergeContextCallUsage,
  scanConversationsIncremental,
  scanConversationsIncrementalAsync,
  readConversationContext
};
