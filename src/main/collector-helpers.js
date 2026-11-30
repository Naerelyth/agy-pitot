'use strict';

/**
 * Stateless call-selection, trajectory-step, and context-limit helpers for Collector.
 */

const sqliteReader = require('./sqlite-reader');
const { extractMaxContextTokens } = require('../core/primitives');
const context = require('../core/context');

function extractChatModelCalls(generatorMetadata = []) {
  const out = [];
  for (const item of Array.isArray(generatorMetadata) ? generatorMetadata : []) {
    if (!item || typeof item !== 'object') continue;
    const cm = item.chatModel || item;
    if (!cm || typeof cm !== 'object') continue;
    out.push({
      ...item,
      chatModel: cm
    });
  }
  return out;
}

function hasContextSectionsOrTools(cm) {
  if (!cm || typeof cm !== 'object') return false;
  const secs = cm.promptSections || cm.prompt_sections || [];
  const tools = cm.tools || [];
  const msgs = cm.messagePrompts || cm.message_prompts || [];
  const hostBd = context.extractHostBreakdown(cm);
  return secs.length > 0 || tools.length > 0 || msgs.length > 0 || Boolean(hostBd);
}

function countHostBreakdownCategories(bd) {
  if (!bd) return 0;
  const mapped = context.mapHostBreakdownToCategories(bd);
  return mapped ? mapped.entries.length : 0;
}

function countHostBreakdownChildren(bd) {
  if (!bd) return 0;
  const mapped = context.mapHostBreakdownToCategories(bd);
  if (!mapped) return 0;
  let total = 0;
  for (const e of mapped.entries) {
    total += Array.isArray(e.allChildren) ? e.allChildren.length : Array.isArray(e.children) ? e.children.length : 0;
  }
  return total;
}

function getChatModelUsageTokens(cm) {
  if (!cm || typeof cm !== 'object') return { promptTokens: 0, totalTokens: 0 };
  const usage = cm.usage && typeof cm.usage === 'object' ? cm.usage : cm;
  const input = Math.max(0, Math.floor(Number(usage.inputTokens ?? usage.input_tokens) || 0));
  const cacheRead = Math.max(0, Math.floor(Number(usage.cacheReadTokens ?? usage.cache_read_tokens) || 0));
  const output = Math.max(0, Math.floor(Number(usage.outputTokens ?? usage.output_tokens) || 0));
  const cacheWrite = Math.max(0, Math.floor(Number(usage.cacheWriteTokens ?? usage.cache_write_tokens) || 0));
  const promptTokens = input + cacheRead;
  return {
    promptTokens,
    totalTokens: promptTokens + output + cacheWrite
  };
}

function selectAuthoritativeContextCall(callList = []) {
  const list = Array.isArray(callList) ? callList : [];
  let latestValidCm = null;
  let latestValidIdx = -1;
  let latestValidWithBreakdown = null;
  let latestValidWithPayload = null;
  let trailingPayloadCm = null;
  let fallbackBreakdownCm = null;
  let fallbackPayloadCm = null;
  let lastCm = null;

  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    const cm = item?.chatModel && typeof item.chatModel === 'object' ? item.chatModel : item;
    if (!cm || typeof cm !== 'object') continue;
    if (!lastCm) lastCm = cm;

    const { promptTokens, totalTokens } = getChatModelUsageTokens(cm);
    const hasBd = Boolean(context.extractHostBreakdown(cm));
    const hasPayload = hasBd || hasContextSectionsOrTools(cm);

    if (totalTokens > 0) {
      if (!latestValidCm) {
        latestValidCm = cm;
        latestValidIdx = i;
      }
      if (promptTokens > 0) {
        if (!latestValidWithBreakdown && hasBd) latestValidWithBreakdown = cm;
        if (!latestValidWithPayload && hasPayload) latestValidWithPayload = cm;
        if (cm === latestValidCm && hasPayload) {
          return cm;
        }
      }
    } else if (latestValidIdx < 0 && hasPayload && !trailingPayloadCm) {
      trailingPayloadCm = cm;
    }

    if (!fallbackBreakdownCm && hasBd) fallbackBreakdownCm = cm;
    if (!fallbackPayloadCm && hasPayload) fallbackPayloadCm = cm;
  }

  if (latestValidCm) {
    if (hasContextSectionsOrTools(latestValidCm)) return latestValidCm;
    const latestPrompt = getChatModelUsageTokens(latestValidCm).promptTokens;
    if (latestValidWithBreakdown && getChatModelUsageTokens(latestValidWithBreakdown).promptTokens === latestPrompt) {
      return latestValidWithBreakdown;
    }
    if (latestValidWithPayload && getChatModelUsageTokens(latestValidWithPayload).promptTokens === latestPrompt) {
      return latestValidWithPayload;
    }
    if (trailingPayloadCm && latestPrompt > 0) {
      return sqliteReader.mergeContextCallUsage(trailingPayloadCm, latestValidCm);
    }
    return latestValidCm;
  }

  return fallbackBreakdownCm || fallbackPayloadCm || lastCm;
}

function findFallbackCallContextLimit(callList = []) {
  const list = Array.isArray(callList) ? callList : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    const cm = item?.chatModel && typeof item.chatModel === 'object' ? item.chatModel : item;
    if (!cm || typeof cm !== 'object') continue;
    if (getChatModelUsageTokens(cm).totalTokens <= 0) continue;
    const lim = extractMaxContextTokens(cm, item);
    if (lim) return lim;
  }
  return null;
}

