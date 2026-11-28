'use strict';

const { toNonNegInt, toPositiveInt, extractMaxContextTokens } = require('./primitives');
const {
  CONTEXT_CATEGORIES,
  HOST_CATEGORY_LABELS,
  PHYSICAL_CATEGORY_ORDER,
  DEFAULT_UNIT_BY_CATEGORY,
  estimateTextTokens,
  allocateProportional,
  classifyTokenType,
  classifySectionTitle,
  classifyPromptSection,
  classifyHostBreakdownLabel,
  shortenChildLabel,
  isRedundantSingleLabel
} = require('./context-taxonomy');
const {
  parsePromptSectionDetails,
  extractTokenBaseChildren,
  aggregateHostMessageChildren,
  aggregateHeuristicMessagePrompts,
  finalizeCategoryDetail
} = require('./context-drilldown');

/**
 * Compute context waterline percentage and 3-color warning level:
 * green (<50%), orange (50%-79%), red (>=80%), or unknown when limit missing.
 */
function computeContextWaterline(usedTokens, contextLimit, { isEstimated = false } = {}) {
  const used = toNonNegInt(usedTokens);
  const limitNum = Number(contextLimit);
  if (!Number.isFinite(limitNum) || limitNum <= 0 || used > limitNum * 1.15) {
    return {
      usedTokens: used,
      contextLimit: null,
      ratio: null,
      percent: null,
      level: 'unknown',
      isEstimated: Boolean(isEstimated)
    };
  }
  const ratio = used / limitNum;
  const percent = Math.round(ratio * 100);
  const level = percent < 50 ? 'green' : percent < 80 ? 'orange' : 'red';
  return {
    usedTokens: used,
    contextLimit: limitNum,
    ratio,
    percent,
    level,
    isEstimated: Boolean(isEstimated)
  };
}

function extractBreakdownArray(hostBreakdown) {
  if (!hostBreakdown || typeof hostBreakdown !== 'object') return null;
  const candidates = [
    Array.isArray(hostBreakdown) ? hostBreakdown : null,
    Array.isArray(hostBreakdown.items) ? hostBreakdown.items : null,
    Array.isArray(hostBreakdown.groups) ? hostBreakdown.groups : null,
    Array.isArray(hostBreakdown.tokenGroups) ? hostBreakdown.tokenGroups : null,
    Array.isArray(hostBreakdown.token_groups) ? hostBreakdown.token_groups : null,
    Array.isArray(hostBreakdown.breakdown) ? hostBreakdown.breakdown : null,
    Array.isArray(hostBreakdown.tokenBreakdown?.groups) ? hostBreakdown.tokenBreakdown.groups : null,
    Array.isArray(hostBreakdown.token_breakdown?.groups) ? hostBreakdown.token_breakdown.groups : null,
    Array.isArray(hostBreakdown.contextWindowUsage?.tokenGroups) ? hostBreakdown.contextWindowUsage.tokenGroups : null
  ];
  for (const list of candidates) {
    if (list && list.length > 0) return list;
  }
  return null;
}

function extractHostBreakdown(cm, raw = null) {
  const candidates = [
    raw?.contextBreakdown,
    cm?.contextBreakdown,
    cm?.chatStartMetadata?.contextWindowMetadata?.tokenBreakdown,
    cm?.chat_start_metadata?.context_window_metadata?.token_breakdown,
    cm?.chatStartMetadata?.contextWindowMetadata?.breakdown,
    cm?.chat_start_metadata?.context_window_metadata?.breakdown,
    cm?.contextWindowUsage,
    cm?.tokenGroups ? { tokenGroups: cm.tokenGroups } : null
  ];
  for (const candidate of candidates) {
    if (extractBreakdownArray(candidate)) return candidate;
  }
  return null;
}

function addChildSummary(childrenByKey, catKey, label, tokens) {
  if (!label && !(tokens > 0)) return;
  let map = childrenByKey.get(catKey);
  if (!map) {
    map = new Map();
    childrenByKey.set(catKey, map);
  }
  const cleanLabel = String(label || 'Item').trim();
  map.set(cleanLabel, (map.get(cleanLabel) || 0) + tokens);
}

