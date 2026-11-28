'use strict';

/**
 * Prompt-section, tool-schema, GetTokenBase, and message-bucket drilldown parsers
 * for Context hover cards. Pure calculations with zero I/O.
 */

const { toNonNegInt } = require('./primitives');
const {
  estimateTextTokens,
  allocateProportional,
  classifyPromptSection,
  classifyHostBreakdownLabel,
  shortenChildLabel,
  isRedundantSingleLabel
} = require('./context-taxonomy');

const MESSAGE_BUCKET_TITLES = {
  tool: 'Tool Results & Calls',
  assistant: 'Assistant Replies',
  checkpoint: 'Compaction Summary',
  system: 'System Notices',
  user: 'User Messages'
};

function stripOuterXmlTag(text, tagPattern) {
  let s = String(text || '').trim();
  const openRe = new RegExp(`^<(?:${tagPattern})>\\s*`, 'i');
  const closeRe = new RegExp(`\\s*</(?:${tagPattern})>$`, 'i');
  s = s.replace(openRe, '').replace(closeRe, '');
  return s;
}

function parseMcpSectionItems(content, mcpTools = []) {
  const body = stripOuterXmlTag(content, 'mcp_servers');
  const lines = body ? body.split(/\r?\n/) : [];
  const preambleLines = [];
  const servers = new Map();
  let currentServer = null;
  let mode = null;
  let inFence = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      if (currentServer) currentServer.lines.push(line);
      else preambleLines.push(line);
      continue;
    }
    if (!inFence) {
      const hdr = line.match(/^#\s+(.+?)\s*$/);
      if (hdr) {
        const name = hdr[1].trim();
        let entry = servers.get(name);
        if (!entry) {
          entry = { name, eagerCount: 0, lazyCount: 0, lines: [], schemaWeight: 0 };
          servers.set(name, entry);
        }
        currentServer = entry;
        currentServer.lines.push(line);
        mode = null;
        continue;
      }
    }
    if (!currentServer) {
      preambleLines.push(line);
      continue;
    }
    currentServer.lines.push(line);
    if (/^eager\s*:\s*$/i.test(trimmed)) {
      mode = 'eager';
    } else if (/^lazy\s*:\s*$/i.test(trimmed)) {
      mode = 'lazy';
    } else if (trimmed && !inFence) {
      if (mode === 'eager') currentServer.eagerCount++;
      else if (mode === 'lazy') currentServer.lazyCount++;
    }
  }

  const schemaCountByServer = new Map();
  for (const tool of Array.isArray(mcpTools) ? mcpTools : []) {
    const serverName = String(tool?.serverName ?? tool?.server_name ?? '').trim();
    if (!serverName) continue;
    const schema = tool?.jsonSchemaString ?? tool?.json_schema_string ?? '';
    const w = estimateTextTokens(`${tool?.name || ''}\n${tool?.description || ''}\n${schema}`);
    if (w <= 0) continue;
    schemaCountByServer.set(serverName, (schemaCountByServer.get(serverName) || 0) + 1);
    let entry = servers.get(serverName);
    if (!entry) {
      entry = { name: serverName, eagerCount: 0, lazyCount: 0, lines: [], schemaWeight: 0 };
      servers.set(serverName, entry);
    }
    entry.schemaWeight += w;
  }

  const items = [];
  const preambleWeight = estimateTextTokens(preambleLines.join('\n').trim());
  if (preambleWeight > 0) {
    items.push({ label: 'MCP instructions', rawWeight: preambleWeight, isPreamble: true });
  }

  for (const entry of servers.values()) {
    const schemaCnt = schemaCountByServer.get(entry.name) || 0;
    const eagerCnt = Math.max(entry.eagerCount, schemaCnt);
    const lazyCnt = entry.lazyCount;
    const modeParts = [];
    if (eagerCnt > 0) modeParts.push(`${eagerCnt} eager`);
    if (lazyCnt > 0) modeParts.push(`${lazyCnt} lazy`);
    const label = modeParts.length > 0 ? `${entry.name} · ${modeParts.join(', ')}` : entry.name;
    const textWeight = estimateTextTokens(entry.lines.join('\n').trim());
    const rawWeight = textWeight + entry.schemaWeight;
    if (rawWeight > 0) {
      items.push({ label, rawWeight, isPreamble: false });
    }
  }

  const serverCount = servers.size;
  if (items.length === 0) return null;
  return {
    unit: 'server',
    entityCount: serverCount,
    isEstimated: true,
    items
  };
}