function countUserTurnsFromSteps(steps = []) {
  let turns = 0;
  for (const s of Array.isArray(steps) ? steps : []) {
    const t = s?.type ?? s?.stepType ?? s?.step_type;
    if (t === 14 || t === 'CORTEX_STEP_TYPE_USER_INPUT') turns++;
  }
  return turns;
}

function isCompletedRpcCheckpointStep(step) {
  if (!step || typeof step !== 'object') return false;
  const t = step.type ?? step.stepType ?? step.step_type;
  if (t !== 23 && t !== 'CORTEX_STEP_TYPE_CHECKPOINT') return false;

  const st = step.status;
  if (typeof st === 'number' && st !== 0 && st !== 3) return false;
  if (typeof st === 'string' && st) {
    const up = st.toUpperCase();
    if (up !== 'CORTEX_STEP_STATUS_DONE' && up !== 'CORTEX_STEP_STATUS_UNSPECIFIED' && up !== '0' && up !== '3') {
      return false;
    }
  }

  const cp = step.checkpoint;
  if (cp && typeof cp === 'object') {
    if (cp.intentOnly === true || cp.intent_only === true) return false;
    const failed = Boolean(cp.modelSummarizationFailed ?? cp.model_summarization_failed);
    const fallback = Boolean(cp.usedFallbackSummary ?? cp.used_fallback_summary);
    if (failed && !fallback) return false;
  }
  return true;
}

function countCheckpointsFromSteps(steps = []) {
  let count = 0;
  for (const s of Array.isArray(steps) ? steps : []) {
    if (isCompletedRpcCheckpointStep(s)) count++;
  }
  return count;
}

function isRemoteWorkspaceUri(uri) {
  const s = String(uri || '').trim();
  return /^vscode-remote:\/\//i.test(s) || /^ssh-remote:\/\//i.test(s);
}

function isRpcStepStatusActive(rawStatus) {
  if (rawStatus === 1 || rawStatus === 2 || rawStatus === 8 || rawStatus === 11) return true;
  const s = String(rawStatus || '').toUpperCase();
  return (
    s === 'CORTEX_STEP_STATUS_PENDING' ||
    s === 'CORTEX_STEP_STATUS_RUNNING' ||
    s === 'CORTEX_STEP_STATUS_GENERATING' ||
    s === 'CORTEX_STEP_STATUS_QUEUED'
  );
}

function isTrajectoryRunning(traj) {
  if (!traj || typeof traj !== 'object') return false;
  const runStatus = traj.status ?? traj.runStatus ?? traj.trajectory?.status;
  if (
    runStatus === 2 ||
    runStatus === 4 ||
    runStatus === 'CASCADE_RUN_STATUS_RUNNING' ||
    runStatus === 'CASCADE_RUN_STATUS_BUSY'
  ) {
    return true;
  }
  const steps = traj?.trajectory?.steps;
  if (Array.isArray(steps) && steps.length > 0) {
    return isRpcStepStatusActive(steps[steps.length - 1]?.status);
  }
  return false;
}

function isSaneContextLimit(limitVal, usedTokens = 0) {
  const num = Number(limitVal);
  if (!Number.isFinite(num) || num <= 0) return false;
  const used = Number(usedTokens) || 0;
  return !(used > 0 && used > num * 1.15);
}

async function fetchUserAndCodeAssist(client, forceRefresh = false) {
  const hasLca = typeof client.getLoadCodeAssist === 'function';
  if (forceRefresh && hasLca) {
    const [lcaRes] = await Promise.allSettled([client.getLoadCodeAssist({ forceRefresh: true })]);
    const [statusRes] = await Promise.allSettled([client.getUserStatus()]);
    return {
      userStatusRes: statusRes.status === 'fulfilled' ? statusRes.value : null,
      loadCodeAssistRes: lcaRes.status === 'fulfilled' ? lcaRes.value : null,
      reason: statusRes.reason || lcaRes.reason
    };
  }
  const [statusRes, lcaRes] = await Promise.allSettled([
    client.getUserStatus(),
    hasLca ? client.getLoadCodeAssist({ forceRefresh: false }) : Promise.resolve(null)
  ]);
  return {
    userStatusRes: statusRes.status === 'fulfilled' ? statusRes.value : null,
    loadCodeAssistRes: lcaRes.status === 'fulfilled' ? lcaRes.value : null,
    reason: statusRes.reason || lcaRes.reason
  };
}

function resolveSummaryWorkspaceUris(summaries, conversationId) {
  const byId = summaries?.byId;
  if (!byId || typeof byId.get !== 'function') return [];
  let cur = byId.get(conversationId);
  for (let hop = 0; hop < 2 && cur; hop++) {
    if (Array.isArray(cur.workspaceUris) && cur.workspaceUris.length > 0) {
      return cur.workspaceUris;
    }
    if (typeof cur.workspaceUri === 'string' && cur.workspaceUri.trim()) {
      return [cur.workspaceUri.trim()];
    }
    const parentId = cur.parentConversationId || cur.rootConversationId || '';
    if (!parentId || parentId === cur.conversationId) break;
    cur = byId.get(parentId);
  }
  return [];
}

module.exports = {
  extractChatModelCalls,
  hasContextSectionsOrTools,
  countHostBreakdownCategories,
  countHostBreakdownChildren,
  getChatModelUsageTokens,
  selectAuthoritativeContextCall,
  findFallbackCallContextLimit,
  countUserTurnsFromSteps,
  isCompletedRpcCheckpointStep,
  countCheckpointsFromSteps,
  isRemoteWorkspaceUri,
  isRpcStepStatusActive,
  isTrajectoryRunning,
  isSaneContextLimit,
  fetchUserAndCodeAssist,
  resolveSummaryWorkspaceUris
};