function buildOrderedEntries(rawByKey, childrenByKey, customLabels = {}) {
  const seen = new Set();
  const orderedKeys = [];
  for (const key of PHYSICAL_CATEGORY_ORDER) {
    if (key === 'builtin_tools') {
      for (const extraKey of Object.keys(rawByKey)) {
        if (!PHYSICAL_CATEGORY_ORDER.includes(extraKey) && (rawByKey[extraKey] || 0) > 0) {
          orderedKeys.push(extraKey);
          seen.add(extraKey);
        }
      }
    }
    if ((rawByKey[key] || 0) > 0 && !seen.has(key)) {
      orderedKeys.push(key);
      seen.add(key);
    }
  }

  return orderedKeys.map((key) => {
    const entry = {
      key,
      label: (key === 'other' && customLabels.other) || HOST_CATEGORY_LABELS[key] || key,
      rawTokens: rawByKey[key]
    };
    const childMap = childrenByKey.get(key);
    if (childMap && childMap.size > 0) {
      const allSorted = Array.from(childMap.entries())
        .filter(([, tok]) => tok > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([cLabel, tok]) => ({ label: cLabel, tokens: tok }));
      if (allSorted.length > 0) {
        entry.allChildren = allSorted;
        entry.children = allSorted.slice(0, 12);
      }
    }
    return entry;
  });
}

function readBreakdownChild(child) {
  return {
    label: shortenChildLabel(child?.label || child?.name || ''),
    type: child?.type ?? child?.tokenType ?? child?.token_type ?? null,
    tokens: toNonNegInt(child?.tokens ?? child?.numTokens ?? child?.num_tokens)
  };
}

function mapHostBreakdownToCategories(hostBreakdown) {
  const items = extractBreakdownArray(hostBreakdown);
  if (!items || items.length === 0) return null;

  const rawByKey = {
    messages_outputs: 0,
    system_prompt: 0,
    builtin_tools: 0,
    mcp_tools: 0,
    skills: 0,
    rules: 0,
    subagents: 0,
    plugins: 0,
    memories: 0,
    other: 0
  };
  const customLabels = {};
  const childrenByKey = new Map();

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const label = String(item.label || item.name || '').trim();
    const itemType = item.type ?? item.tokenType ?? item.token_type ?? null;
    const direct = toNonNegInt(item.tokens ?? item.numTokens ?? item.num_tokens);
    const children = Array.isArray(item.children) ? item.children : [];

    const cat = classifyHostBreakdownLabel(label, itemType);

    if (children.length > 0 && cat === 'builtin_tools') {
      let childSum = 0;
      for (const child of children) {
        const { label: cLabel, type: cType, tokens: cTokens } = readBreakdownChild(child);
        childSum += cTokens;
        if (classifyTokenType(cType) === 'mcp_tools' || /mcp/i.test(cLabel)) {
          rawByKey.mcp_tools += cTokens;
          addChildSummary(childrenByKey, 'mcp_tools', cLabel, cTokens);
        } else {
          rawByKey.builtin_tools += cTokens;
          addChildSummary(childrenByKey, 'builtin_tools', cLabel, cTokens);
        }
      }
      if (direct > childSum) {
        rawByKey.builtin_tools += direct - childSum;
      }
      continue;
    }

    if (cat === 'system_prompt' && children.length > 0) {
      let childSum = 0;
      let splitSum = 0;
      for (const child of children) {
        const { label: cLabel, type: cType, tokens: cTokens } = readBreakdownChild(child);
        childSum += cTokens;
        const childCat = classifyTokenType(cType) || classifySectionTitle(cLabel);
        if (childCat && childCat !== 'system_prompt' && Object.prototype.hasOwnProperty.call(rawByKey, childCat)) {
          rawByKey[childCat] += cTokens;
          splitSum += cTokens;
          addChildSummary(childrenByKey, childCat, cLabel, cTokens);
        } else {
          addChildSummary(childrenByKey, 'system_prompt', cLabel, cTokens);
        }
      }
      const sysRemainder = direct > 0 ? Math.max(0, direct - splitSum) : Math.max(0, childSum - splitSum);
      rawByKey.system_prompt += sysRemainder;
      continue;
    }

    // Legacy combined "Skills & Rules" item with children: split children cleanly into skills vs rules
    if (children.length > 0 && /skill/i.test(label) && /rule/i.test(label)) {
      let childSum = 0;
      for (const child of children) {
        const { label: cLabel, type: cType, tokens: cTokens } = readBreakdownChild(child);
        childSum += cTokens;
        const target =
          classifyTokenType(cType) === 'skills' || /skill/i.test(cLabel) ? 'skills' : 'rules';
        rawByKey[target] += cTokens;
        addChildSummary(childrenByKey, target, cLabel, cTokens);
      }
      if (direct > childSum) {
        rawByKey.rules += direct - childSum;
      }
      continue;
    }

    const childSum = children.reduce(
      (sum, c) => sum + toNonNegInt(c?.tokens ?? c?.numTokens ?? c?.num_tokens),
      0
    );
    const effTokens = direct > 0 ? direct : childSum;
    rawByKey[cat] = (rawByKey[cat] || 0) + effTokens;
    if (
      cat === 'other' &&
      label &&
      !customLabels.other &&
      effTokens > 0 &&
      !/^(?:unspecified|unknown|other)$/i.test(label) &&
      !label.includes('&')
    ) {
      customLabels.other = label;
    }
    for (const child of children) {
      const { label: cLabel, tokens: cTokens } = readBreakdownChild(child);
      if (cTokens > 0) addChildSummary(childrenByKey, cat, cLabel, cTokens);
    }
  }

  const orderedEntries = buildOrderedEntries(rawByKey, childrenByKey, customLabels);
  const rawSum = Object.values(rawByKey).reduce((sum, v) => sum + v, 0);
  if (rawSum <= 0 || orderedEntries.length === 0) return null;

  return { rawByKey, rawSum, entries: orderedEntries };
}

