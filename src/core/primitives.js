'use strict';

/**
 * Shared pure primitive helpers used across core and main modules.
 */

function toNonNegInt(value) {
  if (value === undefined || value === null || value === '') return 0;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function toOptFiniteNum(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toPositiveInt(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

function decodeSecondsNanosObject(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const sec = Number(obj.seconds || 0);
  const nanos = Number(obj.nanos || 0);
  if (!Number.isFinite(sec) || !Number.isFinite(nanos)) return null;
  return sec * 1000 + nanos / 1e6;
}

function toLocalDateKey(ms) {
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function extractMaxContextTokens(cm, raw = null) {
  const candidates = [
    cm?.maxContextTokens,
    cm?.chatStartMetadata?.contextWindowMetadata?.maxContextTokens,
    cm?.chat_start_metadata?.context_window_metadata?.max_context_tokens,
    raw?.maxContextTokens
  ];
  for (const c of candidates) {
    const n = toPositiveInt(c);
    if (n !== null) return n;
  }
  return null;
}

function lruSet(map, key, value, maxEntries) {
  map.delete(key);
  map.set(key, value);
  if (map.size > maxEntries) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

function lruGet(map, key) {
  if (!map.has(key)) return undefined;
  const value = map.get(key);
  map.delete(key);
  map.set(key, value);
  return value;
}

module.exports = {
  toNonNegInt,
  toOptFiniteNum,
  toPositiveInt,
  decodeSecondsNanosObject,
  toLocalDateKey,
  extractMaxContextTokens,
  lruSet,
  lruGet
};
