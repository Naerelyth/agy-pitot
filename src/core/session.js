'use strict';

const {
  toNonNegInt,
  decodeSecondsNanosObject,
  toLocalDateKey,
  extractMaxContextTokens
} = require('./primitives');
const { resolveModelIdentity, calculateSessionCost } = require('./pricing');
const {
  computeContextWaterline,
  computePostCompactContextTokens,
  extractHostBreakdown
} = require('./context');

function parseDurationMsInput(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value === 'string') {
    const m = value.trim().match(/^([\d.]+)\s*s$/i);
    if (!m) return null;
    const sec = Number(m[1]);
    return Number.isFinite(sec) && sec >= 0 ? sec * 1000 : null;
  }
  if (typeof value === 'object') {
    const ms = decodeSecondsNanosObject(value);
    return ms !== null && ms >= 0 ? ms : null;
  }
  return null;
}

function parseTimestampMsInput(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const s = value.trim();
    if (!s) return null;
    const num = Number(s);
    if (Number.isFinite(num) && num > 0) return num;
    const parsed = Date.parse(s);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  if (typeof value === 'object') {
    const ms = decodeSecondsNanosObject(value);
    return ms !== null && ms > 0 ? ms : null;
  }
  return null;
}

function normalizeTruncationReason(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    return value === 2 ? 'TRUNCATION_REASON_MAX_TOKEN_LIMIT' : `TRUNCATION_REASON_${Math.floor(value)}`;
  }
  const s = String(value).trim();
  if (!s || s === '0' || s === 'TRUNCATION_REASON_UNSPECIFIED') return null;
  return s;
}

function extractChatStartInfo(cm, raw) {
  const csm =
    cm?.chatStartMetadata ||
    cm?.chat_start_metadata ||
    raw?.chatStartMetadata ||
    raw?.chat_start_metadata ||
    null;
  const cwm = csm?.contextWindowMetadata || csm?.context_window_metadata || null;

  const rawStart = csm?.startStepIndex ?? csm?.start_step_index ?? cm?.startStepIndex ?? raw?.startStepIndex;
  const startNum = Number(rawStart);
  const startStepIndex =
    rawStart !== undefined && rawStart !== null && rawStart !== '' && Number.isFinite(startNum) && startNum >= 0
      ? Math.floor(startNum)
      : null;

  const rawCp = csm?.checkpointIndex ?? csm?.checkpoint_index ?? cm?.checkpointIndex ?? raw?.checkpointIndex;
  const cpNum = Number(rawCp);
  const checkpointIndex =
    rawCp !== undefined && rawCp !== null && rawCp !== '' && Number.isFinite(cpNum)
      ? Math.trunc(cpNum)
      : null;

  const truncationReason = normalizeTruncationReason(
    cwm?.truncationReason ?? cwm?.truncation_reason ?? cm?.truncationReason ?? raw?.truncationReason
  );

  return { startStepIndex, checkpointIndex, truncationReason };
}

function hasAmbiguousRetryInfos(cm, raw, finalOutputTokens) {
  if (cm?.hasAmbiguousRetryTiming === true || raw?.hasAmbiguousRetryTiming === true) {
    return true;
  }
  const infos = cm?.retryInfos || cm?.retry_infos || raw?.retryInfos || raw?.retry_infos;
  if (!Array.isArray(infos) || infos.length <= 1) return false;
  for (const item of infos) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.error === 'string' && item.error.trim().length > 0) return true;
    const u = item.usage && typeof item.usage === 'object' ? item.usage : null;
    const retryOut = u ? toNonNegInt(u.outputTokens ?? u.output_tokens) : 0;
    if (retryOut !== finalOutputTokens) return true;
  }
  return false;
}