function classifyMessageSourceLabel(rawSource) {
  if (typeof rawSource === 'number') {
    if (rawSource === 1) return 'User';
    if (rawSource === 2) return 'Assistant';
    if (rawSource === 3) return 'System';
    if (rawSource === 4) return 'Tool Outputs';
    return null;
  }
  if (typeof rawSource !== 'string') return null;
  const s = rawSource.trim().toUpperCase();
  if (!s) return null;
  if (s.includes('USER')) return 'User';
  if (s.includes('TOOL') || s.includes('FUNCTION')) return 'Tool Outputs';
  if (s.includes('ASSISTANT') || s.includes('MODEL') || s.includes('PLANNER')) return 'Assistant';
  if (s.includes('SYSTEM')) return 'System';
  return null;
}

function computeRemainingWindow(usedTokens, limit) {
  if (!limit) return { remainingTokens: null, remainingPercent: null };
  const remainingTokens = Math.max(0, limit - usedTokens);
  const remainingPercent = Math.max(0, Math.round(((limit - usedTokens) / limit) * 1000) / 10);
  return { remainingTokens, remainingPercent };
}

function buildUnavailableBreakdown({
  totalTokens,
  isWaterlineEstimated,
  inferredLimit,
  normalizedCompactionLimit,
  normalizedModelMaxLimit,
  promptSplit = null
}) {
  const waterline = computeContextWaterline(totalTokens, inferredLimit, { isEstimated: isWaterlineEstimated });
  const { remainingTokens, remainingPercent } = computeRemainingWindow(totalTokens, waterline.contextLimit);
  return {
    isEstimated: true,
    breakdownSource: 'heuristic',
    breakdownAvailable: false,
    exactPromptTokens: totalTokens,
    compactionLimit: normalizedCompactionLimit,
    modelMaxLimit: normalizedModelMaxLimit,
    remainingTokens,
    remainingPercent,
    promptSplit,
    waterline,
    categories: CONTEXT_CATEGORIES.map((c) => ({
      key: c.key,
      label: c.label,
      tokens: null,
      rawTokens: 0,
      ratio: null,
      percent: null,
      windowPercent: null
    }))
  };
}

