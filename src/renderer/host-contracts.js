(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.hostContracts = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const HOST_DOM_CONTRACTS = Object.freeze([
    Object.freeze({
      id: 'composer_root',
      tier: 'critical',
      anyOf: true,
      tokens: Object.freeze(['agent-input-box', 'agy-composer-footer']),
      sinceHostVersion: '2.0.0',
      description: 'Composer card & footer container for inline HUD triggers'
    }),
    Object.freeze({
      id: 'composer_model_trigger',
      tier: 'critical',
      anyOf: false,
      tokens: Object.freeze(['model-selector-trigger']),
      sinceHostVersion: '2.0.0',
      description: 'Native model selector button used for placement, font, and context limit hints'
    }),
    Object.freeze({
      id: 'topbar_nav_anchor',
      tier: 'critical',
      anyOf: true,
      tokens: Object.freeze([
        'pane-titlebar-toolbar',
        'titlebar-more-actions',
        'toggle-overview-panel',
        'sidebar-toggle',
        'app-icon-new-conversation-button'
      ]),
      sinceHostVersion: '2.0.0',
      description: 'Right titlebar status/action cluster or left global nav fallback anchor'
    }),
    Object.freeze({
      id: 'pane_cascade_scope',
      tier: 'major',
      anyOf: false,
      tokens: Object.freeze(['data-cascade-id', 'data-pane-id']),
      sinceHostVersion: '2.0.0',
      description: 'Multi-pane split conversation scoping attributes'
    }),
    Object.freeze({
      id: 'side_question_btw',
      tier: 'major',
      anyOf: false,
      tokens: Object.freeze([
        'side-question-tab-content',
        'side-question-tab-conversation',
        'side-question-tab-composer'
      ]),
      sinceHostVersion: '2.0.0',
      description: '/btw side-question tab isolation markers'
    }),
    Object.freeze({
      id: 'subagent_timeline',
      tier: 'major',
      anyOf: false,
      tokens: Object.freeze(['subagent-tab-conversation', 'subagent-node']),
      sinceHostVersion: '2.0.0',
      description: 'Subagent dialog & inline timeline badge anchors'
    }),
    Object.freeze({
      id: 'host_typography_tokens',
      tier: 'optional',
      anyOf: false,
      tokens: Object.freeze([
        'data-agy-font',
        '--font-weight-normal',
        '--font-weight-medium',
        '--font-weight-semibold',
        '--app-font-scale'
      ]),
      sinceHostVersion: '2.0.0',
      description: 'Google Sans Flex dynamic font weight & UI scale CSS variables'
    }),
    Object.freeze({
      id: 'host_surface_tokens',
      tier: 'optional',
      anyOf: false,
      tokens: Object.freeze(['surface-composer-card', 'surface-glass']),
      sinceHostVersion: '2.0.0',
      description: 'Theme surface class tokens for popover glass & card matching'
    }),
    Object.freeze({
      id: 'native_context_quota_indicator',
      tier: 'major',
      anyOf: false,
      tokens: Object.freeze(['context-usage-indicator', 'contextUsageIndicatorEnabled']),
      sinceHostVersion: '2.38.0',
      description: 'Native context & quota indicator toggle and composer trigger superseded by agy-pitot'
    })
  ]);

  const CONTEXT_INDICATOR_PREF_KEY = 'contextUsageIndicatorEnabled';
  const HOST_OVERRIDE_STYLE_ID = 'agy-pitot-host-overrides';
  const HOST_OVERRIDE_CSS = [
    '[data-testid="context-usage-indicator"],[data-testid="context-usage-panel"]{display:none!important;pointer-events:none!important;}',
    '[data-agy-pitot-tl-badge="true"]{transition:margin-right 120ms cubic-bezier(.2,0,0,1);}',
    '@media(prefers-reduced-motion:reduce){[data-agy-pitot-tl-badge="true"]{transition:none;}}',
    'body[data-agy-theme] .agy-hover-row[data-agy-pitot-tl-row] :is(.agy-hover-label.flex-1,.agy-hover-label~span.basis-0){-webkit-mask-image:none!important;mask-image:none!important;}',
    '[data-agy-pitot-tl-row="1"]:is(:hover,:focus-visible,:focus-within)>[data-agy-pitot-tl-badge="true"],.agy-hover-row:is(:hover,:focus-visible,:focus-within)>.agy-hover-actions~[data-agy-pitot-tl-badge="true"]{margin-right:calc(16px + .75rem);}',
    '[data-agy-pitot-tl-row="2"]:is(:hover,:focus-visible,:focus-within)>[data-agy-pitot-tl-badge="true"],.agy-hover-row[data-agy-pitot-tl-row="2"]:is(:hover,:focus-visible,:focus-within)>.agy-hover-actions~[data-agy-pitot-tl-badge="true"]{margin-right:calc(32px + 1.375rem);}',
    '[data-agy-pitot-tl-row="3"]:is(:hover,:focus-visible,:focus-within)>[data-agy-pitot-tl-badge="true"],.agy-hover-row[data-agy-pitot-tl-row="3"]:is(:hover,:focus-visible,:focus-within)>.agy-hover-actions~[data-agy-pitot-tl-badge="true"]{margin-right:calc(48px + 2rem);}',
    '@media(hover:none){[data-agy-pitot-tl-row="1"]>[data-agy-pitot-tl-badge="true"],.agy-hover-row>.agy-hover-actions~[data-agy-pitot-tl-badge="true"]{margin-right:calc(16px + .75rem);}[data-agy-pitot-tl-row="2"]>[data-agy-pitot-tl-badge="true"],.agy-hover-row[data-agy-pitot-tl-row="2"]>.agy-hover-actions~[data-agy-pitot-tl-badge="true"]{margin-right:calc(32px + 1.375rem);}[data-agy-pitot-tl-row="3"]>[data-agy-pitot-tl-badge="true"],.agy-hover-row[data-agy-pitot-tl-row="3"]>.agy-hover-actions~[data-agy-pitot-tl-badge="true"]{margin-right:calc(48px + 2rem);}}'
  ].join('');

  const PANE_BOUNDARY_SELECTOR =
    'aside, [role="tabpanel"], [data-aux-pane-open], [data-side-panel-open="true"], [data-testid="side-question-tab-content"], [data-pane-id]';
  const AUX_PANE_SELECTOR =
    'aside, [role="tabpanel"], [data-aux-pane-open], [data-side-panel-open="true"], [data-side-panel-composer], [data-testid="side-question-tab-content"], [data-testid="side-question-tab-composer"]';
  const SIDE_QUESTION_SCOPE_SELECTOR =
    '[data-testid="side-question-tab-content"], [data-testid="side-question-tab-composer"], [data-testid="side-question-conversation"]';
  const SIDE_QUESTION_MARKER_SELECTOR =
    '[data-testid="side-question-tab-conversation"], [data-testid="side-question-conversation"]';
  const AUX_OWNER_MARKER_SELECTOR = `[data-testid="subagent-tab-conversation"], ${SIDE_QUESTION_MARKER_SELECTOR}`;

  function parseConversationIdsFromUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return { ids: [], focusedId: null };
    try {
      const url = new URL(rawUrl, 'http://127.0.0.1');
      const m = url.pathname.match(/\/c\/([^/?#]+)/);
      if (!m) return { ids: [], focusedId: null };
      const ids = decodeURIComponent(m[1])
        .split('+')
        .map((s) => s.trim())
        .filter((s) => UUID_RE.test(s));
      if (!ids.length) return { ids: [], focusedId: null };
      const focused = (url.searchParams.get('focused') || '').trim();
      const focusedId = focused && ids.includes(focused) ? focused : null;
      return { ids, focusedId };
    } catch {
      return { ids: [], focusedId: null };
    }
  }

  function parseActiveConversationFromUrl(rawUrl) {
    const { ids, focusedId } = parseConversationIdsFromUrl(rawUrl);
    return focusedId || ids[0] || null;
  }

  function isComposerHostEl(el) {
    return Boolean(el && (el.id === 'agy-pitot-composer' || el.getAttribute?.('data-agy-pitot-composer') === 'true'));
  }

  function parseContextWindowHint(raw) {
    if (!raw) return null;
    const s = String(raw).trim().toUpperCase();
    if (!s) return null;
    const m = s.match(/^([\d.]+)\s*([MK])?$/);
    if (!m) return null;
    const val = Number(m[1]);
    if (!Number.isFinite(val) || val <= 0) return null;
    if (m[2] === 'M') return Math.round(val * 1000000);
    if (m[2] === 'K') return Math.round(val * 1000);
    return Math.round(val);
  }

  function stripModelContextWindowSuffix(raw) {
    const stripped = String(raw || '')
      .replace(/(?:\s*(?:\u00b7|\|)\s*|\s+)\d+(?:\.\d+)?\s*[MK]\s*$/i, '')
      .trim();
    if (!stripped || /^mode:\s+/i.test(stripped)) return '';
    return stripped.replace(/^[^\u00b7]+\u00b7\s*/, '').trim();
  }

  function extractModelHint(trigger) {
    if (!trigger) return null;
    const dataLabel = stripModelContextWindowSuffix(trigger.getAttribute?.('data-model-label'));
    if (dataLabel) return dataLabel;
    const aria = trigger.getAttribute?.('aria-label') || '';
    const m = aria.match(/(?:current|^model):\s*(.+)$/i);
    if (m && m[1]) {
      const cleanedAria = m[1].trim().replace(/\.\s+[A-Z][^.]*$/, '');
      const stripped = stripModelContextWindowSuffix(cleanedAria);
      if (stripped) return stripped;
    }
    return stripModelContextWindowSuffix(trigger.textContent) || null;
  }

  function extractGeminiIconFromAnchors(anchors) {
    if (!Array.isArray(anchors)) return null;
    for (const a of anchors) {
      if (!a?.trigger || !/\bgemini\b/i.test(a.modelHint || '')) continue;
      const img =
        a.trigger.querySelector?.('[data-testid="model-selector-icon"]') ||
        a.trigger.querySelector?.('img[data-icon]');
      const raw = img?.getAttribute?.('src') || img?.src || '';
      if (typeof raw === 'string' && /^(?:data:image\/|https:\/\/)/i.test(raw.trim())) {
        return raw.trim();
      }
    }
    return null;
  }

  function parseIndicatorBool(val) {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') {
      const s = val.trim().toLowerCase();
      if (s === 'true' || s === '1') return true;
      if (s === 'false' || s === '0') return false;
    }
    return null;
  }

  function readDomSwitchState(doc) {
    const row = doc?.getElementById?.(CONTEXT_INDICATOR_PREF_KEY) || doc?.querySelector?.(`#${CONTEXT_INDICATOR_PREF_KEY}`);
    const sw = row?.querySelector?.('[role="switch"]');
    return sw ? parseIndicatorBool(sw.getAttribute?.('aria-checked')) : null;
  }

  function installHostOverrideStyle(doc) {
    if (!doc || typeof doc.createElement !== 'function') return () => {};
    let el = doc.getElementById?.(HOST_OVERRIDE_STYLE_ID) || doc.querySelector?.(`#${HOST_OVERRIDE_STYLE_ID}`);
    if (!el) {
      el = doc.createElement('style');
      el.id = HOST_OVERRIDE_STYLE_ID;
      (doc.head || doc.documentElement || doc.body)?.appendChild?.(el);
    }
    el.textContent = HOST_OVERRIDE_CSS;
    return () => { try { el?.remove?.(); } catch {} };
  }

  function createHostIndicatorGate({ win = null, doc = null, api = null, onChange = null } = {}) {
    let disposed = false;
    let sawLiveUpdate = false;
    const timers = new Set();
    const removeStyle = installHostOverrideStyle(doc);
    const bridge = win?.nativeStorage && typeof win.nativeStorage.getItems === 'function' ? win.nativeStorage : null;
    let localVal = null;
    try { localVal = parseIndicatorBool(win?.localStorage?.getItem?.(CONTEXT_INDICATOR_PREF_KEY)); } catch {}
    const initDom = readDomSwitchState(doc);
    let enabled =
      initDom !== null
        ? initDom
        : localVal !== null
          ? localVal
          : doc?.querySelector?.('[data-testid="context-usage-indicator"]')
            ? true
            : !bridge;

    const setEnabled = (next) => {
      const b = Boolean(next);
      if (!disposed && b !== enabled) {
        enabled = b;
        onChange?.(enabled);
      }
    };

    const unsubNative = bridge?.onChanged?.((changes) => {
      if (!disposed && changes && Object.prototype.hasOwnProperty.call(changes, CONTEXT_INDICATOR_PREF_KEY)) {
        sawLiveUpdate = true;
        setEnabled(parseIndicatorBool(changes[CONTEXT_INDICATOR_PREF_KEY]) === true);
      }
    });

    const onStorage = (e) => {
      if (disposed || (e?.key && e.key !== CONTEXT_INDICATOR_PREF_KEY)) return;
      try {
        const v = parseIndicatorBool(win?.localStorage?.getItem?.(CONTEXT_INDICATOR_PREF_KEY));
        if (v !== null) { sawLiveUpdate = true; setEnabled(v); }
      } catch {}
    };
    win?.addEventListener?.('storage', onStorage);

    const onDocClick = (e) => {
      if (disposed || !e?.target?.closest?.(`#${CONTEXT_INDICATOR_PREF_KEY}`)) return;
      const sync = () => {
        if (disposed) return;
        const v = readDomSwitchState(doc);
        if (v !== null) { sawLiveUpdate = true; setEnabled(v); }
      };
      Promise.resolve().then(sync);
      const t = setTimeout(() => { timers.delete(t); sync(); }, 40);
      timers.add(t);
    };
    doc?.addEventListener?.('click', onDocClick, true);

    if (bridge || typeof api?.ping === 'function') {
      Promise.all([
        bridge ? Promise.resolve().then(() => bridge.getItems()).catch(() => null) : null,
        typeof api?.ping === 'function' ? Promise.resolve().then(() => api.ping()).catch(() => null) : null
      ]).then(([items, pingRes]) => {
        if (disposed || sawLiveUpdate) return;
        const domVal = readDomSwitchState(doc);
        const cfgVal = parseIndicatorBool(pingRes?.contextUsageIndicatorEnabled);
        const stVal = items && Object.prototype.hasOwnProperty.call(items, CONTEXT_INDICATOR_PREF_KEY)
          ? parseIndicatorBool(items[CONTEXT_INDICATOR_PREF_KEY])
          : null;
        if (domVal !== null) setEnabled(domVal);
        else if (cfgVal !== null) setEnabled(cfgVal);
        else if (stVal !== null) setEnabled(stVal);
        else if (bridge) setEnabled(Boolean(doc?.querySelector?.('[data-testid="context-usage-indicator"]')));
      });
    }

    return {
      isEnabled: () => enabled,
      dispose: () => {
        if (disposed) return;
        disposed = true;
        for (const t of timers) clearTimeout(t);
        timers.clear();
        try { unsubNative?.(); } catch {}
        win?.removeEventListener?.('storage', onStorage);
        doc?.removeEventListener?.('click', onDocClick, true);
        removeStyle();
      }
    };
  }

  return {
    UUID_RE,
    HOST_DOM_CONTRACTS,
    CONTEXT_INDICATOR_PREF_KEY,
    HOST_OVERRIDE_STYLE_ID,
    PANE_BOUNDARY_SELECTOR,
    AUX_PANE_SELECTOR,
    SIDE_QUESTION_SCOPE_SELECTOR,
    SIDE_QUESTION_MARKER_SELECTOR,
    AUX_OWNER_MARKER_SELECTOR,
    parseConversationIdsFromUrl,
    parseActiveConversationFromUrl,
    isComposerHostEl,
    parseContextWindowHint,
    extractModelHint,
    extractGeminiIconFromAnchors,
    parseIndicatorBool,
    createHostIndicatorGate
  };
});