function parseBulletDirectorySection(content, { tagName, listHeaderRe, preambleLabel, unit }) {
  const body = stripOuterXmlTag(content, tagName);
  if (!body) return null;
  const lines = body.split(/\r?\n/);
  const preambleLines = [];
  const entities = new Map();
  let inList = !listHeaderRe;
  let currentKey = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!inList && listHeaderRe && listHeaderRe.test(trimmed)) {
      inList = true;
      preambleLines.push(line);
      continue;
    }
    if (inList) {
      const bullet = line.match(/^-\s+([^\s(:]+)(?:\s*\([^)]*\))?\s*:\s*(.*)$/);
      if (bullet) {
        const name = bullet[1].trim();
        currentKey = name;
        const prev = entities.get(name) || [];
        prev.push(line);
        entities.set(name, prev);
        continue;
      }
      if (!trimmed) {
        currentKey = null;
        continue;
      }
      if (currentKey && !/^#{1,3}\s+/.test(trimmed) && !/^After launching a subagent/i.test(trimmed)) {
        entities.get(currentKey).push(line);
        continue;
      }
      currentKey = null;
    }
    preambleLines.push(line);
  }

  if (entities.size === 0) return null;
  const items = [];
  const preambleWeight = estimateTextTokens(preambleLines.join('\n').trim());
  if (preambleWeight > 0) {
    items.push({ label: preambleLabel, rawWeight: preambleWeight, isPreamble: true });
  }
  for (const [name, entryLines] of entities.entries()) {
    const w = estimateTextTokens(entryLines.join('\n').trim());
    if (w > 0) items.push({ label: name, rawWeight: w, isPreamble: false });
  }
  return {
    unit,
    entityCount: entities.size,
    isEstimated: true,
    items
  };
}

function parsePluginsSectionItems(content) {
  const body = stripOuterXmlTag(content, 'featured_plugins');
  if (!body) return null;
  const lines = body.split(/\r?\n/);
  const preambleLines = [];
  const shelves = new Map();
  let inShelves = false;
  let currentShelf = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!inShelves) {
      preambleLines.push(line);
      if (/^Shelves,\s*each as\b/i.test(trimmed)) {
        inShelves = true;
      }
      continue;
    }
    if (!trimmed) continue;
    const shelfMatch = !trimmed.startsWith('-') && line.match(/^([^-\s][^:\r\n]{1,60}):\s+(.+)$/);
    if (shelfMatch) {
      currentShelf = shelfMatch[1].trim();
      const prev = shelves.get(currentShelf) || [];
      prev.push(line);
      shelves.set(currentShelf, prev);
      continue;
    }
    if (currentShelf) {
      shelves.get(currentShelf).push(line);
    } else {
      preambleLines.push(line);
    }
  }

  if (shelves.size === 0) return null;
  const items = [];
  const preambleWeight = estimateTextTokens(preambleLines.join('\n').trim());
  if (preambleWeight > 0) {
    items.push({ label: 'Catalog guidelines', rawWeight: preambleWeight, isPreamble: true });
  }
  for (const [name, shelfLines] of shelves.entries()) {
    const w = estimateTextTokens(shelfLines.join('\n').trim());
    if (w > 0) items.push({ label: name, rawWeight: w, isPreamble: false });
  }
  return {
    unit: 'shelf',
    entityCount: shelves.size,
    isEstimated: true,
    items
  };
}

function disambiguatePathLabels(rawPaths) {
  const parsed = rawPaths.map((raw) => {
    const s = String(raw || '').trim();
    const parts = s.split(/[\\/]+/).filter(Boolean);
    const base = parts[parts.length - 1] || s || 'Rule';
    const parent = parts.length >= 2 ? parts[parts.length - 2] : '';
    return { raw: s, base, parent };
  });
  const baseCounts = new Map();
  for (const p of parsed) {
    baseCounts.set(p.base, (baseCounts.get(p.base) || 0) + 1);
  }
  return parsed.map((p) =>
    (baseCounts.get(p.base) || 0) > 1 && p.parent ? `${p.parent}/${p.base}` : p.base
  );
}