function computeContextBreakdown(
  chatModel,
  {
    contextLimit = null,
    compactionLimit = null,
    modelMaxLimit = null,
    postCompact = null,
    tokenBaseChildren = null,
    sectionDetails = null
  } = {}
) {
  const cm = chatModel && typeof chatModel === 'object' ? chatModel : {};
  const usage = cm.usage && typeof cm.usage === 'object' ? cm.usage : {};
  const inputTokens = toNonNegInt(usage.inputTokens ?? usage.input_tokens);
  const cacheReadTokens = toNonNegInt(usage.cacheReadTokens ?? usage.cache_read_tokens);
  const exactPromptTokens = inputTokens + cacheReadTokens;
  const rawLimit = contextLimit ?? compactionLimit ?? extractMaxContextTokens(cm) ?? null;
  const inferredLimit = Number.isFinite(Number(rawLimit)) && Number(rawLimit) > 0 ? Number(rawLimit) : null;
  const normalizedCompactionLimit = toPositiveInt(compactionLimit);
  const normalizedModelMaxLimit = toPositiveInt(modelMaxLimit);

  const hostMapped = mapHostBreakdownToCategories(extractHostBreakdown(cm));

  let activeDefs;
  let rawList;
  let breakdownSource = 'heuristic';
  if (hostMapped) {
    breakdownSource = 'host';
    activeDefs = hostMapped.entries;
    rawList = hostMapped.entries.map((e) => e.rawTokens);
  } else {
    const rawByKey = {
      messages_outputs: 0,
      system_prompt: 0,
      builtin_tools: 0,
      mcp_tools: 0,
      skills: 0,
      rules: 0,
      subagents: 0,
      plugins: 0,
      memories: 0
    };
    const childrenByKey = new Map();

    const sections = cm.promptSections || cm.prompt_sections || [];
    for (const sec of sections) {
      const cat = classifyPromptSection(sec);
      const text = `${sec?.title || ''}\n${sec?.content || ''}`;
      const est = estimateTextTokens(text);
      rawByKey[cat] = (rawByKey[cat] || 0) + est;
      const childLabel = shortenChildLabel(sec?.tokenSource || sec?.token_source || sec?.title || '');
      if (childLabel && est > 0) addChildSummary(childrenByKey, cat, childLabel, est);
    }

    const tools = cm.tools || [];
    for (const tool of tools) {
      const serverName = String(tool?.serverName ?? tool?.server_name ?? '').trim();
      const schema = tool?.jsonSchemaString ?? tool?.json_schema_string ?? '';
      const text = `${tool?.name || ''}\n${tool?.description || ''}\n${schema}`;
      const est = estimateTextTokens(text);
      if (serverName) {
        rawByKey.mcp_tools += est;
        if (est > 0) addChildSummary(childrenByKey, 'mcp_tools', serverName, est);
      } else {
        rawByKey.builtin_tools += est;
        const toolName = String(tool?.name || '').trim();
        if (toolName && est > 0) addChildSummary(childrenByKey, 'builtin_tools', toolName, est);
      }
    }

    const messages = cm.messagePrompts || cm.message_prompts || [];
    for (const msg of messages) {
      const numTokens = toNonNegInt(msg?.numTokens ?? msg?.num_tokens);
      const est = numTokens > 0 ? numTokens : estimateTextTokens(msg?.prompt ?? msg?.content ?? '');
      rawByKey.messages_outputs += est;
      const srcLbl = classifyMessageSourceLabel(msg?.source);
      if (srcLbl && est > 0) addChildSummary(childrenByKey, 'messages_outputs', srcLbl, est);
    }

    const ordered = buildOrderedEntries(rawByKey, childrenByKey);
    activeDefs = ordered;
    rawList = ordered.map((e) => e.rawTokens);
  }

  const rawSum = rawList.reduce((sum, v) => sum + v, 0);
  const checkpointTokens = postCompact && Number(postCompact.tokens) > 0 ? toNonNegInt(postCompact.tokens) : 0;
  const isPostCompact = checkpointTokens > 0;

  if (!isPostCompact && exactPromptTokens > 0 && rawSum === 0) {
    return buildUnavailableBreakdown({
      totalTokens: exactPromptTokens,
      isWaterlineEstimated: false,
      inferredLimit,
      normalizedCompactionLimit,
      normalizedModelMaxLimit,
      promptSplit: {
        cacheReadTokens,
        inputTokens,
        cacheHitRate: cacheReadTokens / exactPromptTokens
      }
    });
  }

  const baseTarget = exactPromptTokens > 0 ? exactPromptTokens : rawSum;
  let scaledList = baseTarget === 0 || rawSum === 0
    ? activeDefs.map(() => 0)
    : allocateProportional(rawList, baseTarget);

  if (isPostCompact) {
    if (rawSum === 0) {
      return buildUnavailableBreakdown({
        totalTokens: checkpointTokens,
        isWaterlineEstimated: true,
        inferredLimit,
        normalizedCompactionLimit,
        normalizedModelMaxLimit,
        promptSplit: null
      });
    }
    const msgIdx = activeDefs.findIndex((c) => c.key === 'messages_outputs');
    if (msgIdx >= 0) {
      scaledList[msgIdx] = checkpointTokens;
    } else {
      activeDefs = [...activeDefs, { key: 'messages_outputs', label: 'Messages' }];
      rawList = [...rawList, checkpointTokens];
      scaledList = [...scaledList, checkpointTokens];
    }
  }

  const finalTotalTokens = isPostCompact
    ? scaledList.reduce((sum, v) => sum + v, 0)
    : baseTarget;

  const waterline = computeContextWaterline(finalTotalTokens, inferredLimit, { isEstimated: isPostCompact });
  const limit = waterline.contextLimit;

  const rawPromptSections = cm.promptSections || cm.prompt_sections || [];
  const rawTools = cm.tools || [];
  const activeSectionDetails =
    sectionDetails instanceof Map
      ? sectionDetails
      : rawPromptSections.length > 0 || rawTools.length > 0
        ? parsePromptSectionDetails(rawPromptSections, rawTools)
        : null;
  const SECTION_ENRICHED_KEYS = new Set(['skills', 'subagents', 'plugins', 'rules', 'mcp_tools']);

  const categories = activeDefs.map((c, idx) => {
    const tokens = scaledList[idx];
    const ratio = finalTotalTokens > 0 ? tokens / finalTotalTokens : 0;
    const catObj = {
      key: c.key,
      label: c.label,
      tokens,
      rawTokens: rawList[idx],
      ratio,
      percent: finalTotalTokens > 0 ? Math.round(ratio * 1000) / 10 : 0,
      windowPercent: limit ? Math.round((tokens / limit) * 1000) / 10 : null
    };
    const fallbackChildren = tokenBaseChildren instanceof Map ? tokenBaseChildren.get(c.key) : null;
    if (Array.isArray(c.children) && c.children.length > 0) {
      catObj.children = c.children;
    } else if (Array.isArray(fallbackChildren) && fallbackChildren.length > 0) {
      catObj.children = fallbackChildren.slice(0, 12);
    }

    const fullHostChildren = Array.isArray(c.allChildren) ? c.allChildren : c.children || [];
    const hasNonRedundantHostChildren =
      fullHostChildren.length > 1 ||
      (fullHostChildren.length === 1 && !isRedundantSingleLabel(fullHostChildren[0].label, c.label));
    const secDesc = activeSectionDetails instanceof Map ? activeSectionDetails.get(c.key) : null;

    let descriptor = null;
    if (c.key === 'messages_outputs') {
      if (isPostCompact && checkpointTokens > 0) {
        descriptor = {
          unit: 'checkpoint',
          entityCount: 1,
          isEstimated: true,
          items: [{ label: 'Compaction Summary (1)', rawWeight: checkpointTokens, isPreamble: false }]
        };
      } else if (breakdownSource === 'host' && fullHostChildren.length > 0) {
        descriptor = aggregateHostMessageChildren(fullHostChildren);
      } else {
        descriptor = aggregateHeuristicMessagePrompts(cm.messagePrompts || cm.message_prompts || []);
      }
    } else if (SECTION_ENRICHED_KEYS.has(c.key)) {
      if (secDesc) {
        descriptor = secDesc;
      } else if (hasNonRedundantHostChildren) {
        descriptor = {
          unit: DEFAULT_UNIT_BY_CATEGORY[c.key] || 'item',
          entityCount: fullHostChildren.length,
          isEstimated: breakdownSource !== 'host' || isPostCompact,
          items: fullHostChildren.map((ch) => ({ label: ch.label, rawWeight: ch.tokens, isPreamble: false }))
        };
      } else if (Array.isArray(fallbackChildren) && fallbackChildren.length > 0) {
        descriptor = {
          unit: DEFAULT_UNIT_BY_CATEGORY[c.key] || 'item',
          entityCount: fallbackChildren.length,
          isEstimated: false,
          items: fallbackChildren.map((ch) => ({ label: ch.label, rawWeight: ch.tokens, isPreamble: false }))
        };
      }
    } else {
      if (hasNonRedundantHostChildren) {
        descriptor = {
          unit: DEFAULT_UNIT_BY_CATEGORY[c.key] || 'item',
          entityCount: fullHostChildren.length,
          isEstimated: breakdownSource !== 'host' || isPostCompact,
          items: fullHostChildren.map((ch) => ({ label: ch.label, rawWeight: ch.tokens, isPreamble: false }))
        };
      } else if (secDesc) {
        descriptor = secDesc;
      } else if (Array.isArray(fallbackChildren) && fallbackChildren.length > 0) {
        descriptor = {
          unit: DEFAULT_UNIT_BY_CATEGORY[c.key] || 'item',
          entityCount: fallbackChildren.length,
          isEstimated: false,
          items: fallbackChildren.map((ch) => ({ label: ch.label, rawWeight: ch.tokens, isPreamble: false }))
        };
      }
    }

    const detail = finalizeCategoryDetail(descriptor, tokens, c.label);
    if (detail) {
      catObj.detail = detail;
    }
    return catObj;
  });

  const isEstimated = isPostCompact || breakdownSource !== 'host';
  const { remainingTokens, remainingPercent } = computeRemainingWindow(finalTotalTokens, limit);
  const promptSplit =
    !isPostCompact && exactPromptTokens > 0
      ? {
          cacheReadTokens,
          inputTokens,
          cacheHitRate: cacheReadTokens / exactPromptTokens
        }
      : null;

  return {
    isEstimated,
    breakdownSource,
    breakdownAvailable: true,
    exactPromptTokens: finalTotalTokens,
    compactionLimit: normalizedCompactionLimit,
    modelMaxLimit: normalizedModelMaxLimit,
    remainingTokens,
    remainingPercent,
    promptSplit,
    waterline,
    categories
  };
}

