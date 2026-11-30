'use strict';

/**
 * Context category taxonomy, token-type classification, and proportional allocation helpers.
 */

const CONTEXT_CATEGORIES = [
  { key: 'system_prompt', label: 'System Prompt' },
  { key: 'mcp_tools', label: 'MCP Tools' },
  { key: 'subagents', label: 'Subagents' },
  { key: 'skills', label: 'Skills' },
  { key: 'plugins', label: 'Plugins' },
  { key: 'rules', label: 'Rules' },
  { key: 'memories', label: 'Memories' },
  { key: 'builtin_tools', label: 'Built-in Tools' },
  { key: 'messages_outputs', label: 'Messages' }
];

const HOST_CATEGORY_LABELS = {
  system_prompt: 'System Prompt',
  mcp_tools: 'MCP Tools',
  subagents: 'Subagents',
  skills: 'Skills',
  plugins: 'Plugins',
  rules: 'Rules',
  memories: 'Memories',
  other: 'Other',
  builtin_tools: 'Built-in Tools',
  messages_outputs: 'Messages'
};

const PHYSICAL_CATEGORY_ORDER = [
  'system_prompt',
  'mcp_tools',
  'subagents',
  'skills',
  'plugins',
  'rules',
  'memories',
  'other',
  'builtin_tools',
  'messages_outputs'
];

const TOKEN_TYPE_STRING_MAP = {
  TOKEN_TYPE_SYSTEM_PROMPT: 'system_prompt',
  TOKEN_TYPE_CHAT_MESSAGES: 'messages_outputs',
  TOKEN_TYPE_MESSAGES: 'messages_outputs',
  TOKEN_TYPE_TOOLS: 'builtin_tools',
  TOKEN_TYPE_BUILTIN_TOOLS: 'builtin_tools',
  TOKEN_TYPE_MCP_TOOLS: 'mcp_tools',
  TOKEN_TYPE_SKILLS: 'skills',
  TOKEN_TYPE_RULES: 'rules',
  TOKEN_TYPE_SUBAGENTS: 'subagents',
  TOKEN_TYPE_PLUGINS: 'plugins',
  TOKEN_TYPE_MEMORIES: 'memories',
  TOKEN_TYPE_MEMORY: 'memories',
  TOKEN_TYPE_WORKFLOWS: 'other',
  TOKEN_TYPE_FLOWS: 'other'
};

const TOKEN_TYPE_NUM_MAP = {
  1: 'system_prompt',
  2: 'builtin_tools',
  3: 'rules',
  4: 'mcp_tools',
  5: 'skills',
  6: 'subagents',
  7: 'messages_outputs',
  8: 'other',
  9: 'plugins',
  10: 'other'
};

const DEFAULT_UNIT_BY_CATEGORY = {
  system_prompt: 'section',
  mcp_tools: 'server',
  subagents: 'agent',
  skills: 'skill_loaded',
  plugins: 'shelf',
  rules: 'file',
  memories: 'item',
  other: 'item',
  builtin_tools: 'tool',
  messages_outputs: 'step'
};

const REDUNDANT_SINGLE_LABELS = new Set([
  'system prompt',
  'system_prompt',
  'mcp tools',
  'mcp_tools',
  'mcp_servers',
  'subagents',
  'skills',
  'available_skills',
  'plugins',
  'featured_plugins',
  'rules',
  'user_rules',
  'memories',
  'knowledge_items',
  'other',
  'unspecified',
  'unknown',
  'tools',
  'built-in tools',
  'builtin_tools',
  'messages',
  'chat messages',
  'messages_outputs',
  'item'
]);

/**
 * Fast CJK-aware token heuristic (~0.25 tok/ASCII char, ~0.65 tok/CJK char).
 */
function estimateTextTokens(text) {
  if (!text || typeof text !== 'string') return 0;
  let asciiCount = 0;
  let nonAsciiCount = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) <= 0x7f) asciiCount++;
    else nonAsciiCount++;
  }
  return Math.round(asciiCount * 0.25 + nonAsciiCount * 0.65);
}