function parseRulesSectionItems(content) {
  const body = stripOuterXmlTag(content, 'user_rules');
  if (!body) return null;
  const ruleRe = /<RULE\[([^\]]+)\]>([\s\S]*?)<\/RULE\[[^\]]*\]>/g;
  const rawRules = [];
  let remainder = '';
  let lastIdx = 0;
  let m;
  while ((m = ruleRe.exec(body)) !== null) {
    remainder += body.slice(lastIdx, m.index);
    rawRules.push({ path: m[1].trim(), fullText: m[0] });
    lastIdx = m.index + m[0].length;
  }
  remainder += body.slice(lastIdx);

  if (rawRules.length === 0) return null;
  const labels = disambiguatePathLabels(rawRules.map((r) => r.path));
  const mergedRules = new Map();
  for (let i = 0; i < rawRules.length; i++) {
    const lbl = labels[i];
    const w = estimateTextTokens(rawRules[i].fullText);
    if (w > 0) mergedRules.set(lbl, (mergedRules.get(lbl) || 0) + w);
  }

  const items = [];
  const preambleWeight = estimateTextTokens(remainder.trim());
  if (preambleWeight > 0) {
    items.push({ label: 'Rule preamble', rawWeight: preambleWeight, isPreamble: true });
  }
  for (const [label, rawWeight] of mergedRules.entries()) {
    items.push({ label, rawWeight, isPreamble: false });
  }
  return {
    unit: 'file',
    entityCount: mergedRules.size,
    isEstimated: true,
    items
  };
}

function parseMemoriesSectionItems(content) {
  const body = stripOuterXmlTag(content, 'memories|knowledge_items|knowledge');
  if (!body) return null;

  const tagRe = /<(?:MEMORY|KNOWLEDGE|ITEM)\[([^\]]+)\]>([\s\S]*?)<\/(?:MEMORY|KNOWLEDGE|ITEM)\[[^\]]*\]>/gi;
  const tagged = [];
  let m;
  while ((m = tagRe.exec(body)) !== null) {
    const w = estimateTextTokens(m[0]);
    if (w > 0) tagged.push({ label: shortenChildLabel(m[1]), rawWeight: w, isPreamble: false });
  }
  if (tagged.length > 0) {
    return { unit: 'item', entityCount: tagged.length, isEstimated: true, items: tagged };
  }

  const lines = body.split(/\r?\n/);
  const sections = new Map();
  let current = null;
  for (const line of lines) {
    const hdr = line.match(/^#{1,3}\s+(.+?)\s*$/);
    if (hdr) {
      current = hdr[1].trim();
      if (!sections.has(current)) sections.set(current, []);
      sections.get(current).push(line);
    } else if (current) {
      sections.get(current).push(line);
    }
  }
  if (sections.size >= 2 || (sections.size === 1 && !isRedundantSingleLabel(Array.from(sections.keys())[0], 'Memories'))) {
    const items = [];
    for (const [lbl, secLines] of sections.entries()) {
      const w = estimateTextTokens(secLines.join('\n').trim());
      if (w > 0) items.push({ label: lbl, rawWeight: w, isPreamble: false });
    }
    if (items.length > 0) {
      return { unit: 'item', entityCount: items.length, isEstimated: true, items };
    }
  }
  return null;
}

/**
 * Parse raw `promptSections` and `tools` into compact category drill-down descriptors
 * (`< 2 KB` total) so raw prompt text need never stay cached in memory.
 */
