'use strict';

const fs = require('node:fs');
const path = require('node:path');

const rpcClient = require('./rpc-client');
const sqliteReader = require('./sqlite-reader');
const usageCache = require('./usage-cache');
const remoteSync = require('./remote-sync');
const { getDefaultStateDir } = require('./paths');
const { lruSet, lruGet, extractMaxContextTokens } = require('../core/primitives');
const quota = require('../core/quota');
const session = require('../core/session');
const context = require('../core/context');
const usage = require('../core/usage');
const {
  extractChatModelCalls,
  hasContextSectionsOrTools,
  countHostBreakdownCategories,
  countHostBreakdownChildren,
  getChatModelUsageTokens,
  selectAuthoritativeContextCall,
  findFallbackCallContextLimit,
  countUserTurnsFromSteps,
  countCheckpointsFromSteps,
  isRemoteWorkspaceUri,
  isTrajectoryRunning,
  isSaneContextLimit,
  fetchUserAndCodeAssist,
  resolveSummaryWorkspaceUris
} = require('./collector-helpers');

const DEFAULT_STATE_DIR = getDefaultStateDir();
const DEFAULT_QUOTA_TTL_MS = 4 * 60 * 1000;
const DEFAULT_QUOTA_FORCE_COOLDOWN_MS = 30 * 1000;
const DEFAULT_USAGE_SCAN_THROTTLE_MS = 10 * 1000;
const DEFAULT_USAGE_PERSIST_DEBOUNCE_MS = 60 * 1000;
const MAX_CONV_DB_CACHE_ENTRIES = 128;