function computePostCompactContextTokens(hostBreakdownOrChatModel, exactPromptTokens = 0, checkpointTokens = 0) {
  const cpTokens = toNonNegInt(checkpointTokens);
  if (cpTokens <= 0) return toNonNegInt(exactPromptTokens);

  const bd =
    extractHostBreakdown(hostBreakdownOrChatModel) ||
    (extractBreakdownArray(hostBreakdownOrChatModel) ? hostBreakdownOrChatModel : null);
  const hostMapped = mapHostBreakdownToCategories(bd);
  if (!hostMapped) return cpTokens;

  const rawList = hostMapped.entries.map((e) => e.rawTokens);
  const rawSum = hostMapped.rawSum;
  const exact = toNonNegInt(exactPromptTokens);
  const baseTarget = exact > 0 ? exact : rawSum;
  if (baseTarget <= 0 || rawSum <= 0) return cpTokens;

  const scaledList = allocateProportional(rawList, baseTarget);
  let fixedOverhead = 0;
  for (let i = 0; i < hostMapped.entries.length; i++) {
    if (hostMapped.entries[i].key !== 'messages_outputs') {
      fixedOverhead += scaledList[i];
    }
  }
  return fixedOverhead + cpTokens;
}

module.exports = {
  CONTEXT_CATEGORIES,
  HOST_CATEGORY_LABELS,
  PHYSICAL_CATEGORY_ORDER,
  estimateTextTokens,
  allocateProportional,
  computeContextWaterline,
  computePostCompactContextTokens,
  classifyTokenType,
  classifyPromptSection,
  classifyHostBreakdownLabel,
  extractHostBreakdown,
  extractTokenBaseChildren,
  parsePromptSectionDetails,
  mapHostBreakdownToCategories,
  computeContextBreakdown
};