function parsePromptSectionDetails(promptSections = [], tools = []) {
  const details = new Map();
  const secs = Array.isArray(promptSections) ? promptSections : [];
  const toolList = Array.isArray(tools) ? tools : [];

  const textByCat = new Map();
  const sysItems = new Map();
  for (const sec of secs) {
    if (!sec || typeof sec !== 'object') continue;
    const cat = classifyPromptSection(sec);
    if (cat === 'system_prompt') {
      const lbl = shortenChildLabel(sec.tokenSource || sec.token_source || sec.title || '');
      const w = estimateTextTokens(`${sec.title || ''}\n${sec.content || ''}`);
      if (lbl && w > 0) sysItems.set(lbl, (sysItems.get(lbl) || 0) + w);
    } else {
      const prev = textByCat.get(cat) || [];
      prev.push(String(sec.content || ''));
      textByCat.set(cat, prev);
    }
  }

  if (sysItems.size > 0) {
    const items = Array.from(sysItems.entries()).map(([label, rawWeight]) => ({
      label,
      rawWeight,
      isPreamble: false
    }));
    details.set('system_prompt', {
      unit: 'section',
      entityCount: items.length,
      isEstimated: true,
      items
    });
  }

  const mcpTools = [];
  const builtinTools = new Map();
  for (const tool of toolList) {
    if (!tool || typeof tool !== 'object') continue;
    const serverName = String(tool.serverName ?? tool.server_name ?? '').trim();
    if (serverName) {
      mcpTools.push(tool);
    } else {
      const name = String(tool.name || '').trim();
      const schema = tool.jsonSchemaString ?? tool.json_schema_string ?? '';
      const w = estimateTextTokens(`${name}\n${tool.description || ''}\n${schema}`);
      if (name && w > 0) builtinTools.set(name, (builtinTools.get(name) || 0) + w);
    }
  }

  if (builtinTools.size > 0) {
    const items = Array.from(builtinTools.entries()).map(([label, rawWeight]) => ({
      label,
      rawWeight,
      isPreamble: false
    }));
    details.set('builtin_tools', {
      unit: 'tool',
      entityCount: items.length,
      isEstimated: true,
      items
    });
  }

  const mcpContent = (textByCat.get('mcp_tools') || []).join('\n');
  if (mcpContent || mcpTools.length > 0) {
    const parsed = parseMcpSectionItems(mcpContent, mcpTools);
    if (parsed) details.set('mcp_tools', parsed);
  }

  const subContent = (textByCat.get('subagents') || []).join('\n');
  if (subContent) {
    const parsed = parseBulletDirectorySection(subContent, {
      tagName: 'subagents',
      listHeaderRe: /^Available subagents\s*:/i,
      preambleLabel: 'Orchestration guide',
      unit: 'agent'
    });
    if (parsed) details.set('subagents', parsed);
  }

  const skillsContent = (textByCat.get('skills') || []).join('\n');
  if (skillsContent) {
    const parsed = parseBulletDirectorySection(skillsContent, {
      tagName: 'skills',
      listHeaderRe: /^Available skills\s*:/i,
      preambleLabel: 'Skills guide',
      unit: 'skill_loaded'
    });
    if (parsed) details.set('skills', parsed);
  }

  const pluginsContent = (textByCat.get('plugins') || []).join('\n');
  if (pluginsContent) {
    const parsed = parsePluginsSectionItems(pluginsContent);
    if (parsed) details.set('plugins', parsed);
  }

  const rulesContent = (textByCat.get('rules') || []).join('\n');
  if (rulesContent) {
    const parsed = parseRulesSectionItems(rulesContent);
    if (parsed) details.set('rules', parsed);
  }

  const memContent = (textByCat.get('memories') || []).join('\n');
  if (memContent) {
    const parsed = parseMemoriesSectionItems(memContent);
    if (parsed) details.set('memories', parsed);
  }

  return details;
}

function formatCategoryCountLabel(unit, count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (unit === 'skill_loaded') return `${n} loaded`;
  if (unit === 'shelf') return `${n} ${n === 1 ? 'shelf' : 'shelves'}`;
  if (unit === 'section') return `${n} ${n === 1 ? 'section' : 'sections'}`;
  if (unit === 'server') return `${n} ${n === 1 ? 'server' : 'servers'}`;
  if (unit === 'agent') return `${n} ${n === 1 ? 'agent' : 'agents'}`;
  if (unit === 'file') return `${n} ${n === 1 ? 'file' : 'files'}`;
  if (unit === 'tool') return `${n} ${n === 1 ? 'tool' : 'tools'}`;
  if (unit === 'step') return `${n} ${n === 1 ? 'step' : 'steps'}`;
  if (unit === 'message') return `${n} ${n === 1 ? 'message' : 'messages'}`;
  if (unit === 'checkpoint') return `${n} ${n === 1 ? 'checkpoint' : 'checkpoints'}`;
  return `${n} ${n === 1 ? 'item' : 'items'}`;
}