function createCollector(options = {}) {
  const dataDir = options.dataDir || sqliteReader.DEFAULT_DATA_DIR;
  const stateDir = options.stateDir || DEFAULT_STATE_DIR;
  const quotaTtlMs = Number.isFinite(Number(options.quotaTtlMs)) ? Number(options.quotaTtlMs) : DEFAULT_QUOTA_TTL_MS;
  const quotaForceCooldownMs = Number.isFinite(Number(options.quotaForceCooldownMs))
    ? Math.max(0, Number(options.quotaForceCooldownMs))
    : DEFAULT_QUOTA_FORCE_COOLDOWN_MS;
  const usageScanThrottleMs = Number.isFinite(Number(options.usageScanThrottleMs))
    ? Number(options.usageScanThrottleMs)
    : DEFAULT_USAGE_SCAN_THROTTLE_MS;
  const usagePersistDebounceMs = Number.isFinite(Number(options.usagePersistDebounceMs))
    ? Math.max(0, Number(options.usagePersistDebounceMs))
    : DEFAULT_USAGE_PERSIST_DEBOUNCE_MS;
  const pricingTtlMs = Number.isFinite(Number(options.pricingTtlMs))
    ? Number(options.pricingTtlMs)
    : remoteSync.DEFAULT_PRICING_TTL_MS;
  const pricingSyncEnabled = options.pricingSyncEnabled !== false;
  const createRpcClientFn = typeof options.createRpcClientFn === 'function'
    ? options.createRpcClientFn
    : rpcClient.createRpcClient;
  const fetchUrlFn = typeof options.fetchUrlFn === 'function' ? options.fetchUrlFn : remoteSync.defaultFetchImage;
  const fetchTextFn = typeof options.fetchTextFn === 'function' ? options.fetchTextFn : remoteSync.defaultFetchText;
  const nowFn = typeof options.nowFn === 'function' ? options.nowFn : Date.now;

  const rpcClientsByOrigin = new Map();
  const quotaCacheByOrigin = new Map();
  let latestProfile = null;
  let cachedClientModelConfigs = [];
  let usageScanCache = null;
  let summariesCache = null;
  const convDbCache = new Map();
  const childStatsCache = new Map();
  const contextDbCache = new Map();
  const contextSupplementCache = new Map();
  const lastRpcContextCallByConv = new Map();
  const streamHostContextCache = new Map();
  const streamHostContextFailedAt = new Map();
  const tokenBaseCacheByOrigin = new Map();
  const MAX_CHILD_STATS_CACHE = 128;
  const MAX_CONTEXT_DB_CACHE = 32;
  const MAX_RPC_CONTEXT_CALL_CACHE = 16;
  const MAX_STREAM_HOST_CONTEXT_CACHE = 16;
  const STREAM_HOST_CONTEXT_TTL_MS = 15 * 1000;
  const TOKEN_BASE_TTL_MS = 10 * 60 * 1000;
  const TOKEN_BASE_RETRY_MS = 30 * 1000;
  const usageCachePath = path.join(stateDir, usageCache.USAGE_CACHE_FILENAME);
  let usageMemoryCache = null;
  let usageScanInFlight = null;
  let usagePersistChain = Promise.resolve();
  let usageCacheInitializedOnDisk = false;
  let usageCacheNeedsImmediateRetry = false;
  let usageCacheFlushTimer = null;
  const pendingUsageUpserts = new Set();
  const pendingUsageDeletes = new Set();

  function getCachedSummaries() {
    const fp = sqliteReader.getSummaryDbFingerprint(dataDir);
    if (summariesCache && summariesCache.fingerprint === fp) {
      return summariesCache.data;
    }
    const data = sqliteReader.readConversationSummaries(dataDir);
    summariesCache = { fingerprint: fp, data };
    return data;
  }

  function readConversationDbCached(dbPath, { includeCalls = true } = {}) {
    let fp;
    try {
      fp = sqliteReader.getDbFingerprint(dbPath);
    } catch {
      convDbCache.delete(dbPath);
      return null;
    }

    let entry = lruGet(convDbCache, dbPath);
    if (entry && entry.fingerprint === fp) {
      if (includeCalls) {
        if (entry.full) return entry.full;
      } else if (entry.full || entry.stepsOnly) {
        return entry.full || entry.stepsOnly;
      }
    } else {
      convDbCache.delete(dbPath);
      entry = { fingerprint: fp, stepsOnly: null, full: null };
    }

    const dbRes = sqliteReader.readConversationDb(dbPath, { includeCalls, includeContext: false });
    if (includeCalls) {
      entry.full = dbRes;
      entry.stepsOnly = null;
    } else {
      entry.stepsOnly = dbRes;
    }

    lruSet(convDbCache, dbPath, entry, MAX_CONV_DB_CACHE_ENTRIES);
    return dbRes;
  }

  const { refreshPricing, maybeRefreshPricing } = remoteSync.createPricingSyncController({
    stateDir,
    pricingTtlMs,
    pricingSyncEnabled,
    fetchTextFn,
    nowFn
  });
  const resolveAvatarDataUrl = remoteSync.createAvatarResolver({
    stateDir,
    fetchUrlFn,
    nowFn
  });

  function getClient(origin) {
    if (!origin) return null;
    const norm = rpcClient.normalizeLoopbackOrigin(origin);
    if (!norm) return null;
    if (!rpcClientsByOrigin.has(norm)) {
      rpcClientsByOrigin.set(norm, createRpcClientFn(norm, { dataDir, authBootstrap: options.authBootstrap }));
    }
    return rpcClientsByOrigin.get(norm);
  }

  function resolveContextLimit(modelInput, contextLimitHint, callLimit = null, usedTokens = 0, executorLimit = null) {
    if (isSaneContextLimit(callLimit, usedTokens)) return Number(callLimit);
    if (isSaneContextLimit(executorLimit, usedTokens)) return Number(executorLimit);
    const fromConfigs = quota.lookupContextLimit(modelInput, cachedClientModelConfigs);
    if (isSaneContextLimit(fromConfigs, usedTokens)) return Number(fromConfigs);
    if (isSaneContextLimit(contextLimitHint, usedTokens)) return Number(contextLimitHint);
    return null;
  }

  function resolveModelMaxLimit(modelInput, contextLimitHint, usedTokens = 0) {
    const fromConfigs = quota.lookupContextLimit(modelInput, cachedClientModelConfigs);
    if (isSaneContextLimit(fromConfigs, usedTokens)) return Number(fromConfigs);
    if (isSaneContextLimit(contextLimitHint, usedTokens)) return Number(contextLimitHint);
    return null;
  }

  async function attachPoolCycleUsage(snap, nowMs, { force = false } = {}) {
    if (!snap || !Array.isArray(snap.pools) || snap.pools.length === 0) return snap;
    const hasActiveCycle = snap.pools.some((p) => Number.isFinite(p?.weeklyCycle?.lastResetAtMs));
    let sessions = [];
    if (hasActiveCycle) {
      try {
        const scan = await ensureUsageScan(force);
        sessions = Array.isArray(scan?.sessions) ? scan.sessions : [];
      } catch {}
    }
    const usageByPool = usage.computePoolCycleUsage(snap.pools, sessions, { nowMs });
    for (const pool of snap.pools) {
      pool.cycleUsage = usageByPool.get(pool.poolKey) || {
        sinceMs: Number.isFinite(pool.weeklyCycle?.lastResetAtMs) ? pool.weeklyCycle.lastResetAtMs : null,
        totalTokens: 0,
        costUsd: null,
        isPriced: false,
        hasUnpriced: false,
        callCount: 0
      };
    }
    return snap;
  }

  async function getQuotaSnapshot({ origin, force = false, manual = false, freshProfile = false, currentModel = null } = {}) {
    maybeRefreshPricing();
    const nowMs = nowFn();
    const normOrigin = rpcClient.normalizeLoopbackOrigin(origin) || '__default__';
    const existing = quotaCacheByOrigin.get(normOrigin);
    const forceCooldownActive = Boolean(
      force && existing && quotaForceCooldownMs > 0 && existing.lastForceAtMs > 0 && nowMs - existing.lastForceAtMs < quotaForceCooldownMs
    );
    const manualTierAllowed = Boolean(manual && (!existing?.lastManualAtMs || nowMs - existing.lastManualAtMs >= 5000));

    if (existing && (forceCooldownActive || (!force && nowMs - existing.fetchedAtMs < quotaTtlMs))) {
      let tierRefreshed = false;
      if (freshProfile || manualTierAllowed) {
        const client = getClient(origin);
        if (client) {
          const tf = await fetchUserAndCodeAssist(client, manualTierAllowed);
          if (tf.userStatusRes) existing.userStatusRes = tf.userStatusRes;
          if (tf.loadCodeAssistRes) existing.loadCodeAssistRes = tf.loadCodeAssistRes;
          if (manualTierAllowed) existing.lastManualAtMs = nowMs;
          tierRefreshed = Boolean(tf.userStatusRes || tf.loadCodeAssistRes);
        }
      }
      const rebuilt = quota.buildQuotaSnapshot({
        quotaSummaryRes: existing.quotaSummaryRes,
        userStatusRes: existing.userStatusRes,
        loadCodeAssistRes: existing.loadCodeAssistRes || null,
        nowMs,
        updatedAtMs: tierRefreshed && manualTierAllowed ? nowMs : existing.fetchedAtMs,
        currentModel
      });
      if (tierRefreshed) {
        if (rebuilt.clientModelConfigs?.length > 0) cachedClientModelConfigs = rebuilt.clientModelConfigs;
        if (rebuilt.profile.profilePictureUrl !== existing.profilePictureUrl || rebuilt.profile.email !== existing.email) {
          try {
            existing.avatarDataUrl = await resolveAvatarDataUrl({ profilePictureUrl: rebuilt.profile.profilePictureUrl });
            existing.profilePictureUrl = rebuilt.profile.profilePictureUrl;
            existing.email = rebuilt.profile.email;
          } catch {}
        }
      }
      rebuilt.profile.avatarDataUrl = existing.avatarDataUrl || null;
      latestProfile = rebuilt.profile;
      await attachPoolCycleUsage(rebuilt, nowMs, { force: false });
      return { ok: true, cached: !(tierRefreshed && manualTierAllowed), throttled: forceCooldownActive, data: rebuilt };
    }

    const client = getClient(origin);
    if (!client) {
      return { ok: false, error: 'Invalid or unavailable local server origin' };
    }

    const [summaryRes, tierFetch] = await Promise.all([
      client.retrieveUserQuotaSummary({ forceRefresh: Boolean(force) }).then(
        (value) => ({ status: 'fulfilled', value }),
        (reason) => ({ status: 'rejected', reason })
      ),
      fetchUserAndCodeAssist(client, Boolean(force))
    ]);

    const quotaSummaryRes = summaryRes.status === 'fulfilled' ? summaryRes.value : null;
    const userStatusRes = tierFetch.userStatusRes ?? existing?.userStatusRes ?? null;
    const loadCodeAssistRes = tierFetch.loadCodeAssistRes ?? null;

    if (!quotaSummaryRes && !tierFetch.userStatusRes && !tierFetch.loadCodeAssistRes) {
      const errMsg = summaryRes.reason?.message || tierFetch.reason?.message || 'Quota RPC failed';
      return { ok: false, error: errMsg };
    }

    const snap = quota.buildQuotaSnapshot({
      quotaSummaryRes,
      userStatusRes,
      loadCodeAssistRes,
      nowMs,
      updatedAtMs: nowMs,
      currentModel
    });

    if (Array.isArray(snap.clientModelConfigs) && snap.clientModelConfigs.length > 0) {
      cachedClientModelConfigs = snap.clientModelConfigs;
    }

    const sameAccount = Boolean(existing && existing.email === snap.profile.email);
    let avatarDataUrl = sameAccount ? existing.avatarDataUrl || null : null;
    try {
      avatarDataUrl = await resolveAvatarDataUrl({
        profilePictureUrl: snap.profile.profilePictureUrl
      });
    } catch {}
    snap.profile.avatarDataUrl = avatarDataUrl;
    latestProfile = snap.profile;

    quotaCacheByOrigin.set(normOrigin, {
      fetchedAtMs: nowMs,
      lastForceAtMs: force ? nowMs : (existing?.lastForceAtMs || 0),
      lastManualAtMs: manual ? nowMs : (existing?.lastManualAtMs || 0),
      quotaSummaryRes,
      userStatusRes,
      loadCodeAssistRes,
      avatarDataUrl,
      email: snap.profile.email,
      profilePictureUrl: snap.profile.profilePictureUrl
    });

    await attachPoolCycleUsage(snap, nowMs, { force });

    return { ok: true, cached: false, data: snap };
  }

  async function loadCallsForConversation(
    origin,
    conversationId,
    { includeMessages = false, preferRemoteRpcOnly = false } = {}
  ) {
    const dbPath = sqliteReader.resolveConversationDbPath(dataDir, conversationId);
    let calls = null;
    let turns = null;
    let checkpointCount = null;
    let lastStepHasError = false;
    let hasActiveStep = false;
    let lastStepCreatedAtMs = null;
    let rpcRunning = false;
    let latestCheckpoint = null;
    let executorMaxContextTokens = null;
    let toolIntervals = [];
    let source = 'rpc';

    const client = getClient(origin);
    if (client) {
      try {
        const res = await client.getCascadeTrajectoryGeneratorMetadata(conversationId, {
          offset: 0,
          includeMessages
        });
        const list = extractChatModelCalls(res?.generatorMetadata);
        if (list.length > 0) calls = list;
      } catch {}
    }

    if (dbPath && !(preferRemoteRpcOnly && calls)) {
      try {
        const dbRes = readConversationDbCached(dbPath, { includeCalls: !calls });
        if (dbRes) {
          turns = dbRes.turns;
          checkpointCount = dbRes.checkpointCount || 0;
          lastStepHasError = dbRes.lastStepHasError;
          hasActiveStep = Boolean(dbRes.hasActiveStep);
          lastStepCreatedAtMs = dbRes.lastStepCreatedAtMs ?? null;
          latestCheckpoint = dbRes.latestCheckpoint || null;
          executorMaxContextTokens = dbRes.executorMaxContextTokens || null;
          toolIntervals = Array.isArray(dbRes.toolIntervals) ? dbRes.toolIntervals : [];
          if (!calls) {
            calls = dbRes.calls;
            source = 'sqlite';
          }
        }
      } catch {}
    }

    if (turns === null && client) {
      try {
        const traj = await client.getCascadeTrajectory(conversationId);
        const steps = traj?.trajectory?.steps;
        turns = countUserTurnsFromSteps(steps);
        checkpointCount = countCheckpointsFromSteps(steps);
        rpcRunning = isTrajectoryRunning(traj);
      } catch {}
    }

    return {
      calls: calls || [],
      turns: turns || 0,
      checkpointCount: checkpointCount || 0,
      lastStepHasError,
      hasActiveStep,
      lastStepCreatedAtMs,
      rpcRunning,
      latestCheckpoint,
      executorMaxContextTokens,
      toolIntervals,
      source
    };
  }

  function buildStatsWithResolvedLimit({
    conversationId,
    title,
    turns,
    checkpointCount,
    latestCheckpoint,
    toolIntervals,
    lastStepCreatedAtMs,
    isRunning,
    calls,
    executorMaxContextTokens,
    contextLimitHint
  }) {
    const stats = session.computeSessionStats({
      conversationId,
      title,
      turns,
      checkpointCount,
      latestCheckpoint,
      toolIntervals,
      fallbackLastCallTimestampMs: lastStepCreatedAtMs,
      isRunning,
      calls,
      contextLimit: null
    });
    const activeModelInput = stats.latestModel || stats.primaryModel;
    const resolvedLimit = resolveContextLimit(
      activeModelInput,
      contextLimitHint,
      stats.waterline?.contextLimit,
      stats.currentContextTokens,
      executorMaxContextTokens
    );
    if (resolvedLimit !== stats.waterline?.contextLimit) {
      stats.waterline = context.computeContextWaterline(stats.currentContextTokens, resolvedLimit, {
        isEstimated: Boolean(stats.waterline?.isEstimated)
      });
    }
    return stats;
  }

  async function getSessionSnapshot({ origin = null, conversationId, contextLimitHint = null } = {}) {
    maybeRefreshPricing();
    if (!conversationId) {
      return { ok: false, error: 'Missing conversationId' };
    }
    const mainDbPath = sqliteReader.resolveConversationDbPath(dataDir, conversationId);
    if (!mainDbPath) {
      return { ok: false, error: 'Invalid conversationId' };
    }

    const summaries = getCachedSummaries();
    const meta = summaries.byId.get(conversationId);
    const mainData = await loadCallsForConversation(origin, conversationId, {
      includeMessages: false,
      preferRemoteRpcOnly: isRemoteWorkspaceUri(meta?.workspaceUri)
    });

    const latestAuthoritativeCm = selectAuthoritativeContextCall(mainData.calls);
    if (mainData.source === 'rpc') {
      if (latestAuthoritativeCm && context.extractHostBreakdown(latestAuthoritativeCm)) {
        let dbFp = '';
        try {
          dbFp = sqliteReader.getDbFingerprint(mainDbPath);
        } catch {}
        lruSet(
          lastRpcContextCallByConv,
          conversationId,
          {
            fingerprint: dbFp,
            callCount: mainData.calls.length,
            chatModel: latestAuthoritativeCm,
            maxGenStepIdx: session.computeMaxGenStepIdx(mainData.calls),
            fallbackCallLimit: findFallbackCallContextLimit(mainData.calls)
          },
          MAX_RPC_CONTEXT_CALL_CACHE
        );
      } else {
        lastRpcContextCallByConv.delete(conversationId);
      }
    }

    const isMetaRunning = Boolean(
      meta &&
      (meta.status === 'CASCADE_RUN_STATUS_RUNNING' || meta.status === 'CASCADE_RUN_STATUS_BUSY') &&
      !meta.killed
    );
    const isStepRunning = Boolean(
      !meta?.killed &&
      mainData.hasActiveStep &&
      (!mainData.lastStepCreatedAtMs || nowFn() - mainData.lastStepCreatedAtMs < 10 * 60 * 1000)
    );
    const isRunning = isMetaRunning || isStepRunning || Boolean(!meta?.killed && mainData.rpcRunning);
    const mainStats = buildStatsWithResolvedLimit({
      conversationId,
      title: meta?.title || conversationId.slice(0, 8),
      turns: mainData.turns,
      checkpointCount: mainData.checkpointCount,
      latestCheckpoint: mainData.latestCheckpoint,
      toolIntervals: mainData.toolIntervals,
      lastStepCreatedAtMs: mainData.lastStepCreatedAtMs,
      isRunning,
      calls: mainData.calls,
      executorMaxContextTokens: mainData.executorMaxContextTokens,
      contextLimitHint
    });
    const activeModelInput = mainStats.latestModel || mainStats.primaryModel;
    const modelMaxLimit = resolveModelMaxLimit(
      activeModelInput,
      contextLimitHint,
      mainStats.currentContextTokens
    );
    mainStats.contextLimits = {
      effective: mainStats.waterline?.contextLimit ?? null,
      compactionLimit: mainData.executorMaxContextTokens || null,
      modelMax: modelMaxLimit
    };

    if (Array.isArray(mainStats.modelContexts)) {
      for (const mc of mainStats.modelContexts) {
        const mcLimit = resolveContextLimit(
          mc.model,
          contextLimitHint,
          mc.waterline?.contextLimit,
          mc.usedTokens,
          mainData.executorMaxContextTokens
        );
        if (mcLimit !== mc.waterline?.contextLimit) {
          mc.waterline = context.computeContextWaterline(mc.usedTokens, mcLimit, {
            isEstimated: Boolean(mc.waterline?.isEstimated)
          });
        }
      }
    }

    const isSubagentConv = meta?.kind === 'subagent';
    const swarmMembers = isSubagentConv ? new Map() : sqliteReader.readSwarmMembers(dataDir, conversationId);
    const children = isSubagentConv ? [] : summaries.childrenByRoot.get(conversationId) || [];
    const childStatsList = [];
    for (const childMeta of children) {
      const childId = childMeta.conversationId;
      const dbPath = sqliteReader.resolveConversationDbPath(dataDir, childId);
      const swarmInfo = swarmMembers.get(childId) || null;
      const swarmRole = swarmInfo?.role || '';
      const normChildStatus = session.normalizeSubagentStatus({
        status: childMeta.status,
        killed: childMeta.killed
      });

      let childFingerprint = '';
      if (dbPath) {
        try {
          childFingerprint = sqliteReader.getDbFingerprint(dbPath);
        } catch {}
      }
      const cacheKey = `${childId}|${childFingerprint}|${childMeta.status}|${childMeta.killed ? 1 : 0}|${contextLimitHint || ''}`;
      if (normChildStatus !== 'Running' && childStatsCache.has(cacheKey)) {
        const cachedChild = lruGet(childStatsCache, cacheKey);
        childStatsList.push(
          swarmRole && cachedChild.swarmRole !== swarmRole
            ? { ...cachedChild, swarmRole }
            : cachedChild
        );
        continue;
      }

      let childData = null;
      if (dbPath && normChildStatus === 'Running' && origin) {
        childData = await loadCallsForConversation(origin, childId, { includeMessages: false });
      } else if (dbPath) {
        try {
          childData = readConversationDbCached(dbPath, { includeCalls: true });
        } catch {}
      }

      const childLastErr = Boolean(childData?.lastStepHasError);
      const childStats = buildStatsWithResolvedLimit({
        conversationId: childId,
        title: childMeta.title,
        turns: childData?.turns || 0,
        checkpointCount: childData?.checkpointCount || 0,
        latestCheckpoint: childData?.latestCheckpoint || null,
        toolIntervals: Array.isArray(childData?.toolIntervals) ? childData.toolIntervals : [],
        lastStepCreatedAtMs: childData?.lastStepCreatedAtMs ?? null,
        isRunning: normChildStatus === 'Running',
        calls: childData?.calls || [],
        executorMaxContextTokens: childData?.executorMaxContextTokens || null,
        contextLimitHint
      });

      const finalNormStatus = session.normalizeSubagentStatus({
        status: childMeta.status,
        killed: childMeta.killed,
        lastStepHasError: childLastErr
      });
      const childEntry = {
        ...childStats,
        kind: childMeta.kind,
        swarmRole,
        status: childMeta.status,
        killed: childMeta.killed,
        lastStepHasError: childLastErr,
        normalizedStatus: finalNormStatus
      };
      if (finalNormStatus !== 'Running' && childFingerprint) {
        lruSet(childStatsCache, cacheKey, childEntry, MAX_CHILD_STATS_CACHE);
      }
      childStatsList.push(childEntry);
    }

    const combined = session.combineSessionWithSubagents(mainStats, childStatsList);
    return {
      ok: true,
      conversationId,
      source: mainData.source,
      data: combined
    };
  }

  async function getTokenBaseChildrenCached(origin, client, workspaceUris = []) {
    if (!client || typeof client.getTokenBase !== 'function') return null;
    const normOrigin = rpcClient.normalizeLoopbackOrigin(origin) || '__default__';
    const wsList = Array.isArray(workspaceUris) ? workspaceUris.filter(Boolean) : [];
    const cacheKey = `${normOrigin}|${wsList.join(',')}`;
    const nowMs = nowFn();
    const cached = lruGet(tokenBaseCacheByOrigin, cacheKey);
    if (cached) {
      if (cached.children && nowMs - cached.fetchedAtMs < TOKEN_BASE_TTL_MS) return cached.children;
      if (!cached.children && nowMs - cached.failedAtMs < TOKEN_BASE_RETRY_MS) return null;
    }
    try {
      const res = await client.getTokenBase(wsList.length > 0 ? { workspaceUris: wsList } : undefined);
      const children = context.extractTokenBaseChildren(res);
      lruSet(tokenBaseCacheByOrigin, cacheKey, { children, fetchedAtMs: nowMs, failedAtMs: children ? 0 : nowMs }, 32);
      return children;
    } catch {
      lruSet(tokenBaseCacheByOrigin, cacheKey, { children: cached?.children || null, fetchedAtMs: cached?.fetchedAtMs || 0, failedAtMs: nowMs }, 32);
      return cached?.children || null;
    }
  }

  async function getStreamHostContextCached(client, conversationId, dbFingerprint) {
    if (!client || typeof client.streamContextWindowUsage !== 'function') return null;
    const nowMs = nowFn();
    const cached = streamHostContextCache.get(conversationId);
    if (
      cached &&
      cached.fingerprint === dbFingerprint &&
      nowMs - cached.fetchedAtMs < STREAM_HOST_CONTEXT_TTL_MS
    ) {
      return cached.usage;
    }
    const failedAt = streamHostContextFailedAt.get(conversationId) || 0;
    if (!cached && nowMs - failedAt < STREAM_HOST_CONTEXT_TTL_MS) {
      return null;
    }
    try {
      const usage = await client.streamContextWindowUsage(conversationId);
      if (usage && countHostBreakdownCategories(usage) > 0) {
        lruSet(
          streamHostContextCache,
          conversationId,
          { fingerprint: dbFingerprint, fetchedAtMs: nowMs, usage },
          MAX_STREAM_HOST_CONTEXT_CACHE
        );
        streamHostContextFailedAt.delete(conversationId);
        return usage;
      }
      streamHostContextFailedAt.set(conversationId, nowMs);
      return cached?.usage || null;
    } catch {
      streamHostContextFailedAt.set(conversationId, nowMs);
      return cached?.usage || null;
    }
  }

  async function getContextBreakdown({ origin = null, conversationId, contextLimitHint = null } = {}) {
    if (!conversationId) {
      return { ok: false, error: 'Missing conversationId' };
    }
    const dbPath = sqliteReader.resolveConversationDbPath(dataDir, conversationId);
    if (!dbPath) {
      return { ok: false, error: 'Invalid conversationId' };
    }

    let dbFingerprint = '';
    const dbExists = fs.existsSync(dbPath);
    if (dbExists) {
      try {
        dbFingerprint = sqliteReader.getDbFingerprint(dbPath);
      } catch {}
    }

    let chatModel = null;
    let rpcList = [];
    let source = 'rpc';
    let cachedRpcMaxGenStepIdx = -1;
    let cachedRpcFallbackLimit = null;
    const client = getClient(origin);
    const cachedRpc = lastRpcContextCallByConv.get(conversationId);
    if (client && cachedRpc && (!dbExists || (dbFingerprint && cachedRpc.fingerprint === dbFingerprint))) {
      chatModel = cachedRpc.chatModel;
      if (Number.isInteger(cachedRpc.maxGenStepIdx)) {
        cachedRpcMaxGenStepIdx = cachedRpc.maxGenStepIdx;
      }
      cachedRpcFallbackLimit = cachedRpc.fallbackCallLimit ?? null;
    }

    if (!chatModel && client) {
      try {
        const res = await client.getCascadeTrajectoryGeneratorMetadata(conversationId, {
          offset: 0,
          includeMessages: true
        });
        rpcList = Array.isArray(res?.generatorMetadata) ? res.generatorMetadata : [];
        chatModel = selectAuthoritativeContextCall(rpcList);
      } catch {}
    }

    let dbDetail = null;
    let sectionDetails = null;
    let hostCatCount = countHostBreakdownCategories(context.extractHostBreakdown(chatModel));
    let hostChildCount = countHostBreakdownChildren(context.extractHostBreakdown(chatModel));
    const hasModelConfigLimits = cachedClientModelConfigs.length > 0 ? 1 : 0;
    const ctxCacheKey = `${conversationId}|${dbFingerprint}|${contextLimitHint || ''}|${hasModelConfigLimits}`;
    if (dbExists) {
      const needContextFromDb = !chatModel || !hasContextSectionsOrTools(chatModel);
      if (!needContextFromDb) {
        try {
          // 1) Fast ~1.5ms tail supplement read for promptSections drilldowns & exact breakdown children
          const supKey = `${dbPath}|${dbFingerprint}`;
          let supplement = dbFingerprint ? lruGet(contextSupplementCache, supKey) : null;
          if (supplement === undefined || supplement === null) {
            supplement = sqliteReader.readLatestContextSupplement(dbPath, { limit: 5 }) || false;
            if (dbFingerprint) {
              lruSet(contextSupplementCache, supKey, supplement, MAX_CONTEXT_DB_CACHE);
            }
          }
          if (supplement) {
            sectionDetails = supplement.sectionDetails || null;
            if (supplement.contextBreakdown) {
              const targetPromptTokens = getChatModelUsageTokens(chatModel).promptTokens;
              if (targetPromptTokens <= 0 || supplement.promptTokens === targetPromptTokens) {
                const supCatCount = countHostBreakdownCategories(supplement.contextBreakdown);
                const supChildCount = countHostBreakdownChildren(supplement.contextBreakdown);
                if (supCatCount > hostCatCount || (supCatCount === hostCatCount && supChildCount > hostChildCount)) {
                  chatModel = { ...chatModel, contextBreakdown: supplement.contextBreakdown };
                  hostCatCount = supCatCount;
                  hostChildCount = supChildCount;
                }
              }
            }
          }

          // 2) Lightweight steps/checkpoint metadata (only loading full calls if hostCatCount is still coarse)
          dbDetail = readConversationDbCached(dbPath, { includeCalls: hostCatCount <= 3 });
          if (hostCatCount <= 3 && Array.isArray(dbDetail?.calls)) {
            const targetPromptTokens = getChatModelUsageTokens(chatModel).promptTokens;
            for (let i = dbDetail.calls.length - 1; i >= 0; i--) {
              const dbCall = dbDetail.calls[i];
              const dbUsage = getChatModelUsageTokens(dbCall);
              if (dbUsage.totalTokens <= 0) continue;
              if (targetPromptTokens <= 0 || dbUsage.promptTokens === targetPromptTokens) {
                const dbBd = dbCall?.contextBreakdown;
                const dbCatCount = countHostBreakdownCategories(dbBd);
                if (dbCatCount > hostCatCount) {
                  chatModel = { ...chatModel, contextBreakdown: dbBd };
                  hostCatCount = dbCatCount;
                }
              }
              break;
            }
          }
        } catch {}
      } else {
        if (dbFingerprint && contextDbCache.has(ctxCacheKey)) {
          return lruGet(contextDbCache, ctxCacheKey);
        }
        try {
          dbDetail = sqliteReader.readConversationDb(dbPath, {
            includeCalls: true,
            includeContext: true
          });
          if (dbDetail.contextChatModel) {
            const rpcUsage = getChatModelUsageTokens(chatModel);
            const dbUsage = getChatModelUsageTokens(dbDetail.contextChatModel);
            chatModel =
              chatModel && rpcUsage.promptTokens > 0 && dbUsage.promptTokens === 0
                ? sqliteReader.mergeContextCallUsage(dbDetail.contextChatModel, chatModel)
                : dbDetail.contextChatModel;
            source = 'sqlite';
            hostCatCount = countHostBreakdownCategories(context.extractHostBreakdown(chatModel));
          }
        } catch {}
      }
    }

    // Lazily enrich with StreamAgentStateUpdates (authoritative 8-category host tokenGroups)
    // and GetTokenBase (per-rule/skill/subagent/MCP drilldown tooltips) on demand.
    let tokenBaseChildren = null;
    if (client) {
      const needStreamHost = hostCatCount <= 3;
      const wsUris = resolveSummaryWorkspaceUris(getCachedSummaries(), conversationId);
      const [streamRes, tokenBaseRes] = await Promise.all([
        needStreamHost ? getStreamHostContextCached(client, conversationId, dbFingerprint) : Promise.resolve(null),
        getTokenBaseChildrenCached(origin, client, wsUris)
      ]);
      tokenBaseChildren = tokenBaseRes;
      if (streamRes) {
        const streamCatCount = countHostBreakdownCategories(streamRes);
        if (streamCatCount > hostCatCount) {
          const existingLimit = extractMaxContextTokens(chatModel);
          chatModel = {
            ...(chatModel || {}),
            contextBreakdown: streamRes,
            maxContextTokens: existingLimit ?? streamRes.maxContextTokens ?? null
          };
          hostCatCount = streamCatCount;
        }
      }
    }

    if (!chatModel) {
      return { ok: false, error: 'Context metadata unavailable for this session' };
    }

    let maxGenStepIdx = Math.max(
      cachedRpcMaxGenStepIdx,
      session.computeMaxGenStepIdx(dbDetail?.calls),
      session.computeMaxGenStepIdx(rpcList)
    );
    let latestCp = dbDetail?.latestCheckpoint || null;
    // Safety guard: never evaluate postCompact with an empty call list when stepsOnly cache was hit.
    if (
      dbExists &&
      latestCp &&
      Number(latestCp.tokens) > 0 &&
      Number.isInteger(latestCp.idx) &&
      latestCp.idx > maxGenStepIdx &&
      !dbDetail?.calls?.length &&
      !rpcList.length &&
      cachedRpcMaxGenStepIdx < 0
    ) {
      try {
        const upgradedDb = readConversationDbCached(dbPath, { includeCalls: true });
        if (upgradedDb) {
          dbDetail = upgradedDb;
          latestCp = dbDetail.latestCheckpoint || latestCp;
          maxGenStepIdx = Math.max(maxGenStepIdx, session.computeMaxGenStepIdx(dbDetail.calls));
        }
      } catch {}
    }

    const postCompact =
      latestCp && Number(latestCp.tokens) > 0 && Number.isInteger(latestCp.idx) && latestCp.idx > maxGenStepIdx
        ? latestCp
        : null;

    const compactionLimit = dbDetail?.executorMaxContextTokens || null;
    const chatModelIdentity = session.normalizeCall(chatModel)?.modelInput || chatModel;
    const callLimit =
      extractMaxContextTokens(chatModel) ??
      cachedRpcFallbackLimit ??
      findFallbackCallContextLimit(dbDetail?.calls?.length ? dbDetail.calls : rpcList);
    const prelim = context.computeContextBreakdown(chatModel, {
      contextLimit: null,
      compactionLimit,
      modelMaxLimit: null,
      postCompact,
      tokenBaseChildren,
      sectionDetails
    });
    const limit = resolveContextLimit(
      chatModelIdentity,
      contextLimitHint,
      callLimit,
      prelim.exactPromptTokens,
      compactionLimit
    );
    const modelMaxLimit = resolveModelMaxLimit(
      chatModelIdentity,
      contextLimitHint,
      prelim.exactPromptTokens
    );
    const finalData =
      limit !== prelim.waterline.contextLimit || modelMaxLimit !== prelim.modelMaxLimit
        ? context.computeContextBreakdown(chatModel, {
            contextLimit: limit,
            compactionLimit,
            modelMaxLimit,
            postCompact,
            tokenBaseChildren,
            sectionDetails
          })
        : prelim;

    const response = {
      ok: true,
      conversationId,
      source,
      data: finalData
    };
    if (source === 'sqlite' && dbFingerprint) {
      lruSet(contextDbCache, ctxCacheKey, response, MAX_CONTEXT_DB_CACHE);
    }
    return response;
  }

  function clearUsageCacheFlushTimer() {
    if (usageCacheFlushTimer !== null) {
      clearTimeout(usageCacheFlushTimer);
      usageCacheFlushTimer = null;
    }
  }

  function hasPendingUsageDeltas() {
    return pendingUsageUpserts.size > 0 || pendingUsageDeletes.size > 0;
  }

  function mergePendingUsageDeltas(upserts = [], deletes = []) {
    for (let i = 0; i < deletes.length; i++) {
      const id = deletes[i];
      if (!id) continue;
      pendingUsageUpserts.delete(id);
      pendingUsageDeletes.add(id);
    }
    for (let i = 0; i < upserts.length; i++) {
      const id = upserts[i];
      if (!id) continue;
      pendingUsageDeletes.delete(id);
      pendingUsageUpserts.add(id);
    }
  }

  function flushUsageCacheSync() {
    clearUsageCacheFlushTimer();
    if (!usageMemoryCache) return { written: 0, deleted: 0 };
    if (!hasPendingUsageDeltas() && usageCacheInitializedOnDisk) {
      return { written: 0, deleted: 0 };
    }

    const upserts = Array.from(pendingUsageUpserts);
    const deletes = Array.from(pendingUsageDeletes);
    pendingUsageUpserts.clear();
    pendingUsageDeletes.clear();

    try {
      const res = usageCache.applyUsageCacheDelta(usageCachePath, usageMemoryCache, {
        upserts,
        deletes,
        nowMs: nowFn()
      });
      usageCacheInitializedOnDisk = true;
      usageCacheNeedsImmediateRetry = false;
      return res;
    } catch (err) {
      for (let i = 0; i < deletes.length; i++) {
        const id = deletes[i];
        if (!pendingUsageUpserts.has(id)) pendingUsageDeletes.add(id);
      }
      for (let i = 0; i < upserts.length; i++) {
        const id = upserts[i];
        if (!pendingUsageDeletes.has(id)) pendingUsageUpserts.add(id);
      }
      usageCacheNeedsImmediateRetry = true;
      throw err;
    }
  }

  function flushUsageCache() {
    clearUsageCacheFlushTimer();
    usagePersistChain = usagePersistChain
      .catch(() => {})
      .then(() => flushUsageCacheSync());
    return usagePersistChain;
  }

  function scheduleUsageCacheFlush() {
    if (!hasPendingUsageDeltas() && usageCacheInitializedOnDisk) return;
    if (usagePersistDebounceMs <= 0) {
      void flushUsageCache().catch(() => {});
      return;
    }
    if (usageCacheFlushTimer !== null) return;
    usageCacheFlushTimer = setTimeout(() => {
      usageCacheFlushTimer = null;
      void flushUsageCache().catch(() => {});
    }, usagePersistDebounceMs);
    usageCacheFlushTimer.unref?.();
  }

  function dispose() {
    try {
      flushUsageCacheSync();
    } catch {}
  }

  async function ensureUsageScan(force = false) {
    const nowMs = nowFn();
    if (!force && usageScanCache && nowMs - usageScanCache.scannedAtMs < usageScanThrottleMs) {
      return usageScanCache.scan;
    }
    if (usageScanInFlight) {
      return usageScanInFlight;
    }
    usageScanInFlight = (async () => {
      if (!usageMemoryCache) {
        const loaded = usageCache.loadUsageCacheDb(usageCachePath);
        usageMemoryCache = { version: loaded.version, entries: loaded.entries };
        usageCacheInitializedOnDisk = Boolean(loaded.existsOnDisk);
      }
      const summaries = getCachedSummaries();
      const scan = await sqliteReader.scanConversationsIncrementalAsync({
        dataDir,
        cachePath: null,
        summaries,
        cache: usageMemoryCache,
        persist: false
      });
      if (scan.dirtyUpserts?.length || scan.dirtyDeletes?.length) {
        mergePendingUsageDeltas(scan.dirtyUpserts, scan.dirtyDeletes);
      }
      if (hasPendingUsageDeltas()) {
        const shouldFlushNow =
          !usageCacheInitializedOnDisk ||
          usageCacheNeedsImmediateRetry ||
          usagePersistDebounceMs <= 0;
        if (shouldFlushNow) {
          try {
            await flushUsageCache();
          } catch {}
        } else {
          scheduleUsageCacheFlush();
        }
      }
      usageScanCache = { scannedAtMs: nowFn(), scan };
      return scan;
    })().finally(() => {
      usageScanInFlight = null;
    });
    return usageScanInFlight;
  }

  async function getUsageReport({ origin = null, period = '7D', selectedDateKey = null, force = false } = {}) {
    maybeRefreshPricing();
    if (origin && (force || !latestProfile)) {
      try {
        await getQuotaSnapshot({ origin, force: false, freshProfile: true });
      } catch {}
    }
    const scan = await ensureUsageScan(force);
    const report = usage.computeUsageReport(scan.sessions, {
      period,
      nowMs: nowFn(),
      selectedDateKey
    });
    return {
      ok: true,
      data: report,
      profile: latestProfile,
      scanStats: scan.stats
    };
  }

  async function getTodayUsageSummary({ force = false } = {}) {
    const scan = await ensureUsageScan(force);
    const report = usage.computeUsageReport(scan.sessions, {
      period: '7D',
      nowMs: nowFn()
    });
    return {
      ok: true,
      data: report.today
    };
  }

  return {
    getQuotaSnapshot,
    getSessionSnapshot,
    getContextBreakdown,
    getUsageReport,
    getTodayUsageSummary,
    resolveAvatarDataUrl,
    refreshPricing,
    flushUsageCache,
    flushUsageCacheSync,
    dispose
  };
}

module.exports = {
  DEFAULT_STATE_DIR,
  httpsGetLimited: remoteSync.httpsGetLimited,
  createCollector
};