function normalizeCall(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cm = raw.chatModel && typeof raw.chatModel === 'object' ? raw.chatModel : raw;
  const usage = cm.usage && typeof cm.usage === 'object' ? cm.usage : cm;

  const inputTokens = toNonNegInt(usage.inputTokens ?? usage.input_tokens);
  const outputTokens = toNonNegInt(usage.outputTokens ?? usage.output_tokens);
  const cacheReadTokens = toNonNegInt(usage.cacheReadTokens ?? usage.cache_read_tokens);
  const cacheWriteTokens = toNonNegInt(usage.cacheWriteTokens ?? usage.cache_write_tokens);
  const thinkingOutputTokens = toNonNegInt(usage.thinkingOutputTokens ?? usage.thinking_output_tokens);
  const responseOutputTokens = toNonNegInt(usage.responseOutputTokens ?? usage.response_output_tokens);

  const responseId = String(usage.responseId ?? usage.response_id ?? raw.responseId ?? '').trim();
  const messageId = String(
    usage.messageId ??
      usage.message_id ??
      usage.providerAssignedMessageId ??
      usage.provider_assigned_message_id ??
      raw.messageId ??
      ''
  ).trim();
  const rawDedupKey = responseId || messageId;
  const dedupKey = rawDedupKey.length >= 4 ? rawDedupKey : '';
  const hasAmbiguousRetryTiming = hasAmbiguousRetryInfos(cm, raw, outputTokens);

  const ttftMs = parseDurationMsInput(cm.ttftMs ?? cm.timeToFirstToken ?? cm.time_to_first_token);
  const streamingMs = parseDurationMsInput(cm.streamingMs ?? cm.streamingDuration ?? cm.streaming_duration);

  const csm =
    cm?.chatStartMetadata ||
    cm?.chat_start_metadata ||
    raw?.chatStartMetadata ||
    raw?.chat_start_metadata ||
    null;
  const timestampMs =
    parseTimestampMsInput(raw.timestampMs) ??
    parseTimestampMsInput(csm?.createdAt ?? csm?.created_at) ??
    parseTimestampMsInput(cm.createdAt ?? cm.created_at ?? raw.createdAt ?? raw.created_at);
  const dateKey = raw.dateKey || (timestampMs !== null ? toLocalDateKey(timestampMs) : null);
  const chatStart = extractChatStartInfo(cm, raw);

  const rawStepIndices = Array.isArray(raw.stepIndices)
    ? raw.stepIndices
    : Array.isArray(raw.step_indices)
      ? raw.step_indices
      : [];
  const stepIndices = rawStepIndices
    .filter((n) => n !== undefined && n !== null && n !== '')
    .map((n) => Number(n))
    .filter((n) => Number.isInteger(n) && n >= 0);
  const rawExecModel =
    raw.executionModelEnum ??
    cm.executionModelEnum ??
    raw.cascadePlannerConfig?.planExecuteConfig?.executionModelEnum ??
    null;
  const executionModelEnum =
    Number.isFinite(Number(rawExecModel)) && Number(rawExecModel) > 0 ? Number(rawExecModel) : null;
  const modelNum = cm.modelNum ?? raw.modelNum ?? (typeof cm.model === 'number' ? cm.model : null);
  let role = raw.role === 'execution' || raw.role === 'planner' ? raw.role : null;
  if (!role && executionModelEnum !== null && Number.isFinite(Number(modelNum))) {
    role = Number(modelNum) === executionModelEnum ? 'execution' : 'planner';
  }
  const contextBreakdown = extractHostBreakdown(cm, raw);

  return {
    timestampMs,
    dateKey,
    stepIndices,
    dedupKey,
    hasAmbiguousRetryTiming,
    modelInput: {
      modelDisplayName: cm.modelDisplayName ?? cm.model_display_name ?? raw.modelDisplayName ?? '',
      responseModel: cm.responseModel ?? cm.response_model ?? raw.responseModel ?? '',
      modelEnum: cm.modelEnum ?? cm.model_enum ?? raw.modelEnum ?? '',
      modelNum,
      model: typeof cm.model === 'string' ? cm.model : (typeof raw.model === 'string' ? raw.model : '')
    },
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    thinkingOutputTokens,
    responseOutputTokens,
    totalTokens: inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens,
    ttftMs,
    streamingMs,
    maxContextTokens: extractMaxContextTokens(cm, raw),
    startStepIndex: chatStart.startStepIndex,
    checkpointIndex: chatStart.checkpointIndex,
    truncationReason: chatStart.truncationReason,
    executionModelEnum,
    role,
    contextBreakdown
  };
}

function deduplicateValidCalls(calls = []) {
  const out = [];
  const indexByKey = new Map();
  for (const call of calls) {
    if (!call.dedupKey) {
      out.push(call);
      continue;
    }
    const prevIdx = indexByKey.get(call.dedupKey);
    if (prevIdx === undefined) {
      indexByKey.set(call.dedupKey, out.length);
      out.push(call);
      continue;
    }
    const prev = out[prevIdx];
    out[prevIdx] = {
      ...prev,
      ...(call.totalTokens >= prev.totalTokens ? call : {}),
      contextBreakdown: call.contextBreakdown || prev.contextBreakdown,
      maxContextTokens: call.maxContextTokens || prev.maxContextTokens,
      timestampMs: call.timestampMs ?? prev.timestampMs,
      ttftMs: call.ttftMs ?? prev.ttftMs,
      streamingMs: call.streamingMs ?? prev.streamingMs
    };
  }
  return out;
}

function resolveStreamingDecodeTokens(call) {
  if (call.responseOutputTokens > 0) return call.responseOutputTokens;
  if (call.thinkingOutputTokens > 0 && call.thinkingOutputTokens >= call.outputTokens) return 0;
  if (
    call.thinkingOutputTokens > 0 &&
    call.ttftMs !== null &&
    call.streamingMs !== null &&
    call.ttftMs >= 2000 &&
    call.ttftMs >= call.streamingMs * 2
  ) {
    return Math.max(0, call.outputTokens - call.thinkingOutputTokens);
  }
  return call.outputTokens;
}