function classifyHostMessageStepBucket(rawLabel) {
  const s = String(rawLabel || '').trim();
  const kind = s.replace(/^\d+\s*:\s*/, '').trim().toUpperCase();
  if (!kind) return 'tool';
  if (kind.includes('CHECKPOINT') || kind.includes('COMPACT') || kind.includes('SUMMARY')) return 'checkpoint';
  if (kind.includes('USER')) return 'user';
  if (
    kind.includes('PLANNER_RESPONSE') ||
    kind.includes('MODEL_RESPONSE') ||
    kind.includes('ASSISTANT') ||
    kind.includes('THOUGHT') ||
    kind.includes('THINKING')
  ) {
    return 'assistant';
  }
  if (
    kind.includes('SYSTEM') ||
    kind.includes('EPHEMERAL') ||
    kind.includes('NOTICE') ||
    kind.includes('ERROR')
  ) {
    return 'system';
  }
  return 'tool';
}

function classifyMessagePromptBucket(msg) {
  const prompt = String(msg?.prompt ?? msg?.content ?? '');
  if (prompt.startsWith('<CONTEXT_SUMMARY>')) return 'checkpoint';
  const raw = msg?.source;
  if (typeof raw === 'number') {
    if (raw === 1) return 'user';
    if (raw === 2) return 'assistant';
    if (raw === 3) return 'system';
    if (raw === 4) return 'tool';
  }
  const s = String(raw || '').trim().toUpperCase();
  if (s.includes('USER')) return 'user';
  if (s.includes('ASSISTANT') || s.includes('MODEL') || s.includes('PLANNER')) return 'assistant';
  if (s.includes('SYSTEM')) return 'system';
  if (s.includes('TOOL') || s.includes('FUNCTION')) return 'tool';
  return 'tool';
}

function aggregateHostMessageChildren(rawChildren = []) {
  const buckets = new Map();
  let totalSteps = 0;
  for (const child of Array.isArray(rawChildren) ? rawChildren : []) {
    const tok = toNonNegInt(child?.tokens);
    if (tok <= 0) continue;
    const bKey = classifyHostMessageStepBucket(child?.label);
    const cur = buckets.get(bKey) || { count: 0, tokens: 0 };
    cur.count += 1;
    cur.tokens += tok;
    buckets.set(bKey, cur);
    totalSteps += 1;
  }
  if (totalSteps === 0) return null;
  const items = Array.from(buckets.entries()).map(([bKey, info]) => ({
    label: `${MESSAGE_BUCKET_TITLES[bKey]} (${info.count})`,
    rawWeight: info.tokens,
    isPreamble: false
  }));
  return {
    unit: 'step',
    entityCount: totalSteps,
    isEstimated: false,
    items
  };
}

function aggregateHeuristicMessagePrompts(messages = []) {
  const buckets = new Map();
  let totalMsgs = 0;
  for (const msg of Array.isArray(messages) ? messages : []) {
    const numTokens = toNonNegInt(msg?.numTokens ?? msg?.num_tokens);
    const est = numTokens > 0 ? numTokens : estimateTextTokens(msg?.prompt ?? msg?.content ?? '');
    if (est <= 0) continue;
    const bKey = classifyMessagePromptBucket(msg);
    const cur = buckets.get(bKey) || { count: 0, tokens: 0 };
    cur.count += 1;
    cur.tokens += est;
    buckets.set(bKey, cur);
    totalMsgs += 1;
  }
  if (totalMsgs === 0) return null;
  const items = Array.from(buckets.entries()).map(([bKey, info]) => ({
    label: `${MESSAGE_BUCKET_TITLES[bKey]} (${info.count})`,
    rawWeight: info.tokens,
    isPreamble: false
  }));
  return {
    unit: 'message',
    entityCount: totalMsgs,
    isEstimated: true,
    items
  };
}

