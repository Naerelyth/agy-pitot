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
    })
  ]);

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
    return String(raw || '')
      .replace(/\s*(?:\u00b7|\|)\s*\d+(?:\.\d+)?\s*[MK]\s*$/i, '')
      .trim();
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

  return {
    UUID_RE,
    HOST_DOM_CONTRACTS,
    PANE_BOUNDARY_SELECTOR,
    AUX_PANE_SELECTOR,
    SIDE_QUESTION_SCOPE_SELECTOR,
    SIDE_QUESTION_MARKER_SELECTOR,
    AUX_OWNER_MARKER_SELECTOR,
    parseConversationIdsFromUrl,
    parseActiveConversationFromUrl,
    isComposerHostEl,
    parseContextWindowHint,
    extractModelHint
  };
});
