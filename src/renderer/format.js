(function (root, factory) {
  const theme =
    typeof module === 'object' && module.exports
      ? require('./theme')
      : root.__AgyPitotModules.theme;
  const api = factory(theme);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.format = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (theme) {
  'use strict';

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTokensCompact(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    const n = Math.max(0, Number(value));
    if (n < 1000) return String(Math.round(n));
    if (n < 100000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
    if (n < 1000000) return `${Math.round(n / 1000)}K`;
    if (n < 100000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
    if (n < 1000000000) return `${Math.round(n / 1000000)}M`;
    return `${(n / 1000000000).toFixed(1).replace(/\.0$/, '')}B`;
  }

  function formatTokensOneDecimal(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    const n = Math.max(0, Number(value));
    if (n < 1000000) return `${(n / 1000).toFixed(1)}K`;
    if (n < 1000000000) return `${(n / 1000000).toFixed(1)}M`;
    return `${(n / 1000000000).toFixed(1)}B`;
  }

  function formatDetailTokens(value, { isEstimated = false } = {}) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    const n = Math.max(0, Math.round(Number(value)));
    const prefix = isEstimated && n > 0 ? '≈' : '';
    if (n < 1000) return `${prefix}${n}`;
    if (n < 999950) return `${prefix}${(n / 1000).toFixed(1)}K`;
    if (n < 999950000) return `${prefix}${(n / 1000000).toFixed(1)}M`;
    return `${prefix}${(n / 1000000000).toFixed(1)}B`;
  }

  function formatContextPercentOneDecimal(waterline) {
    if (!waterline) return null;
    if (waterline.ratio !== null && waterline.ratio !== undefined && Number.isFinite(Number(waterline.ratio))) {
      return `${(Math.max(0, Number(waterline.ratio)) * 100).toFixed(1)}%`;
    }
    if (waterline.percent !== null && waterline.percent !== undefined && Number.isFinite(Number(waterline.percent))) {
      return `${Math.max(0, Number(waterline.percent)).toFixed(1)}%`;
    }
    return null;
  }

  function formatUsd(costUsd, { isPriced = true, hasUnpriced = false } = {}) {
    if (!isPriced || costUsd === null || costUsd === undefined || !Number.isFinite(Number(costUsd))) {
      return 'Unpriced';
    }
    const n = Math.max(0, Number(costUsd));
    const suffix = hasUnpriced ? '*' : '';
    if (n > 0 && n < 0.01) return `<$0.01${suffix}`;
    return `$${n.toFixed(2)}${suffix}`;
  }

  function formatDurationCompact(ms) {
    if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '—';
    const v = Math.max(0, Number(ms));
    if (v < 1000) return `${Math.round(v)}ms`;
    const sec = v / 1000;
    if (sec < 60) return `${sec.toFixed(1).replace(/\.0$/, '')}s`;
    const totalMin = Math.floor(sec / 60);
    const remSec = Math.round(sec % 60);
    if (totalMin < 60) return remSec > 0 ? `${totalMin}m ${remSec}s` : `${totalMin}m`;
    const hours = Math.floor(totalMin / 60);
    const remMin = totalMin % 60;
    return remMin > 0 ? `${hours}h ${remMin}m` : `${hours}h`;
  }

  function formatDurationHm(ms) {
    if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '—';
    const v = Math.max(0, Number(ms));
    if (v === 0) return '0m';
    if (v < 60000) return '<1m';
    const totalMin = Math.round(v / 60000);
    if (totalMin < 60) return `${totalMin}m`;
    const hours = Math.floor(totalMin / 60);
    const remMin = totalMin % 60;
    return remMin > 0 ? `${hours}h ${remMin}m` : `${hours}h`;
  }

  function formatPercent(ratio, digits = 0) {
    if (ratio === null || ratio === undefined || !Number.isFinite(Number(ratio))) return '—';
    return `${(Number(ratio) * 100).toFixed(digits)}%`;
  }

  function formatTimeHHMM(ms) {
    if (!Number.isFinite(Number(ms))) return '—';
    const d = new Date(Number(ms));
    if (Number.isNaN(d.getTime())) return '—';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function formatDateShort(dateKey) {
    const m = String(dateKey || '').match(/^\d{4}-(\d{2})-(\d{2})$/);
    if (!m) return String(dateKey || '—');
    return `${MONTHS[Number(m[1]) - 1] || m[1]} ${Number(m[2])}`;
  }

  function formatRelativeAge(timestampMs, nowMs = Date.now()) {
    const ts = Number(timestampMs);
    const now = Number(nowMs);
    if (!Number.isFinite(ts) || ts <= 0 || !Number.isFinite(now)) return '—';
    const diffMs = now - ts;
    if (diffMs < -60000) return '—';
    if (diffMs < 60000) return '<1m ago';
    const mins = Math.floor(diffMs / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }

  function formatMonthDayTime(ms) {
    if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '—';
    const d = new Date(Number(ms));
    if (Number.isNaN(d.getTime())) return '—';
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${MONTHS[d.getMonth()]} ${d.getDate()} ${hh}:${mm}`;
  }

  function formatSpeedCompact(tps) {
    if (tps === null || tps === undefined || !Number.isFinite(Number(tps)) || Number(tps) <= 0) return '—';
    return `${Math.round(Number(tps))} t/s`;
  }

  function formatCacheCountdown(remainingMs) {
    const ms = Number(remainingMs);
    if (!Number.isFinite(ms) || ms <= 0) return 'Cold (>5m)';
    const totalSec = Math.ceil(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `≈ ${min}:${String(sec).padStart(2, '0')}`;
  }

  function formatCacheWarmth(remainingMs) {
    const ms = Number(remainingMs);
    if (!Number.isFinite(ms) || ms <= 0) return 'Cold';
    const totalSec = Math.ceil(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `Warm ${min}:${String(sec).padStart(2, '0')}`;
  }

  function shortenModelLabel(raw) {
    return (
      String(raw || '')
        .replace(/\s*\([^)]*\)\s*/g, '')
        .replace(/^Gemini\s+\d+(?:\.\d+)?\s+/i, '')
        .replace(/^Claude\s+/i, '')
        .trim() || String(raw || '').trim()
    );
  }

  function buildSvgRing({
    size = 20,
    strokeWidth = 2.2,
    fraction = null,
    color = theme.COLORS.iceBlue,
    trackColor = theme.COLORS.track,
    centerText = '',
    centerColor = 'rgba(242, 244, 248, 0.92)'
  } = {}) {
    const r = (size - strokeWidth) / 2;
    const c = 2 * Math.PI * r;
    const clamped =
      fraction !== null && fraction !== undefined && Number.isFinite(Number(fraction))
        ? Math.max(0, Math.min(1, Number(fraction)))
        : 0;
    const cx = size / 2;
    const offset = c * (1 - clamped);
    const label = String(centerText ?? '').trim();

    let textEl = '';
    if (label) {
      const baseFs = size <= 14 ? 7.4 : size <= 16 ? 8.8 : size * 0.56;
      const fs = (label.length > 1 ? baseFs * 0.78 : baseFs).toFixed(2);
      const ls = label.length > 1 ? '-0.04em' : '0';
      textEl = `<text data-ring-label="true" x="${cx}" y="${cx}" dy="0.355em" text-anchor="middle" fill="${centerColor}" font-size="${fs}" font-weight="700" style="font-weight:var(--agt-fw-bold,700);font-variant-numeric:tabular-nums;letter-spacing:${ls};">${escapeHtml(label)}</text>`;
    }

    const textAttr = label ? ` data-ring-text="${escapeHtml(label)}"` : '';
    return [
      `<svg class="agt-ring-svg"${textAttr} width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">`,
      `<circle cx="${cx}" cy="${cx}" r="${r.toFixed(2)}" fill="none" stroke="${trackColor}" stroke-width="${strokeWidth}"/>`,
      `<circle cx="${cx}" cy="${cx}" r="${r.toFixed(2)}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 ${cx} ${cx})"/>`,
      textEl,
      '</svg>'
    ].join('');
  }

  const GEMINI_SPARK_PATH =
    'M164.93 86.68c-13.56-5.84-25.42-13.84-35.6-24.01-10.17-10.17-18.18-22.04-24.01-35.6-2.23-5.19-4.04-10.54-5.42-16.02C99.45 9.26 97.85 8 96 8s-3.45 1.26-3.9 3.05c-1.38 5.48-3.18 10.81-5.42 16.02-5.84 13.56-13.84 25.43-24.01 35.6-10.17 10.16-22.04 18.17-35.6 24.01-5.19 2.23-10.54 4.04-16.02 5.42C9.26 92.55 8 94.15 8 96s1.26 3.45 3.05 3.9c5.48 1.38 10.81 3.18 16.02 5.42 13.56 5.84 25.42 13.84 35.6 24.01 10.17 10.17 18.18 22.04 24.01 35.6 2.24 5.2 4.04 10.54 5.42 16.02A4.03 4.03 0 0 0 96 184c1.85 0 3.45-1.26 3.9-3.05 1.38-5.48 3.18-10.81 5.42-16.02 5.84-13.56 13.84-25.42 24.01-35.6 10.17-10.17 22.04-18.18 35.6-24.01 5.2-2.24 10.54-4.04 16.02-5.42A4.03 4.03 0 0 0 184 96c0-1.85-1.26-3.45-3.05-3.9-5.48-1.38-10.81-3.18-16.02-5.42Z';

  const GEMINI_SYMBOL_DEFS_AND_BODY = [
    '<defs>',
    `<clipPath id="agt-gem-clip"><path d="${GEMINI_SPARK_PATH}"/></clipPath>`,
    '<radialGradient id="agt-gem-r" gradientUnits="userSpaceOnUse" cx="64" cy="16" r="82">',
    '<stop offset="0.42" stop-color="#fa4441"/>',
    '<stop offset="0.72" stop-color="#fa4441" stop-opacity="0.48"/>',
    '<stop offset="1" stop-color="#fa4441" stop-opacity="0"/>',
    '</radialGradient>',
    '<radialGradient id="agt-gem-g" gradientUnits="userSpaceOnUse" cx="66" cy="180" r="84">',
    '<stop offset="0.38" stop-color="#0fb960"/>',
    '<stop offset="0.72" stop-color="#0fb960" stop-opacity="0.45"/>',
    '<stop offset="1" stop-color="#0fb960" stop-opacity="0"/>',
    '</radialGradient>',
    '<radialGradient id="agt-gem-y" gradientUnits="userSpaceOnUse" cx="14" cy="96" r="84">',
    '<stop offset="0.28" stop-color="#f8bf10"/>',
    '<stop offset="0.66" stop-color="#f8bf10" stop-opacity="0.38"/>',
    '<stop offset="1" stop-color="#f8bf10" stop-opacity="0"/>',
    '</radialGradient>',
    '</defs>',
    `<path class="agt-gem-mono" d="${GEMINI_SPARK_PATH}" fill="currentColor"/>`,
    '<g class="agt-gem-color" clip-path="url(#agt-gem-clip)">',
    '<rect x="8" y="8" width="176" height="176" fill="#3287fe"/>',
    '<rect x="8" y="8" width="176" height="176" fill="url(#agt-gem-r)"/>',
    '<rect x="8" y="8" width="176" height="176" fill="url(#agt-gem-g)"/>',
    '<rect x="8" y="8" width="176" height="176" fill="url(#agt-gem-y)"/>',
    '</g>'
  ].join('');

  function sanitizeModelIconUri(raw) {
    if (typeof raw !== 'string') return null;
    const s = raw.trim();
    if (!s) return null;
    if (/^data:image\//i.test(s)) {
      const comma = s.indexOf(',');
      if (comma <= 11 || comma >= s.length - 1) return null;
      const header = s.slice(11, comma);
      if (/\s/.test(header)) return null;
      const parts = header.split(';');
      if (!/^[a-z0-9][a-z0-9.+-]*$/i.test(parts[0])) return null;
      if (parts.slice(1).some((p) => p.toLowerCase() === 'base64') && /\s/.test(s.slice(comma + 1))) return null;
      return s;
    }
    if (/^https:\/\//i.test(s)) {
      try {
        const u = new URL(s);
        return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
      } catch {
        return null;
      }
    }
    return null;
  }

  function resolveGeminiIconDetails(snap) {
    if (!snap || typeof snap !== 'object') return null;
    const direct = snap.geminiIcon;
    if (direct && typeof direct === 'object') {
      const uri = sanitizeModelIconUri(direct.uri);
      const darkUri = sanitizeModelIconUri(direct.darkUri ?? direct.dark_uri);
      if (uri || darkUri) return { ...(uri ? { uri } : {}), ...(darkUri ? { darkUri } : {}) };
    }
    const configs = Array.isArray(snap.clientModelConfigs) ? snap.clientModelConfigs : [];
    let fallback = null;
    for (const cfg of configs) {
      if (!cfg || cfg.isInternal || cfg.isHistorical) continue;
      const hint = `${cfg.label || ''} ${cfg.modelId || ''} ${cfg.modelOrAlias?.model || ''}`;
      if (!/\bgemini\b/i.test(hint)) continue;
      const det = cfg.iconDetails || cfg.icon_details;
      if (!det || typeof det !== 'object') continue;
      const uri = sanitizeModelIconUri(det.uri);
      const darkUri = sanitizeModelIconUri(det.darkUri ?? det.dark_uri);
      if (!uri && !darkUri) continue;
      const out = { ...(uri ? { uri } : {}), ...(darkUri ? { darkUri } : {}) };
      if (uri && darkUri) return out;
      if (!fallback) fallback = out;
    }
    return fallback;
  }

  function buildDualArcGaugeSvg({
    size = 24,
    canvasPx = 20,
    symbolSize = 10,
    nativeSymbolSize = 11,
    nativeIconSrc = null,
    nativeIconReady = false,
    fraction5h = 0,
    fraction7d = 0,
    tone5h = 'calm',
    tone7d = 'calm',
    color5h = null,
    color7d = null,
    trackColor = 'color-mix(in srgb, currentColor 20%, transparent)',
    hovered = false
  } = {}) {
    const clampPct = (v) =>
      v !== null && v !== undefined && Number.isFinite(Number(v))
        ? Math.max(0, Math.min(100, Number(v) * 100))
        : 0;
    const p5 = clampPct(fraction5h);
    const p7 = clampPct(fraction7d);
    const topPath = 'M 4.34 5.57 A 10 10 0 0 1 19.66 5.57';
    const botPath = 'M 2.15 10.26 A 10 10 0 1 0 21.85 10.26';
    const hoverAttr = hovered ? ' data-hovered="true"' : '';
    const stroke5Attr = color5h ? ` stroke="${escapeHtml(color5h)}"` : '';
    const stroke7Attr = color7d ? ` stroke="${escapeHtml(color7d)}"` : '';
    const fill5 =
      p5 > 0
        ? `<path class="agt-arc-fill" d="${topPath}" fill="none"${stroke5Attr} stroke-width="2.1" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${(100 - p5).toFixed(2)}"/>`
        : '';
    const fill7 =
      p7 > 0
        ? `<path class="agt-arc-fill" d="${botPath}" fill="none"${stroke7Attr} stroke-width="2.1" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${(100 - p7).toFixed(2)}"/>`
        : '';

    const pad = 2;
    const vbSize = size + pad * 2;
    const viewBox = `${-pad} ${-pad} ${vbSize} ${vbSize}`;
    const cleanNative = sanitizeModelIconUri(nativeIconSrc);
    const stageAttrs = cleanNative
      ? ` data-has-native="true"${nativeIconReady ? ' data-native-ready="true"' : ''}`
      : '';
    let nativeHtml = '';
    if (cleanNative) {
      const monoLayer = /^data:image\//i.test(cleanNative)
        ? (() => {
            const safeCssUri = escapeHtml(
              cleanNative.replace(/['"()\\\s]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)
            );
            return `<span class="agt-gauge-symbol agt-gem-native agt-gem-native-mono" data-symbol="gemini-native-mono" aria-hidden="true" style="width:${nativeSymbolSize}px;height:${nativeSymbolSize}px;-webkit-mask-image:url(&quot;${safeCssUri}&quot;);mask-image:url(&quot;${safeCssUri}&quot;);"></span>`;
          })()
        : `<svg class="agt-gauge-symbol agt-gem-native agt-gem-native-mono" data-symbol="gemini-native-mono" width="${nativeSymbolSize}" height="${nativeSymbolSize}" viewBox="0 0 ${nativeSymbolSize} ${nativeSymbolSize}" aria-hidden="true"><defs><filter id="agt-gem-ink" color-interpolation-filters="sRGB"><feFlood flood-color="currentColor" result="f"/><feComposite in="f" in2="SourceAlpha" operator="in"/></filter></defs><image href="${escapeHtml(cleanNative)}" width="${nativeSymbolSize}" height="${nativeSymbolSize}" preserveAspectRatio="xMidYMid meet" filter="url(#agt-gem-ink)"/></svg>`;
      const colorLayer = `<img class="agt-gauge-symbol agt-gem-native agt-gem-native-color" data-symbol="gemini-native" src="${escapeHtml(cleanNative)}" alt="" aria-hidden="true" draggable="false" referrerpolicy="no-referrer" width="${nativeSymbolSize}" height="${nativeSymbolSize}"/>`;
      nativeHtml = `${monoLayer}${colorLayer}`;
    }
    const fallbackCls = cleanNative ? 'agt-gauge-symbol agt-gem-fallback' : 'agt-gauge-symbol';
    return [
      `<span class="agt-gauge-stage"${stageAttrs}>`,
      `<svg class="agt-ring-svg agt-dual-gauge" width="${canvasPx}" height="${canvasPx}" viewBox="${viewBox}" fill="none" aria-hidden="true">`,
      `<g class="agt-arc-seg" data-arc="5h" data-tone="${escapeHtml(tone5h)}"${hoverAttr}><path class="agt-arc-track" d="${topPath}" fill="none" stroke="${trackColor}" stroke-width="2.1" stroke-linecap="round"/>${fill5}</g>`,
      `<g class="agt-arc-seg" data-arc="7d" data-tone="${escapeHtml(tone7d)}"${hoverAttr}><path class="agt-arc-track" d="${botPath}" fill="none" stroke="${trackColor}" stroke-width="2.1" stroke-linecap="round"/>${fill7}</g>`,
      '</svg>',
      nativeHtml,
      `<svg class="${fallbackCls}" data-symbol="gemini" width="${symbolSize}" height="${symbolSize}" viewBox="8 8 176 176" fill="none" aria-hidden="true">${GEMINI_SYMBOL_DEFS_AND_BODY}</svg>`,
      '</span>'
    ].join('');
  }

  function buildPlanSymbolSvg(planStyle) {
    if (planStyle.startsWith('ultra')) {
      return '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10.5 3.2L12.3 8.1L17.2 9.9L12.3 11.7L10.5 16.6L8.7 11.7L3.8 9.9L8.7 8.1L10.5 3.2Z"/><path d="M18.2 13.4L19.1 15.9L21.6 16.8L19.1 17.7L18.2 20.2L17.3 17.7L14.8 16.8L17.3 15.9L18.2 13.4Z"/><path d="M18.5 3.6L19.1 5.3L20.8 5.9L19.1 6.5L18.5 8.2L17.9 6.5L16.2 5.9L17.9 5.3L18.5 3.6Z"/></svg>';
    }
    if (planStyle === 'pro') {
      return '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10.2 5.8L12.25 11.1L17.5 13.15L12.25 15.2L10.2 20.5L8.15 15.2L2.9 13.15L8.15 11.1L10.2 5.8Z"/><path d="M18.3 2.5L19.35 5.15L22 6.2L19.35 7.25L18.3 9.9L17.25 7.25L14.6 6.2L17.25 5.15L18.3 2.5Z"/></svg>';
    }
    if (planStyle === 'plus') {
      return '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3.2L14.45 9.55L20.8 12L14.45 14.45L12 20.8L9.55 14.45L3.2 12L9.55 9.55L12 3.2Z"/></svg>';
    }
    if (planStyle === 'team') {
      return '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2.8L19.5 5.8V11.4C19.5 16.1 16.3 19.8 12 21.3C7.7 19.8 4.5 16.1 4.5 11.4V5.8L12 2.8ZM12 7L13.45 10.15L16.6 11.6L13.45 13.05L12 16.2L10.55 13.05L7.4 11.6L10.55 10.15L12 7Z"/></svg>';
    }
    return '';
  }

  function buildQuotaWindowIconSvg(bucket) {
    const key = String(bucket?.windowKey || '').toLowerCase();
    const lbl = String(bucket?.label || '').toLowerCase();
    if (key === '7d' || /week|7\s*d/.test(lbl)) {
      return '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" data-win-icon="7d" aria-hidden="true"><rect x="2.25" y="3.25" width="11.5" height="10.5" rx="2" stroke="currentColor" stroke-width="1.35"/><path d="M2.25 6.5h11.5M5.5 1.8v2.4M10.5 1.8v2.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>';
    }
    if (key === '5h' || /5\s*h|hour|\dh\b/.test(lbl)) {
      return '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" data-win-icon="5h" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.35"/><path d="M8 4.6V8l2.2 1.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    return '';
  }

  return {
    escapeHtml,
    formatTokensCompact,
    formatTokensOneDecimal,
    formatDetailTokens,
    formatContextPercentOneDecimal,
    formatUsd,
    formatDurationCompact,
    formatDurationHm,
    formatPercent,
    formatTimeHHMM,
    formatDateShort,
    formatRelativeAge,
    formatMonthDayTime,
    formatSpeedCompact,
    formatCacheCountdown,
    formatCacheWarmth,
    shortenModelLabel,
    sanitizeModelIconUri,
    resolveGeminiIconDetails,
    buildPlanSymbolSvg,
    buildQuotaWindowIconSvg,
    buildSvgRing,
    buildDualArcGaugeSvg
  };
});