function finalizeCategoryDetail(descriptor, targetTokens, categoryLabel) {
  if (!descriptor || !Array.isArray(descriptor.items) || descriptor.items.length === 0) return null;
  const totalTok = toNonNegInt(targetTokens);
  if (totalTok <= 0) return null;

  const valid = descriptor.items.filter((it) => it && it.label && toNonNegInt(it.rawWeight) > 0);
  if (valid.length === 0) return null;
  if (valid.length === 1 && isRedundantSingleLabel(valid[0].label, categoryLabel)) {
    return null;
  }

  const allocated = allocateProportional(
    valid.map((it) => toNonNegInt(it.rawWeight)),
    totalTok
  );
  const nonPreambleCount = valid.filter((it) => !it.isPreamble).length;
  const deferPreambleToOverflow = nonPreambleCount >= 6;
  const combined = valid
    .map((it, i) => ({
      label: it.label,
      tokens: allocated[i],
      isPreamble: Boolean(it.isPreamble)
    }))
    .filter((it) => it.tokens > 0)
    .sort((a, b) => {
      if (deferPreambleToOverflow && a.isPreamble !== b.isPreamble) {
        return a.isPreamble ? 1 : -1;
      }
      return b.tokens - a.tokens || a.label.localeCompare(b.label);
    });

  if (combined.length === 0) return null;
  if (combined.length === 1 && isRedundantSingleLabel(combined[0].label, categoryLabel)) {
    return null;
  }

  const topItems = combined.slice(0, 6).map(({ label, tokens }) => ({ label, tokens }));
  const overflow = combined.slice(6);
  const moreTokens = overflow.reduce((sum, it) => sum + it.tokens, 0);

  let moreCount = 0;
  let moreLabel = '';
  if (overflow.length > 0) {
    const overflowEntities = overflow.filter((it) => !it.isPreamble).length;
    const hasOverflowPreamble = overflow.some((it) => it.isPreamble);
    if (hasOverflowPreamble && overflowEntities > 0) {
      moreCount = overflowEntities;
      moreLabel = `+${overflowEntities} more (incl. guide)`;
    } else {
      moreCount = overflow.length;
      moreLabel = `+${overflow.length} more`;
    }
  }

  const entityCount =
    Number.isFinite(descriptor.entityCount) && descriptor.entityCount > 0
      ? descriptor.entityCount
      : combined.filter((it) => !it.isPreamble).length || combined.length;

  return {
    countLabel: formatCategoryCountLabel(descriptor.unit || 'item', entityCount),
    isEstimated: Boolean(descriptor.isEstimated),
    items: topItems,
    moreCount,
    moreLabel,
    moreTokens
  };
}

function extractTokenBaseChildren(tokenBaseResponse) {
  const base = tokenBaseResponse?.customizationTokenBase || tokenBaseResponse;
  const groups = Array.isArray(base?.groups) ? base.groups : [];
  if (!groups.length) return null;
  const out = new Map();
  for (const group of groups) {
    if (!group || typeof group !== 'object') continue;
    const catKey = classifyHostBreakdownLabel(group.name || group.label || '', group.type ?? group.tokenType ?? null);
    const children = Array.isArray(group.children) ? group.children : [];
    if (!children.length) continue;
    const list = [];
    for (const child of children) {
      if (!child || typeof child !== 'object') continue;
      const cLabel = shortenChildLabel(child.name || child.label || '');
      const cTokens = toNonNegInt(child.numTokens ?? child.num_tokens ?? child.tokens);
      if (cLabel && cTokens > 0) {
        list.push({ label: cLabel, tokens: cTokens });
      }
    }
    if (list.length > 0) {
      const existing = out.get(catKey) || [];
      out.set(catKey, existing.concat(list));
    }
  }
  for (const [k, list] of out.entries()) {
    const merged = new Map();
    for (const item of list) {
      merged.set(item.label, (merged.get(item.label) || 0) + item.tokens);
    }
    out.set(
      k,
      Array.from(merged.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([label, tokens]) => ({ label, tokens }))
    );
  }
  return out.size > 0 ? out : null;
}

module.exports = {
  parsePromptSectionDetails,
  extractTokenBaseChildren,
  aggregateHostMessageChildren,
  aggregateHeuristicMessagePrompts,
  finalizeCategoryDetail
};