function computeMaxGenStepIdx(calls = []) {
  let maxGenStepIdx = -1;
  for (const item of Array.isArray(calls) ? calls : []) {
    if (!item || typeof item !== 'object') continue;
    const cm = item.chatModel && typeof item.chatModel === 'object' ? item.chatModel : item;
    const csm =
      cm.chatStartMetadata ||
      cm.chat_start_metadata ||
      item.chatStartMetadata ||
      item.chat_start_metadata ||
      null;
    const rawStart =
      csm?.startStepIndex ??
      csm?.start_step_index ??
      cm.startStepIndex ??
      item.startStepIndex;
    if (rawStart !== undefined && rawStart !== null && rawStart !== '') {
      const startNum = Number(rawStart);
      if (Number.isInteger(startNum) && startNum > maxGenStepIdx) {
        maxGenStepIdx = startNum;
      }
    }
    const rawSteps = Array.isArray(item.stepIndices)
      ? item.stepIndices
      : Array.isArray(item.step_indices)
        ? item.step_indices
        : [];
    for (const rawSi of rawSteps) {
      if (rawSi === undefined || rawSi === null || rawSi === '') continue;
      const si = Number(rawSi);
      if (Number.isInteger(si) && si > maxGenStepIdx) {
        maxGenStepIdx = si;
      }
    }
  }
  return maxGenStepIdx;
}

function isValidCall(call) {
  return Boolean(call && call.totalTokens > 0);
}

function hasModelHint(modelInput) {
  if (!modelInput) return false;
  return Boolean(
    modelInput.modelDisplayName ||
      modelInput.responseModel ||
      modelInput.modelEnum ||
      modelInput.model ||
      Number.isFinite(Number(modelInput.modelNum))
  );
}

function pickFirstValidModelFromNormalized(normalized = []) {
  const firstValid = normalized.find((c) => isValidCall(c) && hasModelHint(c.modelInput));
  if (firstValid) return resolveModelIdentity(firstValid.modelInput);
  const firstAny = normalized.find((c) => hasModelHint(c.modelInput));
  if (firstAny) return resolveModelIdentity(firstAny.modelInput);
  return resolveModelIdentity(null);
}

function pickFirstValidModel(calls = []) {
  let firstAnyModelInput = null;
  for (const raw of Array.isArray(calls) ? calls : []) {
    const c = normalizeCall(raw);
    if (!c || !hasModelHint(c.modelInput)) continue;
    if (isValidCall(c)) return resolveModelIdentity(c.modelInput);
    if (!firstAnyModelInput) firstAnyModelInput = c.modelInput;
  }
  return resolveModelIdentity(firstAnyModelInput);
}