function allocateProportional(rawValues, targetTotal) {
  const totalRaw = rawValues.reduce((sum, v) => sum + v, 0);
  if (targetTotal <= 0 || totalRaw <= 0) return rawValues.map(() => 0);

  const exacts = rawValues.map((v) => (v / totalRaw) * targetTotal);
  const floors = exacts.map((v) => Math.floor(v));
  let remainder = targetTotal - floors.reduce((sum, v) => sum + v, 0);

  if (remainder > 0) {
    const order = exacts
      .map((v, idx) => ({ idx, frac: v - floors[idx] }))
      .sort((a, b) => b.frac - a.frac || a.idx - b.idx);
    for (let i = 0; i < remainder; i++) {
      floors[order[i % order.length].idx]++;
    }
  }
  return floors;
}

function classifyTokenType(rawType) {
  if (rawType === undefined || rawType === null || rawType === '') return null;
  if (typeof rawType === 'number') {
    return TOKEN_TYPE_NUM_MAP[rawType] || null;
  }
  const typeStr = String(rawType).trim().toUpperCase();
  if (!typeStr) return null;
  if (TOKEN_TYPE_STRING_MAP[typeStr]) return TOKEN_TYPE_STRING_MAP[typeStr];
  if (TOKEN_TYPE_STRING_MAP[`TOKEN_TYPE_${typeStr}`]) {
    return TOKEN_TYPE_STRING_MAP[`TOKEN_TYPE_${typeStr}`];
  }
  if (/^\d+$/.test(typeStr)) return TOKEN_TYPE_NUM_MAP[Number(typeStr)] || null;
  return null;
}

function classifySectionTitle(title) {
  const t = String(title || '').trim().toLowerCase();
  if (!t) return null;
  if (t.includes('mcp') || t.includes('model context protocol')) return 'mcp_tools';
  if (/^skills?$|^(?:available_)?skills?$|\bskills?\b/.test(t)) return 'skills';
  if (/^(?:user_)?rules?$|^(?:agents|gemini)_md$|\b(?:user_rules|rules)\b/.test(t)) return 'rules';
  if (/subagents?|custom_agents?/.test(t)) return 'subagents';
  if (/(?:featured_)?plugins?/.test(t)) return 'plugins';
  if (/memor(?:y|ies)|knowledge_items?/.test(t)) return 'memories';
  return null;
}

function classifyPromptSection(section) {
  if (!section || typeof section !== 'object') return 'system_prompt';
  const rawType = section.tokenType ?? section.token_type ?? 0;
  const byType = classifyTokenType(rawType);
  if (byType && byType !== 'system_prompt') return byType;

  const byTitle = classifySectionTitle(section.title);
  if (byTitle) return byTitle;
  return 'system_prompt';
}

function classifyHostBreakdownLabel(label, rawType = null) {
  const byType = classifyTokenType(rawType);
  const s = String(label || '').trim().toLowerCase();
  if (byType && byType !== 'system_prompt' && byType !== 'other') return byType;
  if (byType === 'system_prompt') {
    const byTitle = classifySectionTitle(s);
    return byTitle || 'system_prompt';
  }
  if (!s) return 'other';
  if (s.includes('mcp') || s.includes('model context protocol')) return 'mcp_tools';
  if (s.includes('skill') && !s.includes('rule')) return 'skills';
  if (s.includes('rule')) return 'rules';
  if (s.includes('subagent') || s.includes('custom agent')) return 'subagents';
  if (s.includes('plugin')) return 'plugins';
  if (s.includes('memor') || s.includes('knowledge')) return 'memories';
  if (s.includes('system')) return 'system_prompt';
  if (s.includes('tool')) return 'builtin_tools';
  if (s.includes('message') || s.includes('chat')) return 'messages_outputs';
  if (s === 'unspecified' || s === 'unknown' || s === 'other') return 'other';
  return 'other';
}

function shortenChildLabel(rawLabel) {
  const s = String(rawLabel || '').trim();
  if (!s) return '';
  if (s.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(s)) {
    const parts = s.split(/[\\/]+/).filter(Boolean);
    return parts[parts.length - 1] || s;
  }
  return s;
}

function isRedundantSingleLabel(itemLabel, categoryLabel = '') {
  const norm = String(itemLabel || '').trim().toLowerCase();
  if (!norm) return true;
  if (REDUNDANT_SINGLE_LABELS.has(norm)) return true;
  const catNorm = String(categoryLabel || '').trim().toLowerCase();
  return Boolean(catNorm && norm === catNorm);
}

module.exports = {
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
};