function shortModelName(label = '') {
  const clean = String(label || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Unknown';
  if (/orchestrator/i.test(clean)) {
    return clean.replace(/^gemini[-\s]*pro[-\s]*/i, '').trim() || 'Orchestrator';
  }
  const g4 = clean.match(/^gemini[\s-]+4[\s-]+([a-z0-9]+)/i);
  if (g4) {
    return g4[1].charAt(0).toUpperCase() + g4[1].slice(1).toLowerCase();
  }
  const gVer = clean.match(/^gemini[\s-]+(\d+(?:\.\d+)?)[\s-]+(pro|flash)/i);
  if (gVer) {
    return `${gVer[1]} ${gVer[2].charAt(0).toUpperCase()}${gVer[2].slice(1).toLowerCase()}`;
  }
  const claude = clean.match(/claude[\s-]+(opus|sonnet|haiku)(?:[\s-]+([\d.]+))?/i);
  if (claude) {
    const family = claude[1].charAt(0).toUpperCase() + claude[1].slice(1).toLowerCase();
    return claude[2] ? `${family} ${claude[2]}` : family;
  }
  if (/^gpt[-\s]/i.test(clean)) {
    return clean.replace(/^gpt[-\s]+oss[-\s]+/i, 'GPT-OSS ').replace(/^gpt[-\s]+/i, 'GPT-').toUpperCase();
  }
  return clean.replace(/-(?:high|xhigh|medium|low|trial|n)$/i, '');
}

function median(values) {
  if (!Array.isArray(values) || !values.length) return null;
  const sorted = values
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function mergeIntervalsMs(intervals = []) {
  if (!Array.isArray(intervals) || !intervals.length) return null;
  const valid = [];
  for (const item of intervals) {
    if (!item) continue;
    const start = Number(Array.isArray(item) ? item[0] : item.start);
    const end = Number(Array.isArray(item) ? item[1] : item.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    if (end - start >= 3600000) continue;
    valid.push([start, end]);
  }
  if (!valid.length) return null;
  valid.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let total = 0;
  let curStart = valid[0][0];
  let curEnd = valid[0][1];
  for (let i = 1; i < valid.length; i++) {
    const [s, e] = valid[i];
    if (s <= curEnd) {
      if (e > curEnd) curEnd = e;
    } else {
      total += curEnd - curStart;
      curStart = s;
      curEnd = e;
    }
  }
  total += curEnd - curStart;
  return total;
}

function normalizeSubagentStatus(summary = {}) {
  const status = String(summary.status || '').toUpperCase();
  const killed = Boolean(summary.killed);
  const hasError = Boolean(summary.lastStepHasError || summary.hasErrorStep);

  if (status === 'CASCADE_RUN_STATUS_RUNNING' && !killed) return 'Running';
  if (
    status === 'CASCADE_RUN_STATUS_ERROR' ||
    status === 'CASCADE_RUN_STATUS_FAILED' ||
    (hasError && status !== 'CASCADE_RUN_STATUS_RUNNING')
  ) {
    return 'Error';
  }
  return 'Done';
}

function computeRoleCompaction(roleCalls = [], { strictDropForStartStep = false } = {}) {
  let prevPromptTokens = null;
  let maxStartStep = 0;
  const seenStartSteps = new Set();
  let maxCheckpointIdx = -1;
  let prevTruncated = false;
  let truncationRuns = 0;
  let realCompactions = 0;
  const events = [];

  for (const call of Array.isArray(roleCalls) ? roleCalls : []) {
    const promptTokens = (call.inputTokens || 0) + (call.cacheReadTokens || 0);
    const startStep =
      Number.isInteger(call.startStepIndex) && call.startStepIndex > 0 ? call.startStepIndex : 0;
    const cpIdx =
      Number.isInteger(call.checkpointIndex) && call.checkpointIndex >= 0 ? call.checkpointIndex : null;
    const hasTrunc = Boolean(call.truncationReason);

    const cpAdvanced = cpIdx !== null && cpIdx > maxCheckpointIdx;
    if (cpAdvanced) {
      maxCheckpointIdx = cpIdx;
    }

    const truncRising = hasTrunc && !prevTruncated;
    if (truncRising) {
      truncationRuns++;
    }
    prevTruncated = hasTrunc;

    const startAdvanced = startStep > maxStartStep;
    if (startAdvanced) {
      maxStartStep = startStep;
      seenStartSteps.add(startStep);
    }

    const significantDrop =
      prevPromptTokens !== null &&
      promptTokens > 0 &&
      prevPromptTokens - promptTokens >= 30000 &&
      promptTokens <= prevPromptTokens * 0.72;

    const isRoleCompaction = strictDropForStartStep
      ? Boolean(cpAdvanced || (startAdvanced && (hasTrunc || significantDrop)))
      : Boolean(startAdvanced || cpAdvanced);

    if (isRoleCompaction) {
      realCompactions++;
      events.push({
        startStepIndex: startStep || null,
        checkpointIndex: cpIdx,
        beforeTokens: prevPromptTokens,
        afterTokens: promptTokens > 0 ? promptTokens : null,
        truncationReason: call.truncationReason || null,
        timestampMs: call.timestampMs ?? null
      });
    } else if (truncRising && events.length === 0 && !strictDropForStartStep) {
      events.push({
        startStepIndex: startStep || null,
        checkpointIndex: cpIdx,
        beforeTokens: prevPromptTokens,
        afterTokens: promptTokens > 0 ? promptTokens : null,
        truncationReason: call.truncationReason,
        timestampMs: call.timestampMs ?? null
      });
    }

    if (promptTokens > 0) {
      prevPromptTokens = promptTokens;
    }
  }

  const cpCount = maxCheckpointIdx >= 0 ? maxCheckpointIdx + 1 : 0;
  const count = strictDropForStartStep
    ? Math.max(cpCount, realCompactions)
    : (() => {
        const structural = Math.max(cpCount, seenStartSteps.size);
        return structural > 0 ? structural : truncationRuns;
      })();
  const lastEvent = events.length > 0 ? events[events.length - 1] : null;
  const lastSavedTokens =
    lastEvent &&
    Number(lastEvent.beforeTokens) > 0 &&
    Number(lastEvent.afterTokens) > 0 &&
    lastEvent.beforeTokens > lastEvent.afterTokens
      ? lastEvent.beforeTokens - lastEvent.afterTokens
      : null;

  return {
    compacted: count > 0,
    count,
    seenStartStepsCount: seenStartSteps.size,
    maxCheckpointIdx,
    truncationRuns,
    truncated: truncationRuns > 0,
    lastBeforeTokens: lastEvent ? lastEvent.beforeTokens : null,
    lastAfterTokens: lastEvent ? lastEvent.afterTokens : null,
    lastSavedTokens,
    lastTruncationReason: lastEvent ? lastEvent.truncationReason : null,
    lastStartStepIndex: lastEvent ? lastEvent.startStepIndex : null
  };
}

function computeCompactionInfo(validCalls = [], checkpointCount = 0) {
  const calls = Array.isArray(validCalls) ? validCalls : [];
  const plannerCalls = [];
  const execCalls = [];
  let globalMaxCpIdx = -1;
  let anyTruncated = false;

  for (const call of calls) {
    if (call.role === 'planner') plannerCalls.push(call);
    else if (call.role === 'execution') execCalls.push(call);
    const cpIdx =
      Number.isInteger(call.checkpointIndex) && call.checkpointIndex >= 0 ? call.checkpointIndex : null;
    if (cpIdx !== null && cpIdx > globalMaxCpIdx) {
      globalMaxCpIdx = cpIdx;
    }
    if (call.truncationReason) anyTruncated = true;
  }

  const isOrchestrator = plannerCalls.length > 0 && execCalls.length > 0;
  const primaryCalls = isOrchestrator ? plannerCalls : calls;
  const primary = computeRoleCompaction(primaryCalls, { strictDropForStartStep: false });

  const hardCount = Math.max(
    toNonNegInt(checkpointCount),
    globalMaxCpIdx >= 0 ? globalMaxCpIdx + 1 : 0
  );
  const structuralCount = Math.max(hardCount, primary.seenStartStepsCount);
  const count = structuralCount > 0 ? structuralCount : primary.truncationRuns;

  const result = {
    compacted: count > 0,
    count,
    truncated: anyTruncated,
    lastBeforeTokens: primary.lastBeforeTokens,
    lastAfterTokens: primary.lastAfterTokens,
    lastSavedTokens: primary.lastSavedTokens,
    lastTruncationReason: primary.lastTruncationReason,
    lastStartStepIndex: primary.lastStartStepIndex
  };

  if (isOrchestrator) {
    const exec = computeRoleCompaction(execCalls, { strictDropForStartStep: true });
    result.byRole = {
      planner: {
        compacted: primary.compacted,
        count: primary.count,
        lastBeforeTokens: primary.lastBeforeTokens,
        lastAfterTokens: primary.lastAfterTokens,
        lastSavedTokens: primary.lastSavedTokens
      },
      execution: {
        compacted: exec.compacted,
        count: exec.count,
        lastBeforeTokens: exec.lastBeforeTokens,
        lastAfterTokens: exec.lastAfterTokens,
        lastSavedTokens: exec.lastSavedTokens
      }
    };
  }

  return result;
}

function computeModelContexts(validCalls = [], fallbackContextLimit = null) {
  const roleCalls = { planner: [], execution: [] };
  for (const call of Array.isArray(validCalls) ? validCalls : []) {
    if (call && (call.role === 'planner' || call.role === 'execution')) {
      roleCalls[call.role].push(call);
    }
  }
  if (!roleCalls.planner.length || !roleCalls.execution.length) return [];

  const plannerCall = roleCalls.planner[roleCalls.planner.length - 1];
  const execCall = roleCalls.execution[roleCalls.execution.length - 1];
  const plannerModel = resolveModelIdentity(plannerCall.modelInput);
  const execModel = resolveModelIdentity(execCall.modelInput);
  if (plannerModel.modelKey && plannerModel.modelKey !== 'unknown' && plannerModel.modelKey === execModel.modelKey) {
    return [];
  }

  return [
    ['planner', 'Plan', plannerCall, plannerModel, roleCalls.planner, false],
    ['execution', 'Exec', execCall, execModel, roleCalls.execution, true]
  ].map(([role, label, call, model, callsForRole, strictDrop]) => {
    const usedTokens = call.inputTokens + call.cacheReadTokens;
    const limit = call.maxContextTokens || fallbackContextLimit || null;
    const roleComp = computeRoleCompaction(callsForRole, { strictDropForStartStep: strictDrop });
    return {
      role,
      label,
      model,
      usedTokens,
      waterline: computeContextWaterline(usedTokens, limit),
      compaction: {
        compacted: roleComp.compacted,
        count: roleComp.count,
        lastBeforeTokens: roleComp.lastBeforeTokens,
        lastAfterTokens: roleComp.lastAfterTokens,
        lastSavedTokens: roleComp.lastSavedTokens
      }
    };
  });
}

function assignSessionOrchestratorRoles(calls = []) {
  let sessionExecEnum = null;
  for (let i = calls.length - 1; i >= 0; i--) {
    const execEnum = Number(calls[i]?.executionModelEnum);
    if (Number.isFinite(execEnum) && execEnum > 0) {
      sessionExecEnum = execEnum;
      break;
    }
  }
  for (const c of calls) {
    if (!c || c.role) continue;
    const rawNum = c.modelInput?.modelNum;
    const mNum = rawNum !== null && rawNum !== undefined && rawNum !== '' && Number.isFinite(Number(rawNum))
      ? Number(rawNum)
      : null;
    const disp = String(c.modelInput?.modelDisplayName || '').trim();
    const resp = String(c.modelInput?.responseModel || '').trim().toLowerCase();
    if (sessionExecEnum !== null && mNum !== null) {
      c.role = mNum === sessionExecEnum ? 'execution' : 'planner';
    } else if (sessionExecEnum === null) {
      if (mNum === 1669 || resp === 'gemini-flash-worker-agy' || (/\(orchestrator\)/i.test(disp) && !/^orchestrator\b/i.test(disp))) {
        c.role = 'execution';
      } else if ((mNum !== null && [1537, 1667, 1668, 1681].includes(mNum)) || /^orchestrator\b/i.test(disp) || /^gemini-pro-orchestrator/i.test(resp)) {
        c.role = 'planner';
      }
    }
  }
}

function computeSessionStats(input = {}) {
  const rawCalls = Array.isArray(input.calls) ? input.calls : [];
  const normalized = rawCalls.map(normalizeCall).filter(Boolean);
  const validCalls = deduplicateValidCalls(normalized.filter(isValidCall));
  assignSessionOrchestratorRoles(validCalls);

  let inputTokens = 0;
  let outputTokens = 0;
  let cacheReadTokens = 0;
  let cacheWriteTokens = 0;
  let ttftSumMs = 0;
  let ttftCount = 0;
  const ttftValues = [];
  let streamOutputTokens = 0;
  let streamSumMs = 0;
  let e2eOutputTokens = 0;
  let e2eSumMs = 0;
  let modelTimeMs = 0;
  let sustainedPeakTps = null;
  let latestSpeedTps = null;
  let thinkingOutputTokens = 0;
  let lastCallTimestampMs = null;
  let cacheMissSurges = 0;
  let switchColdStarts = 0;
  let prevRole = null;

  const sustainedRates = [];
  for (const call of validCalls) {
    if (call.hasAmbiguousRetryTiming) continue;
    const streamTok = resolveStreamingDecodeTokens(call);
    if (
      call.streamingMs !== null &&
      call.streamingMs >= 1000 &&
      streamTok >= 30
    ) {
      sustainedRates.push(streamTok / (call.streamingMs / 1000));
    }
  }
  let rateUpperLimit = null;
  if (sustainedRates.length >= 5) {
    const center = median(sustainedRates);
    const mad = median(sustainedRates.map((r) => Math.abs(r - center)));
    if (center !== null && mad !== null) {
      rateUpperLimit = Math.max(center * 8, center + 12 * mad);
    }
  }

  const hasPlannerCalls = validCalls.some((c) => c.role === 'planner');
  const hasExecCalls = validCalls.some((c) => c.role === 'execution');
  const isOrchestrator = hasPlannerCalls && hasExecCalls;
  const contextTrendRole = isOrchestrator ? 'planner' : null;
  const usedModelMap = new Map();

  let prevStartStep = 0;
  let prevCpIdx = -1;
  let prevTrendTruncated = false;
  let prevPromptTok = null;
  const contextTrend = [];

  for (const call of validCalls) {
    inputTokens += call.inputTokens;
    outputTokens += call.outputTokens;
    cacheReadTokens += call.cacheReadTokens;
    cacheWriteTokens += call.cacheWriteTokens;
    thinkingOutputTokens += call.thinkingOutputTokens || 0;

    const callModel = resolveModelIdentity(call.modelInput);
    const mKey = callModel.modelKey || callModel.displayName || 'unknown';
    if (mKey && mKey !== 'unknown') {
      const existingM = usedModelMap.get(mKey);
      const callTok = call.inputTokens + call.outputTokens + call.cacheReadTokens + call.cacheWriteTokens;
      if (existingM) {
        existingM.calls++;
        existingM.tokens += callTok;
      } else {
        usedModelMap.set(mKey, {
          modelKey: mKey,
          displayName: callModel.displayName,
          displayNameWithEffort: callModel.displayNameWithEffort || callModel.displayName,
          shortModel: shortModelName(callModel.displayName),
          calls: 1,
          tokens: callTok
        });
      }
    }

    if (call.cacheReadTokens === 0 && call.inputTokens >= 100000) {
      cacheMissSurges++;
    }
    if (prevRole === 'planner' && call.role === 'execution' && call.cacheReadTokens === 0 && call.inputTokens > 0) {
      switchColdStarts++;
    }
    if (call.role) prevRole = call.role;

    const inTrendStream = !isOrchestrator || call.role === 'planner';
    if (inTrendStream) {
      const promptTok = call.inputTokens + call.cacheReadTokens;
      const callStartStep = Number.isInteger(call.startStepIndex) && call.startStepIndex > 0 ? call.startStepIndex : 0;
      const callCpIdx = Number.isInteger(call.checkpointIndex) && call.checkpointIndex >= 0 ? call.checkpointIndex : null;
      const cpAdv = callCpIdx !== null && callCpIdx > prevCpIdx;
      if (cpAdv) prevCpIdx = callCpIdx;
      const startAdv = callStartStep > prevStartStep;
      if (startAdv) prevStartStep = callStartStep;
      const hasTrunc = Boolean(call.truncationReason);
      const truncRising = hasTrunc && !prevTrendTruncated;
      prevTrendTruncated = hasTrunc;

      const compactedHere = Boolean(
        contextTrend.length > 0 && (startAdv || cpAdv || (truncRising && prevStartStep === 0 && prevCpIdx < 0))
      );
      if (promptTok > 0) {
        contextTrend.push({
          tokens: promptTok,
          compacted: compactedHere,
          beforeTokens: compactedHere ? prevPromptTok : null,
          afterTokens: compactedHere ? promptTok : null
        });
        prevPromptTok = promptTok;
      }
    }

    if (call.timestampMs !== null && Number.isFinite(call.timestampMs)) {
      lastCallTimestampMs =
        lastCallTimestampMs === null ? call.timestampMs : Math.max(lastCallTimestampMs, call.timestampMs);
    }

    const hasTtft = call.ttftMs !== null && call.ttftMs >= 0;
    const hasStream = call.streamingMs !== null && call.streamingMs >= 0;

    if (hasTtft) {
      ttftSumMs += call.ttftMs;
      ttftCount++;
      ttftValues.push(call.ttftMs);
      modelTimeMs += call.ttftMs;
    }
    if (hasStream) {
      modelTimeMs += call.streamingMs;
    }
    const wholeTurnMs = (hasTtft ? call.ttftMs : 0) + (hasStream ? call.streamingMs : 0);
    if (call.outputTokens > 0 && wholeTurnMs > 0) {
      e2eOutputTokens += call.outputTokens;
      e2eSumMs += wholeTurnMs;
    }
    if (call.outputTokens > 0 && !call.hasAmbiguousRetryTiming) {
      const streamTok = resolveStreamingDecodeTokens(call);
      const usePureStreamWindow =
        hasStream &&
        call.streamingMs >= 500 &&
        streamTok >= 20 &&
        !(
          hasTtft &&
          call.streamingMs < 1000 &&
          streamTok < 35 &&
          call.ttftMs >= 2000 &&
          call.ttftMs / call.streamingMs >= 15
        );
      let tpsTok = usePureStreamWindow ? streamTok : call.outputTokens;
      let tpsMs = usePureStreamWindow ? call.streamingMs : wholeTurnMs;
      let isMadOutlier = false;
      if (
        usePureStreamWindow &&
        rateUpperLimit !== null &&
        (call.streamingMs < 1000 ||
          streamTok < 30 ||
          (hasTtft && call.ttftMs >= call.streamingMs * 3)) &&
        streamTok / (call.streamingMs / 1000) > rateUpperLimit
      ) {
        tpsTok = call.outputTokens;
        tpsMs = wholeTurnMs;
        isMadOutlier = true;
      }
      if (tpsMs > 0 && tpsTok > 0) {
        streamOutputTokens += tpsTok;
        streamSumMs += tpsMs;
        const callTps = tpsTok / (tpsMs / 1000);
        if (
          usePureStreamWindow &&
          !isMadOutlier &&
          call.streamingMs >= 1000 &&
          tpsTok >= 30
        ) {
          if (sustainedPeakTps === null || callTps > sustainedPeakTps) {
            sustainedPeakTps = callTps;
          }
        }
        latestSpeedTps = callTps;
      }
    }
  }

  if (validCalls.length > 0 && lastCallTimestampMs === null) {
    lastCallTimestampMs = parseTimestampMsInput(input.fallbackLastCallTimestampMs);
  }

  const totalTokens = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens;
  const promptTotal = inputTokens + cacheReadTokens;
  const cacheHitRate = promptTotal > 0 ? cacheReadTokens / promptTotal : null;
  const avgTtftMs = ttftCount > 0 ? ttftSumMs / ttftCount : null;
  const p50TtftMs = median(ttftValues);
  const outputSpeedTps = streamSumMs > 0 ? streamOutputTokens / (streamSumMs / 1000) : null;
  const peakSpeedTps = sustainedPeakTps !== null ? sustainedPeakTps : outputSpeedTps;
  const e2eSpeedTps = e2eSumMs > 0 ? e2eOutputTokens / (e2eSumMs / 1000) : null;
  const toolTimeMs = mergeIntervalsMs(input.toolIntervals);

  const latestValid = validCalls.length > 0 ? validCalls[validCalls.length - 1] : null;
  const latestPromptTotal = latestValid ? latestValid.inputTokens + latestValid.cacheReadTokens : 0;
  const lastTurnCacheHitRate = latestPromptTotal > 0 ? latestValid.cacheReadTokens / latestPromptTotal : null;
  let currentContextTokens = latestValid ? latestValid.inputTokens + latestValid.cacheReadTokens : 0;
  let callMaxContextTokens = latestValid?.maxContextTokens || null;
  if (!callMaxContextTokens) {
    for (let i = validCalls.length - 1; i >= 0; i--) {
      if (validCalls[i].maxContextTokens) {
        callMaxContextTokens = validCalls[i].maxContextTokens;
        break;
      }
    }
  }
  const effectiveContextLimit =
    Number.isFinite(Number(input.contextLimit)) && Number(input.contextLimit) > 0
      ? Number(input.contextLimit)
      : callMaxContextTokens;
  const primaryModel = pickFirstValidModelFromNormalized(normalized);
  const latestModel = latestValid ? resolveModelIdentity(latestValid.modelInput) : primaryModel;
  const cost = calculateSessionCost(validCalls, primaryModel);
  const compaction = computeCompactionInfo(validCalls, input.checkpointCount);

  const maxGenStepIdx = computeMaxGenStepIdx(normalized);

  const latestCheckpoint = input.latestCheckpoint;
  let isContextEstimated = false;
  if (
    latestCheckpoint &&
    Number(latestCheckpoint.tokens) > 0 &&
    Number.isInteger(latestCheckpoint.idx) &&
    latestCheckpoint.idx > maxGenStepIdx
  ) {
    currentContextTokens = computePostCompactContextTokens(
      latestValid?.contextBreakdown,
      latestPromptTotal,
      latestCheckpoint.tokens
    );
    isContextEstimated = true;
    compaction.pending = true;
    compaction.pendingTokens = currentContextTokens;
  }

  const modelContexts = computeModelContexts(validCalls, effectiveContextLimit);
  const shortModel = shortModelName(primaryModel?.displayName || '');
  const usedModels = Array.from(usedModelMap.values());
  const contextTrendTotal = contextTrend.length;

  return {
    conversationId: input.conversationId || '',
    title: input.title || '',
    turns: toNonNegInt(input.turns),
    steps: validCalls.length,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    totalTokens,
    cacheHitRate,
    lastTurnCacheHitRate,
    avgTtftMs,
    p50TtftMs,
    outputSpeedTps,
    e2eSpeedTps,
    peakSpeedTps,
    latestSpeedTps,
    thinkingOutputTokens,
    lastCallTimestampMs,
    modelTimeMs,
    toolTimeMs,
    cacheMissSurges,
    switchColdStarts,
    contextTrend: contextTrend.slice(-64),
    contextTrendTotal,
    contextTrendRole,
    isRunning: Boolean(input.isRunning),
    currentContextTokens,
    waterline: computeContextWaterline(currentContextTokens, effectiveContextLimit, {
      isEstimated: isContextEstimated
    }),
    compaction,
    modelContexts,
    usedModels,
    primaryModel,
    latestModel,
    shortModel,
    cost
  };
}

function combineSessionWithSubagents(mainStats, subagents = []) {
  const list = Array.isArray(subagents) ? subagents : [];
  let runningCount = 0;
  let subagentTokens = 0;
  let subagentCostUsd = 0;
  let anySubPriced = false;
  let subagentHasUnpriced = false;
  let combinedCostUsd = mainStats.cost?.priced ? mainStats.cost.costUsd : 0;
  let anyPriced = Boolean(mainStats.cost?.priced);
  let hasUnpriced = !mainStats.cost?.priced && mainStats.totalTokens > 0;
  let unpricedTokens = !mainStats.cost?.priced ? mainStats.totalTokens : 0;

  const items = list.map((sub) => {
    const status = sub.normalizedStatus || normalizeSubagentStatus(sub);
    if (status === 'Running') runningCount++;
    const tokens = toNonNegInt(sub.totalTokens);
    subagentTokens += tokens;

    const subCost = sub.cost || { priced: false, costUsd: null };
    if (subCost.priced && subCost.costUsd !== null) {
      combinedCostUsd += subCost.costUsd;
      subagentCostUsd += subCost.costUsd;
      anyPriced = true;
      anySubPriced = true;
    } else if (tokens > 0) {
      hasUnpriced = true;
      subagentHasUnpriced = true;
      unpricedTokens += tokens;
    }

    const modelDisplayName = sub.primaryModel?.displayName || sub.modelDisplayName || 'Unknown';
    const modelDisplayNameWithEffort =
      sub.primaryModel?.displayNameWithEffort || sub.latestModel?.displayNameWithEffort || modelDisplayName;
    const defaultCompaction = { count: 0, lastBeforeTokens: null, lastAfterTokens: null, lastSavedTokens: null };
    return {
      conversationId: sub.conversationId || '',
      title: sub.title || sub.role || sub.typeName || 'Subagent',
      kind: sub.kind || 'subagent',
      status,
      modelDisplayName,
      modelDisplayNameWithEffort,
      shortModel: shortModelName(modelDisplayName),
      swarmRole: sub.swarmRole || '',
      turns: toNonNegInt(sub.turns),
      steps: toNonNegInt(sub.steps),
      inputTokens: toNonNegInt(sub.inputTokens),
      outputTokens: toNonNegInt(sub.outputTokens),
      cacheReadTokens: toNonNegInt(sub.cacheReadTokens),
      cacheWriteTokens: toNonNegInt(sub.cacheWriteTokens),
      thinkingOutputTokens: toNonNegInt(sub.thinkingOutputTokens),
      totalTokens: tokens,
      currentContextTokens: toNonNegInt(sub.currentContextTokens),
      cacheHitRate: sub.cacheHitRate ?? null,
      lastTurnCacheHitRate: sub.lastTurnCacheHitRate ?? null,
      cacheMissSurges: toNonNegInt(sub.cacheMissSurges),
      switchColdStarts: toNonNegInt(sub.switchColdStarts),
      outputSpeedTps: sub.outputSpeedTps ?? null,
      latestSpeedTps: sub.latestSpeedTps ?? null,
      peakSpeedTps: sub.peakSpeedTps ?? null,
      e2eSpeedTps: sub.e2eSpeedTps ?? null,
      avgTtftMs: sub.avgTtftMs ?? null,
      p50TtftMs: sub.p50TtftMs ?? null,
      modelTimeMs: toNonNegInt(sub.modelTimeMs),
      toolTimeMs: toNonNegInt(sub.toolTimeMs),
      compaction: sub.compaction || defaultCompaction,
      lastCallTimestampMs: sub.lastCallTimestampMs ?? null,
      waterline: sub.waterline || computeContextWaterline(sub.currentContextTokens || 0, sub.contextLimit ?? null),
      cost: subCost
    };
  });

  const totalTokens = (mainStats.totalTokens || 0) + subagentTokens;
  const totalCount = items.length;

  return {
    main: mainStats,
    totalTokens,
    totalCost: {
      priced: anyPriced,
      costUsd: anyPriced ? combinedCostUsd : null,
      hasUnpriced,
      unpricedTokens,
      label: anyPriced ? null : 'Unpriced'
    },
    subagentSummary: {
      runningCount,
      totalCount,
      hasRunning: runningCount > 0,
      badgeText: totalCount === 0 ? '0' : `${runningCount}/${totalCount}`,
      subagentTokens,
      subagentCostUsd: anySubPriced ? subagentCostUsd : null,
      subagentHasUnpriced,
      items
    }
  };
}

module.exports = {
  parseDurationMsInput,
  toLocalDateKey,
  shortModelName,
  median,
  mergeIntervalsMs,
  normalizeCall,
  computeMaxGenStepIdx,
  isValidCall,
  pickFirstValidModel,
  normalizeSubagentStatus,
  computeCompactionInfo,
  computeModelContexts,
  computeSessionStats,
  combineSessionWithSubagents
};
