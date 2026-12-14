'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const styles = require('../src/renderer/styles');
const uiKit = require('../src/renderer/ui-kit');
const composerBar = require('../src/renderer/composer-bar');
const topbarBar = require('../src/renderer/topbar-bar');
const mount = require('../src/renderer/mount');

// Lightweight synthetic DOM + ShadowRoot test harness (zero external deps)
class FakeClassList {
  constructor(el) {
    this.el = el;
  }
  contains(name) {
    return (this.el.className || '').split(/\s+/).includes(name);
  }
  add(...names) {
    const set = new Set((this.el.className || '').split(/\s+/).filter(Boolean));
    for (const n of names) set.add(n);
    this.el.className = Array.from(set).join(' ');
  }
  remove(...names) {
    const drop = new Set(names);
    this.el.className = (this.el.className || '').split(/\s+/).filter((c) => c && !drop.has(c)).join(' ');
  }
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = String(tagName || 'DIV').toUpperCase();
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.parentElement = null;
    this.attributes = new Map();
    this.listeners = new Map();
    this.style = {
      _props: new Map(),
      setProperty: (k, v) => this.style._props.set(k, v),
      removeProperty: (k) => this.style._props.delete(k)
    };
    this.hidden = false;
    this.scrollTop = 0;
    this._popoverOpen = false;
    this.popoverShowCalls = 0;
    this.popoverHideCalls = 0;
    this._innerHTML = '';
    this._textContent = '';
    this._rect = { left: 100, top: 100, right: 200, bottom: 130, width: 420, height: 30 };
    this.classList = new FakeClassList(this);
  }
  get id() { return this.attributes.get('id') || ''; }
  set id(v) { this.attributes.set('id', String(v)); }
  get className() { return this.attributes.get('class') || ''; }
  set className(v) { this.attributes.set('class', String(v)); }
  get isConnected() {
    let cur = this;
    while (cur) {
      if (cur === this.ownerDocument?.body) return true;
      cur = cur.parentElement || cur.host || null;
    }
    return false;
  }
  get nextSibling() {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return idx >= 0 ? this.parentElement.children[idx + 1] || null : null;
  }
  get firstElementChild() { return this.children[0] || null; }
  get firstChild() { return this.children[0] || null; }
  get lastElementChild() { return this.children[this.children.length - 1] || null; }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
    if (k === 'hidden') this.hidden = true;
  }
  removeAttribute(k) {
    this.attributes.delete(k);
    if (k === 'hidden') this.hidden = false;
  }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
  hasAttribute(k) { return this.attributes.has(k); }
  contains(node) {
    let cur = node;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }
  appendChild(child) {
    if (child.parentElement) child.parentElement.removeChild(child);
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  insertBefore(child, ref) {
    if (!ref) return this.appendChild(child);
    if (child.parentElement) child.parentElement.removeChild(child);
    const idx = this.children.indexOf(ref);
    if (idx === -1) return this.appendChild(child);
    child.parentElement = this;
    this.children.splice(idx, 0, child);
    return child;
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx >= 0) {
      this.children.splice(idx, 1);
      child.parentElement = null;
      resetDetachedPopovers(child);
    }
    return child;
  }
  showPopover() {
    if (!this.isConnected) throw new Error('InvalidStateError: disconnected popover');
    if (this._popoverOpen) throw new Error('InvalidStateError: already open');
    this._popoverOpen = true;
    this.popoverShowCalls++;
  }
  hidePopover() {
    if (!this._popoverOpen) throw new Error('InvalidStateError: not open');
    this._popoverOpen = false;
    this.popoverHideCalls++;
  }
  remove() {
    if (this.parentElement) this.parentElement.removeChild(this);
  }
  addEventListener(type, fn) {
    const list = this.listeners.get(type) || [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type) || [];
    this.listeners.set(type, list.filter((f) => f !== fn));
  }
  dispatchEvent(evt) {
    const event = {
      target: evt.target || this,
      currentTarget: this,
      key: evt.key,
      defaultPrevented: false,
      propagationStopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.propagationStopped = true; },
      ...evt
    };
    let cur = this;
    while (cur && !event.propagationStopped) {
      for (const fn of cur.listeners.get(evt.type) || []) {
        fn(event);
      }
      cur = cur.parentElement;
    }
    return event;
  }
  getBoundingClientRect() { return this._rect; }
  set innerHTML(html) {
    this._innerHTML = String(html || '');
    this.children = [];
    parseHtmlInto(this, this._innerHTML, this.ownerDocument);
  }
  get innerHTML() { return this._innerHTML; }
  set textContent(v) { this._textContent = String(v ?? ''); }
  get textContent() { return this._textContent || this._innerHTML.replace(/<[^>]+>/g, ''); }
  matches(sel) {
    return sel.split(',').some((part) => matchSingleSelector(this, part.trim()));
  }
  closest(sel) {
    let cur = this;
    while (cur && cur.tagName) {
      if (cur.matches(sel)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (node) => {
      for (const c of node.children || []) {
        if (c.matches(sel)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  attachShadow() {
    const sr = new FakeElement('SHADOW', this.ownerDocument);
    sr.host = this;
    this.shadowRoot = sr;
    return sr;
  }
}

function matchSingleSelector(el, sel) {
  if (!sel || !el.tagName) return false;
  if (sel.includes(' ')) {
    const parts = sel.split(/\s+/);
    const tail = parts[parts.length - 1];
    if (!matchAtom(el, tail)) return false;
    let cur = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && !matchAtom(cur, parts[i])) cur = cur.parentElement;
      if (!cur) return false;
      cur = cur.parentElement;
    }
    return true;
  }
  return matchAtom(el, sel.replace(/^:scope\s*>\s*/, ''));
}

function resetDetachedPopovers(node) {
  if (!node) return;
  if (node._popoverOpen) node._popoverOpen = false;
  for (const ch of node.children || []) resetDetachedPopovers(ch);
  if (node.shadowRoot) resetDetachedPopovers(node.shadowRoot);
}

function matchAtom(el, atom) {
  if (!atom) return false;
  let rest = atom;
  const tagMatch = rest.match(/^([a-zA-Z0-9_-]+)/);
  if (tagMatch && !atom.startsWith('.') && !atom.startsWith('#') && !atom.startsWith('[') && !atom.startsWith(':')) {
    if (el.tagName !== tagMatch[1].toUpperCase()) return false;
    rest = rest.slice(tagMatch[1].length);
  }
  while (rest.length > 0) {
    if (rest.startsWith(':popover-open')) {
      if (!el._popoverOpen) return false;
      rest = rest.slice(':popover-open'.length);
    } else if (rest.startsWith('.')) {
      const m = rest.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m || !el.classList.contains(m[1])) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('#')) {
      const m = rest.match(/^#([a-zA-Z0-9_-]+)/);
      if (!m || el.id !== m[1]) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith(':not(')) {
      const end = rest.indexOf(')');
      const inner = rest.slice(5, end);
      if (matchAtom(el, inner)) return false;
      rest = rest.slice(end + 1);
    } else if (rest.startsWith('[')) {
      const end = rest.indexOf(']');
      const expr = rest.slice(1, end);
      const eq = expr.indexOf('=');
      if (eq === -1) {
        if (!el.hasAttribute(expr)) return false;
      } else {
        const k = expr.slice(0, eq).replace(/\*$/, '');
        const v = expr.slice(eq + 1).replace(/^["']|["']$/g, '');
        const actual = el.getAttribute(k) || '';
        if (expr.includes('*=')) {
          if (!actual.includes(v)) return false;
        } else if (actual !== v) {
          return false;
        }
      }
      rest = rest.slice(end + 1);
    } else {
      return false;
    }
  }
  return true;
}

function parseHtmlInto(parent, html, doc) {
  const stack = [parent];
  const tokenRe = /<style>[\s\S]*?<\/style>|<\/([a-zA-Z0-9_-]+)>|<([a-zA-Z0-9_-]+)([^>]*?)(\/?)>/g;
  let m;
  while ((m = tokenRe.exec(html)) !== null) {
    if (m[0].startsWith('<style>')) continue;
    if (m[1]) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const tag = m[2];
    const attrsStr = m[3] || '';
    const selfClose = m[4] === '/' || tag === 'img';
    const node = doc.createElement(tag);
    const attrRe = /([a-zA-Z0-9_:-]+)(?:="([^"]*)")?/g;
    let am;
    while ((am = attrRe.exec(attrsStr)) !== null) {
      node.setAttribute(am[1], am[2] !== undefined ? am[2] : '');
    }
    stack[stack.length - 1].appendChild(node);
    if (!selfClose) stack.push(node);
  }
}

function createFakeDom(href = 'https://127.0.0.1:43000/c/11111111-1111-1111-1111-111111111111') {
  const doc = {
    hidden: false,
    listeners: new Map(),
    createElement: (tag) => new FakeElement(tag, doc),
    addEventListener(type, fn) {
      const l = this.listeners.get(type) || [];
      l.push(fn);
      this.listeners.set(type, l);
    },
    removeEventListener(type, fn) {
      this.listeners.set(type, (this.listeners.get(type) || []).filter((f) => f !== fn));
    },
    dispatchEvent(evt) {
      for (const fn of this.listeners.get(evt.type) || []) fn(evt);
    },
    querySelector: (sel) => doc.body.querySelector(sel),
    querySelectorAll: (sel) => doc.body.querySelectorAll(sel)
  };
  doc.body = new FakeElement('BODY', doc);

  // Titlebar with right shrink-0 button cluster
  const titlebar = doc.createElement('div');
  titlebar.className = '@container/titlebar flex items-center';
  const tbTitle = doc.createElement('div');
  const tbRight = doc.createElement('div');
  tbRight.className = 'shrink-0 flex items-center';
  const openIdeBtn = doc.createElement('button');
  openIdeBtn.setAttribute('data-testid', 'open-editor-single');
  tbRight.appendChild(openIdeBtn);
  titlebar.appendChild(tbTitle);
  titlebar.appendChild(tbRight);

  // Composer box with .agy-composer-footer (left cluster + right permission/send cluster)
  const pane = doc.createElement('div');
  pane.setAttribute('data-pane-id', 'pane-1');
  const inputBox = doc.createElement('div');
  inputBox.setAttribute('data-testid', 'agent-input-box');
  inputBox._rect = { left: 20, top: 600, right: 620, bottom: 700, width: 600, height: 100 };
  const composerFooter = doc.createElement('div');
  composerFooter.className = 'agy-composer-footer flex w-full items-center justify-between';
  composerFooter._rect = { left: 20, top: 660, right: 620, bottom: 690, width: 600, height: 30 };
  const leftCluster = doc.createElement('div');
  leftCluster.className = 'flex items-center';
  const modelTrigger = doc.createElement('button');
  modelTrigger.setAttribute('data-testid', 'model-selector-trigger');
  modelTrigger.setAttribute('data-context-window', '1M');
  modelTrigger.setAttribute('aria-label', 'Select model, current: Gemini 4 Neon (High)');
  leftCluster.appendChild(modelTrigger);
  const rightCluster = doc.createElement('div');
  rightCluster.className = 'shrink-0 flex items-center';
  composerFooter.appendChild(leftCluster);
  composerFooter.appendChild(rightCluster);
  inputBox.appendChild(composerFooter);
  pane.appendChild(inputBox);

  doc.body.appendChild(titlebar);
  doc.body.appendChild(pane);

  const win = {
    innerWidth: 1200,
    innerHeight: 800,
    location: { href },
    history: {
      pushState(_s, _t, nextUrl) {
        if (nextUrl) win.location.href = String(nextUrl);
      },
      replaceState(_s, _t, nextUrl) {
        if (nextUrl) win.location.href = String(nextUrl);
      }
    },
    addEventListener: () => {},
    removeEventListener: () => {}
  };

  return { win, doc, titlebar, tbTitle, tbRight, pane, inputBox, composerFooter, leftCluster, rightCluster, modelTrigger };
}

test('styles: formatting helpers and CSS silence/no-infinite-animation contract', () => {
  assert.equal(styles.formatTokensCompact(0), '0');
  assert.equal(styles.formatTokensCompact(626400), '626K');
  assert.equal(styles.formatTokensCompact(4800000), '4.8M');
  assert.equal(styles.formatTokensOneDecimal(0), '0.0K');
  assert.equal(styles.formatTokensOneDecimal(7800), '7.8K');
  assert.equal(styles.formatTokensOneDecimal(188000), '188.0K');
  assert.equal(styles.formatTokensOneDecimal(22000000), '22.0M');
  assert.equal(styles.formatContextPercentOneDecimal({ ratio: 0.8554, percent: 86 }), '85.5%');
  assert.equal(styles.formatContextPercentOneDecimal({ ratio: null, percent: 38 }), '38.0%');
  assert.equal(styles.formatMonthDayTime(Date.UTC(2026, 10, 24, 2, 33) - (new Date(Date.UTC(2026, 10, 24, 2, 33)).getTimezoneOffset() * 60000) + new Date().getTimezoneOffset() * 60000).length > 5, true);
  assert.equal(styles.formatUsd(null, { isPriced: false }), 'Unpriced');
  assert.equal(styles.formatUsd(0.004, { isPriced: true }), '<$0.01');
  assert.equal(styles.formatUsd(12.345, { isPriced: true, hasUnpriced: true }), '$12.35*');
  assert.equal(styles.formatDurationCompact(7740), '7.7s');
  assert.equal(styles.formatDurationCompact(877000), '14m 37s');
  assert.equal(styles.formatDurationHm(0), '0m');
  assert.equal(styles.formatDurationHm(45000), '<1m');
  assert.equal(styles.formatDurationHm((43 * 60 + 50) * 1000), '44m');
  assert.equal(styles.formatDurationHm((2 * 3600 + 15 * 60) * 1000), '2h 15m');
  assert.equal(styles.escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');

  const css = styles.SHARED_CSS + styles.COMPOSER_CSS + styles.TOPBAR_CSS;
  assert.ok(css.includes('display: none !important'));
  assert.ok(styles.SHARED_CSS.includes('inset: auto;'));
  assert.ok(styles.SHARED_CSS.includes('margin: 0;'));
  assert.ok(styles.SHARED_CSS.includes('padding: 0;'));
  assert.ok(styles.SHARED_CSS.includes('color-scheme: dark'));
  assert.ok(styles.SHARED_CSS.includes('::-webkit-scrollbar-thumb'));
  assert.equal(css.includes('@keyframes'), false);
  assert.equal(/\binfinite\b/i.test(css), false);

  const normalRing = styles.buildSvgRing({ size: 16, strokeWidth: 1.85, fraction: 0.4, color: '#68c28c' });
  assert.equal(normalRing.includes('data-ring-text'), false);
  assert.equal(normalRing.includes('data-ring-label'), false);

  const countRing = styles.buildSvgRing({ size: 16, strokeWidth: 1.85, fraction: 0.4, color: '#68c28c', centerText: '3' });
  assert.ok(countRing.includes('data-ring-text="3"'));
  assert.ok(countRing.includes('data-ring-label="true"'));
  assert.ok(countRing.includes('text-anchor="middle"'));
  assert.ok(countRing.includes('dy="0.355em"'));
  assert.ok(countRing.includes('rgba(242, 244, 248, 0.92)'));
  assert.ok(countRing.includes('>3</text>'));

  const overflowRing = styles.buildSvgRing({ size: 16, strokeWidth: 1.85, fraction: 0.2, color: '#e0a054', centerText: '9+' });
  assert.ok(overflowRing.includes('data-ring-text="9+"'));
  assert.ok(overflowRing.includes('letter-spacing:-0.04em'));
  assert.ok(overflowRing.includes('>9+</text>'));
});

test('mount: parseActiveConversationFromUrl handles single, split %2B with focused, and non-chat URLs', () => {
  const id1 = '11111111-1111-1111-1111-111111111111';
  const id2 = '22222222-2222-2222-2222-222222222222';
  assert.equal(mount.parseActiveConversationFromUrl(`https://127.0.0.1:1/c/${id1}`), id1);
  assert.equal(
    mount.parseActiveConversationFromUrl(`https://127.0.0.1:1/c/${id1}%2B${id2}?focused=${id2}`),
    id2
  );
  assert.equal(
    mount.parseActiveConversationFromUrl(`https://127.0.0.1:1/c/${id1}%2B${id2}?focused=99999999-9999-9999-9999-999999999999`),
    id1
  );
  assert.equal(mount.parseActiveConversationFromUrl('https://127.0.0.1:1/settings'), null);
});

test('renderer: Shadow isolation, Area A & B click popovers, on-demand Context, heatmap filter, narrow fallback', async () => {
  const { win, doc, tbRight, inputBox, composerFooter, rightCluster } = createFakeDom();
  let contextCalls = 0;
  let sessionCalls = 0;
  const usageCalls = [];

  const fakeApi = {
    getQuota: async () => ({
      ok: true,
      data: {
        profile: { name: 'Pilot', email: 'pilot@example.com', planBadge: 'Ultra', initials: 'PI' },
        updatedAtMs: Date.now(),
        nextReset: { atMs: Date.now() + 3600000, countdown: '1h' },
        summaryRings: {
          window5h: { remainingFraction: 0.84, percent: 84 },
          window7d: { remainingFraction: 0.71, percent: 71 }
        },
        pools: [
          {
            poolKey: 'gemini_main',
            title: 'Gemini Models',
            bucket5h: { label: '5h limit', percent: 84, countdown: '1h' },
            bucket7d: { label: 'Weekly limit', percent: 71, countdown: '3d' },
            weeklyCycle: { lastResetAtMs: Date.now() - 4 * 86400000, pace: { state: 'on_track', label: 'On track · 0.5×', tone: 'ok' } },
            buckets: []
          }
        ]
      }
    }),
    getToday: async () => ({ ok: true, data: { totalTokens: 4800000 } }),
    getSession: async () => {
      sessionCalls++;
      return {
      ok: true,
      data: {
        main: {
          turns: 3,
          steps: 15,
          inputTokens: 400000,
          outputTokens: 20000,
          cacheReadTokens: 206000,
          totalTokens: 626000,
          cacheHitRate: 0.34,
          avgTtftMs: 2100,
          outputSpeedTps: 112,
          modelTimeMs: 42000,
          waterline: { usedTokens: 380000, contextLimit: 1000000, ratio: 0.38, percent: 38, level: 'green' },
          primaryModel: { displayName: 'Gemini 4 Neon' },
          cost: { priced: false, costUsd: null, label: 'Unpriced' }
        },
        totalTokens: 626000,
        totalCost: { priced: false, costUsd: null, hasUnpriced: true, label: 'Unpriced' },
        subagentSummary: {
          runningCount: 1,
          totalCount: 2,
          hasRunning: true,
          badgeText: '1/2',
          items: [
            {
              title: 'PDF Verifier',
              status: 'Running',
              modelDisplayName: 'Gemini 4 Carbon',
              currentContextTokens: 42000,
              waterline: { percent: 4 }
            }
          ]
        }
      }
    };
    },
    getContext: async () => {
      contextCalls++;
      return {
        ok: true,
        data: {
          breakdownAvailable: true,
          exactPromptTokens: 380000,
          waterline: { usedTokens: 380000, contextLimit: 1000000, ratio: 0.38, percent: 38, level: 'green' },
          categories: [
            { key: 'system_prompt', label: 'System Prompt', tokens: 20000, percent: 5.3 },
            { key: 'skills_rules', label: 'Skills & Rules', tokens: 10000, percent: 2.6 },
            { key: 'mcp_tools', label: 'MCP Tools', tokens: 0, percent: 0 },
            { key: 'builtin_tools', label: 'Built-in Tools', tokens: 15000, percent: 3.9 },
            { key: 'messages_outputs', label: 'Messages & Outputs', tokens: 335000, percent: 88.2 }
          ]
        }
      };
    },
    getUsage: async ({ period, selectedDateKey }) => {
      usageCalls.push({ period, selectedDateKey });
      return {
        ok: true,
        profile: { name: 'Pilot', email: 'pilot@example.com', planBadge: 'Ultra', initials: 'PI' },
        data: {
          today: { totalTokens: 4800000 },
          summary: {
            tokens: 12000000,
            estUsd: 8.5,
            hasUnpriced: false,
            avg7dTokens: 1700000,
            dailyAvgTokens: 2400000,
            avgPerChatTokens: 2000000,
            dailyTimeMs: 360000,
            activeDailyTimeMs: 720000
          },
          heatmap: [{ dateKey: '2026-11-24', totalTokens: 4800000, costUsd: 3.2, hasUnpriced: false, level: 4 }],
          byModel: [{ displayName: 'Gemini 4 Carbon', totalTokens: 12000000, isPriced: true, costUsd: 8.5 }],
          topSessions: [
            {
              title: selectedDateKey ? 'Day Filtered Chat' : 'Top Chat',
              primaryModel: { displayName: 'Gemini 4 Carbon' },
              totalTokens: 5000000,
              subagentCount: 2,
              isPriced: true,
              costUsd: 3.1,
              hasUnpriced: false
            }
          ]
        }
      };
    }
  };

  const ctrl = mount.start({ win, doc, api: fakeApi });
  try {
  await new Promise((r) => setTimeout(r, 15));

  // Verify anchors & initial closed state (Area B sits at front of tbRight; Area A sits inside leftCluster right after modelTrigger)
  assert.equal(ctrl.topbar.host.parentElement, tbRight);
  assert.equal(tbRight.firstElementChild, ctrl.topbar.host);
  assert.equal(ctrl.topbar.shadow.querySelector('.agt-topbar-group').getAttribute('data-placement'), 'right');
  const modelTrig = doc.querySelector('[data-testid="model-selector-trigger"]');
  assert.equal(ctrl.composer.host.parentElement, modelTrig.parentElement);
  assert.equal(modelTrig.nextSibling, ctrl.composer.host);
  assert.equal(contextCalls, 0);
  assert.equal(usageCalls.length, 0);
  assert.equal(ctrl.composer.shadow.querySelector('[data-slot="session-val"]').textContent, '112 t/s');
  assert.equal(ctrl.composer.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '38.0%');
  assert.equal(ctrl.composer.shadow.querySelector('[data-slot="sub-badge"]').textContent, '1/2');
  assert.equal(ctrl.composer.shadow.querySelector('[data-trigger="subagents"]').hidden, false);
  const topRingHtml = ctrl.topbar.shadow.querySelector('[data-slot="ring-5h"]').innerHTML;
  assert.ok(topRingHtml.includes('agt-dual-gauge'));
  assert.ok(topRingHtml.includes('data-arc="5h"'));
  assert.ok(topRingHtml.includes('data-arc="7d"'));
  assert.ok(topRingHtml.includes('data-symbol="gemini"'));
  assert.equal(ctrl.topbar.shadow.querySelector('[data-trigger="telemetry"]').getAttribute('data-has-pct'), 'true');
  assert.equal(ctrl.topbar.shadow.querySelector('[data-slot="tb-pct"]').textContent, '71%');
  assert.equal(ctrl.topbar.shadow.querySelector('[data-trigger="telemetry"]').getAttribute('title'), null);
  assert.ok(ctrl.topbar.shadow.querySelector('[data-trigger="telemetry"]').getAttribute('aria-label').includes('7d 71%'));
  assert.ok(ctrl.topbar.shadow.querySelector('[data-trigger="telemetry"]').getAttribute('aria-label').includes('4.8M'));

  // Verify SPA pushState immediately triggers session refresh for new conversation URL
  const prevSessionCalls = sessionCalls;
  win.history.pushState({}, '', 'https://127.0.0.1:43000/c/22222222-2222-2222-2222-222222222222');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(sessionCalls, prevSessionCalls + 1);

  // Verify Shadow DOM mousedown isolation
  const nonEditEvt = ctrl.topbar.shadow.querySelector('[data-trigger="telemetry"]').dispatchEvent({ type: 'mousedown' });
  assert.equal(nonEditEvt.defaultPrevented, true);
  assert.equal(nonEditEvt.propagationStopped, true);
  const inputChild = doc.createElement('input');
  ctrl.topbar.shadow.appendChild(inputChild);
  const editEvt = inputChild.dispatchEvent({ type: 'mousedown' });
  assert.equal(editEvt.defaultPrevented, false);
  assert.equal(editEvt.propagationStopped, true);

  // Click Area A Context -> triggers on-demand getContext once
  ctrl.composer.shadow.querySelector('[data-trigger="context"]').dispatchEvent({ type: 'click' });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(contextCalls, 1);
  assert.equal(ctrl.composer.getOpenCard(), 'context');
  const ctxHtml = ctrl.composer.shadow.querySelector('.agt-popover').innerHTML;
  assert.ok(ctxHtml.includes('System Prompt'));
  assert.ok(ctxHtml.includes('0.0K'));
  assert.ok(ctxHtml.includes('0.0%'));
  assert.equal(ctxHtml.includes('Prompt composition'), false);
  assert.equal(ctxHtml.includes('Estimated'), false);

  // Click Area B trigger -> closes Area A, opens Quota tab right-aligned; switch to Usage tab -> loads 7D
  const telemetryTrigger = ctrl.topbar.shadow.querySelector('[data-trigger="telemetry"]');
  telemetryTrigger._rect = { left: 960, top: 8, right: 1080, bottom: 34, width: 120, height: 26 };
  telemetryTrigger.dispatchEvent({ type: 'click' });
  assert.equal(ctrl.composer.getOpenCard(), null);
  assert.equal(ctrl.topbar.getOpenPanel(), 'quota');
  assert.equal(ctrl.topbar.shadow.querySelector('.agt-popover').style.left, '692px');

  ctrl.topbar.shadow.querySelector('[data-tab="usage"]').dispatchEvent({ type: 'click' });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(ctrl.topbar.getOpenPanel(), 'usage');
  assert.equal(usageCalls.length, 1);
  assert.equal(usageCalls[0].period, '7D');
  assert.equal(ctrl.topbar.shadow.querySelector('.agt-popover').style.left, '692px');
  const usageHtml = ctrl.topbar.shadow.querySelector('.agt-popover').innerHTML;
  assert.ok(usageHtml.includes('>7 Days<'));
  assert.ok(usageHtml.includes('>30 Days<'));
  assert.ok(usageHtml.includes('>All<'));
  assert.ok(usageHtml.includes('Est. Cost'));
  assert.ok(usageHtml.includes('>Models<'));
  assert.equal(usageHtml.includes('Est. Cost (USD)'), false);
  assert.equal(usageHtml.includes('By Model'), false);
  assert.equal(usageHtml.includes('>Est. USD<'), false);
  assert.ok(usageHtml.includes('Today'));
  assert.ok(usageHtml.includes('Daily Avg'));
  assert.ok(usageHtml.includes('Per Chat'));
  assert.ok(usageHtml.includes('Daily Activity'));
  assert.ok(usageHtml.includes('Top Sessions'));
  assert.ok(usageHtml.includes('agt-usage-meta'));
  assert.ok(usageHtml.includes('12.0M'));
  assert.ok(usageHtml.includes('5.0M'));
  assert.ok(usageHtml.includes('2.4M'));
  assert.ok(usageHtml.includes('12m / day'));

  // Click heatmap dot -> re-requests Usage with selectedDateKey
  const dot = ctrl.topbar.shadow.querySelector('[data-date="2026-11-24"]');
  dot.dispatchEvent({ type: 'click' });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(usageCalls[1].selectedDateKey, '2026-11-24');
  assert.ok(ctrl.topbar.shadow.querySelector('.agt-popover').innerHTML.includes('Day Filtered Chat'));

  // Esc closes popover
  doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(ctrl.topbar.getOpenPanel(), null);
  assert.equal(ctrl.topbar.shadow.querySelector('.agt-popover').hidden, true);

  // Extreme narrow composer (<220px) triggers fallback row under agent-input-box
  composerFooter._rect = { left: 20, top: 660, right: 220, bottom: 690, width: 200, height: 30 };
  inputBox._rect = { left: 20, top: 600, right: 220, bottom: 700, width: 200, height: 100 };
  ctrl.refreshNow();
  assert.equal(ctrl.composer.host.parentElement, inputBox.parentElement);
  assert.equal(inputBox.nextSibling, ctrl.composer.host);
  } finally {
    ctrl.dispose();
  }
});

function buildSplitPaneNode(doc, { paneId, cascadeId, modelLabel, unfocused = false }) {
  const outer = doc.createElement('div');
  outer.setAttribute('data-pane-id', paneId);
  outer.setAttribute('data-tiling-pane', 'top');

  const inner = doc.createElement('div');
  inner.setAttribute('data-pane-id', paneId);
  if (unfocused) inner.setAttribute('data-pane-unfocused', '');

  const convView = doc.createElement('div');
  convView.setAttribute('data-testid', 'conversation-view');
  convView.setAttribute('data-cascade-id', cascadeId);

  const inputBox = doc.createElement('div');
  inputBox.setAttribute('data-testid', 'agent-input-box');
  inputBox._rect = { left: 20, top: 600, right: 620, bottom: 700, width: 600, height: 100 };

  const footer = doc.createElement('div');
  footer.className = 'agy-composer-footer flex w-full items-center justify-between';
  footer._rect = { left: 20, top: 660, right: 620, bottom: 690, width: 600, height: 30 };

  const leftCluster = doc.createElement('div');
  leftCluster.className = 'flex items-center';
  const trigger = doc.createElement('button');
  trigger.setAttribute('data-testid', 'model-selector-trigger');
  trigger.setAttribute('aria-label', `Select model, current: ${modelLabel}`);
  leftCluster.appendChild(trigger);

  const rightCluster = doc.createElement('div');
  rightCluster.className = 'shrink-0 flex items-center';

  footer.appendChild(leftCluster);
  footer.appendChild(rightCluster);
  inputBox.appendChild(footer);
  convView.appendChild(inputBox);
  inner.appendChild(convView);
  outer.appendChild(inner);

  return { outer, inner, convView, inputBox, footer, leftCluster, rightCluster, trigger };
}

test('mount: nested split panes resolve [data-cascade-id], switch focus, clear stale context, and handle New Chat', async () => {
  const id1 = '11111111-1111-1111-1111-111111111111';
  const id2 = '22222222-2222-2222-2222-222222222222';
  const { win, doc, pane } = createFakeDom('https://127.0.0.1:43000/');
  pane.remove();

  const pane1 = buildSplitPaneNode(doc, {
    paneId: 'pane-1',
    cascadeId: id1,
    modelLabel: 'Gemini 4 Neon Extra High',
    unfocused: true
  });
  const pane2 = buildSplitPaneNode(doc, {
    paneId: 'pane-2',
    cascadeId: id2,
    modelLabel: 'Claude Opus 5.5 (High)',
    unfocused: false
  });
  doc.body.appendChild(pane1.outer);
  doc.body.appendChild(pane2.outer);

  const sessionIds = [];
  const contextIds = [];
  const quotaModels = [];

  const api = {
    getQuota: async ({ currentModel }) => {
      quotaModels.push(currentModel);
      return { ok: true, data: { summaryRings: {}, pools: [] } };
    },
    getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
    getSession: async ({ conversationId }) => {
      sessionIds.push(conversationId);
      return {
        ok: true,
        data: {
          main: {
            turns: 1,
            steps: 2,
            inputTokens: 100,
            outputTokens: 50,
            cacheReadTokens: 200,
            totalTokens: 350,
            waterline: { usedTokens: 300, contextLimit: 512000, ratio: 0.001, percent: 0, level: 'green' },
            primaryModel: { displayName: conversationId === id2 ? 'Claude Opus 5.5' : 'Gemini 4 Neon' },
            cost: { priced: false, costUsd: null }
          },
          totalTokens: 350,
          totalCost: { priced: false, costUsd: null, hasUnpriced: true },
          subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
        }
      };
    },
    getContext: async ({ conversationId }) => {
      contextIds.push(conversationId);
      return {
        ok: true,
        data: {
          breakdownAvailable: true,
          exactPromptTokens: 300,
          waterline: { usedTokens: 300, contextLimit: 512000, ratio: 0.001, percent: 0, level: 'green' },
          categories: [{ key: 'system_prompt', label: 'System Prompt', tokens: 300, percent: 100 }]
        }
      };
    }
  };

  const ctrl = mount.start({ win, doc, api });
  try {
    await new Promise((r) => setTimeout(r, 15));

    // Both pane-1 and pane-2 mount their own composer bars simultaneously without duplicate IDs;
    // ctrl.composer points to the focused pane-2 (resolved via inner [data-pane-unfocused])
    assert.equal(ctrl.composers.size, 2);
    const comp1 = ctrl.composers.get('pane:pane-1');
    const comp2 = ctrl.composers.get('pane:pane-2');
    assert.ok(comp1 && comp2 && comp1 !== comp2);
    assert.equal(comp1.host.id, '');
    assert.equal(comp2.host.id, '');
    assert.equal(comp1.host.getAttribute('data-agy-pitot-composer'), 'true');
    assert.equal(comp2.host.getAttribute('data-agy-pitot-composer'), 'true');
    assert.equal(comp1.host.parentElement, pane1.leftCluster);
    assert.equal(pane1.trigger.nextSibling, comp1.host);
    assert.equal(comp2.host.parentElement, pane2.leftCluster);
    assert.equal(pane2.trigger.nextSibling, comp2.host);

    assert.equal(ctrl.getState().activeConversationId, id2);
    assert.equal(ctrl.composer, comp2);
    assert.equal(ctrl.composer.host.parentElement, pane2.leftCluster);
    assert.equal(pane2.trigger.nextSibling, ctrl.composer.host);
    assert.equal(ctrl.composer.host.style.display, 'inline-flex');
    assert.ok(sessionIds.includes(id1) && sessionIds.includes(id2));

    // Repeated sync preserves position inside leftCluster after trigger
    ctrl.refreshNow();
    ctrl.refreshNow();
    assert.equal(ctrl.composer.host.parentElement, pane2.leftCluster);
    assert.equal(pane2.trigger.nextSibling, ctrl.composer.host);
    assert.equal(comp1.host.parentElement, pane1.leftCluster);
    assert.equal(pane1.trigger.nextSibling, comp1.host);

    // Open context for id2 (focused pane-2)
    comp2.shadow.querySelector('[data-trigger="context"]').dispatchEvent({ type: 'click' });
    await new Promise((r) => setTimeout(r, 15));
    assert.deepEqual(contextIds, [id2]);
    assert.equal(comp2.getOpenCard(), 'context');

    // Clicking unfocused pane-1's Context trigger fetches id1 and closes pane-2's open card
    comp1.shadow.querySelector('[data-trigger="context"]').dispatchEvent({ type: 'click' });
    await new Promise((r) => setTimeout(r, 15));
    assert.deepEqual(contextIds, [id2, id1]);
    assert.equal(comp1.getOpenCard(), 'context');
    assert.equal(comp2.getOpenCard(), null);

    // Switch focus back to pane-1 (already loaded, zero flash)
    pane1.inner.attributes.delete('data-pane-unfocused');
    pane2.inner.setAttribute('data-pane-unfocused', '');
    doc.dispatchEvent({ type: 'click', target: pane1.trigger });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(ctrl.getState().activeConversationId, id1);
    assert.equal(ctrl.composer, comp1);
    assert.equal(ctrl.composer.host.parentElement, pane1.leftCluster);
    assert.equal(pane1.trigger.nextSibling, ctrl.composer.host);
    assert.equal(comp1.shadow.querySelector('[data-slot="session-val"]').textContent, '0.3K');

    // Re-opening context on newly focused pane-1 fetches for id1 cleanly
    if (comp1.getOpenCard() === 'context') comp1.close();
    comp1.shadow.querySelector('[data-trigger="context"]').dispatchEvent({ type: 'click' });
    await new Promise((r) => setTimeout(r, 15));
    assert.deepEqual(contextIds, [id2, id1, id1]);

    // Unsaved New Chat ("conversation") keeps Area A visible with empty slots and does NOT steal URL UUID, while updating quota model hint
    const prevCalls = sessionIds.length;
    win.location.href = `https://127.0.0.1:43000/c/${id2}`;
    pane1.convView.setAttribute('data-cascade-id', 'conversation');
    pane1.trigger.setAttribute('aria-label', 'Select model, current: Gemini 4 Carbon (High)');
    ctrl.refreshNow();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(ctrl.getState().activeConversationId, null);
    assert.equal(ctrl.composer.host.style.display, 'inline-flex');
    assert.equal(ctrl.composer.shadow.querySelector('[data-slot="session-val"]').textContent, '');
    assert.equal(ctrl.composer.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '');
    assert.equal(ctrl.composer.shadow.querySelector('[data-trigger="session"]').getAttribute('data-empty'), 'true');
    assert.equal(ctrl.composer.shadow.querySelector('[data-trigger="context"]').getAttribute('data-empty'), 'true');
    assert.equal(ctrl.composer.shadow.querySelector('[data-trigger="subagents"]').hidden, true);
    // Unfocused pane-2 still refreshed id2, while pane-1 ("conversation") did not fetch id2
    assert.equal(sessionIds.length, prevCalls + 1);
    assert.equal(sessionIds[sessionIds.length - 1], id2);
    assert.equal(quotaModels[quotaModels.length - 1], 'Gemini 4 Carbon (High)');

    // Removing composer anchors entirely (e.g. non-chat view) disposes pane bars & hides dormant composer
    pane1.outer.remove();
    pane2.outer.remove();
    ctrl.refreshNow();
    assert.equal(ctrl.composers.size, 0);
    assert.equal(ctrl.composer.host.style.display, 'none');
  } finally {
    ctrl.dispose();
  }
});

test('mount: uses Navigation API without touching history, and detached fallback never throws Illegal invocation', async () => {
  // 1. With window.navigation: history.pushState / replaceState stay untouched
  const { win: winNav, doc: docNav } = createFakeDom('https://127.0.0.1:43000/');
  const navListeners = new Map();
  winNav.navigation = {
    addEventListener(type, fn) {
      const list = navListeners.get(type) || [];
      list.push(fn);
      navListeners.set(type, list);
    },
    removeEventListener(type, fn) {
      navListeners.set(type, (navListeners.get(type) || []).filter((f) => f !== fn));
    }
  };
  const origPush = winNav.history.pushState;
  const origReplace = winNav.history.replaceState;
  const seenIds = [];
  const ctrl1 = mount.start({
    win: winNav,
    doc: docNav,
    api: {
      getQuota: async () => ({ ok: true, data: { summaryRings: {}, pools: [] } }),
      getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
      getSession: async ({ conversationId }) => {
        seenIds.push(conversationId);
        return { ok: false };
      }
    }
  });
  assert.equal(winNav.history.pushState, origPush);
  assert.equal(winNav.history.replaceState, origReplace);

  const id3 = '33333333-3333-3333-3333-333333333333';
  winNav.location.href = `https://127.0.0.1:43000/c/${id3}`;
  for (const fn of navListeners.get('currententrychange') || []) fn();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(ctrl1.getState().activeConversationId, id3);
  assert.equal(seenIds[0], id3);
  ctrl1.dispose();
  assert.equal((navListeners.get('currententrychange') || []).length, 0);

  // 2. Fallback without window.navigation: detached (cond ? history.pushState : history.replaceState)(...) works
  const { win: winHist, doc: docHist } = createFakeDom('https://127.0.0.1:43000/');
  const strictHistory = {
    pushState(_s, _t, nextUrl) {
      if (this !== strictHistory) throw new TypeError('Illegal invocation');
      if (nextUrl) winHist.location.href = String(nextUrl);
    },
    replaceState(_s, _t, nextUrl) {
      if (this !== strictHistory) throw new TypeError('Illegal invocation');
      if (nextUrl) winHist.location.href = String(nextUrl);
    }
  };
  winHist.history = strictHistory;

  const ctrl2 = mount.start({
    win: winHist,
    doc: docHist,
    api: {
      getQuota: async () => ({ ok: true, data: { summaryRings: {}, pools: [] } }),
      getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
      getSession: async () => ({ ok: false })
    }
  });
  const id4 = '44444444-4444-4444-4444-444444444444';
  const detachedPush = winHist.history.pushState;
  detachedPush({}, '', `https://127.0.0.1:43000/c/${id4}`);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(ctrl2.getState().activeConversationId, id4);
  ctrl2.dispose();
});

test('topbar: clicking a Token Activity dot >7 days ago auto-switches period from 7D to 30D', async () => {
  const { win, doc } = createFakeDom();
  const usageCalls = [];

  const heatmap30 = [];
  for (let i = 29; i >= 0; i--) {
    const dt = new Date(Date.UTC(2026, 10, 24 - i));
    const dk = dt.toISOString().slice(0, 10);
    heatmap30.push({ dateKey: dk, totalTokens: i === 20 ? 100000 : 1000, costUsd: 1, hasUnpriced: false, level: 2 });
  }

  const ctrl = mount.start({
    win,
    doc,
    api: {
      getQuota: async () => ({ ok: true, data: { summaryRings: {}, pools: [] } }),
      getToday: async () => ({ ok: true, data: { totalTokens: 1000 } }),
      getSession: async () => ({ ok: false }),
      getUsage: async ({ period, selectedDateKey }) => {
        usageCalls.push({ period, selectedDateKey });
        return {
          ok: true,
          data: {
            today: { totalTokens: 1000 },
            summary: { tokens: 1000, estUsd: 1, avg7dTokens: 1000, avgPerChatTokens: 1000, dailyTimeMs: 60000 },
            heatmap: heatmap30,
            byModel: [],
            topSessions: []
          }
        };
      }
    }
  });

  try {
    ctrl.topbar.openPanel('usage');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ctrl.topbar.getState().period, '7D');

    // Click recent dot (within 7 days) -> stays 7D
    const recentDate = heatmap30[27].dateKey;
    ctrl.topbar.shadow.querySelector(`[data-date="${recentDate}"]`).dispatchEvent({ type: 'click' });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ctrl.topbar.getState().period, '7D');
    assert.equal(usageCalls[usageCalls.length - 1].period, '7D');
    assert.equal(usageCalls[usageCalls.length - 1].selectedDateKey, recentDate);

    // Click old dot (>7 days ago) -> switches 7D to 30D
    const oldDate = heatmap30[5].dateKey;
    ctrl.topbar.shadow.querySelector(`[data-date="${oldDate}"]`).dispatchEvent({ type: 'click' });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ctrl.topbar.getState().period, '30D');
    assert.equal(usageCalls[usageCalls.length - 1].period, '30D');
    assert.equal(usageCalls[usageCalls.length - 1].selectedDateKey, oldDate);
    assert.equal(
      ctrl.topbar.shadow.querySelector('[data-period="30D"]').getAttribute('data-active'),
      'true'
    );
  } finally {
    ctrl.dispose();
  }
});

test('composer-bar: Session card renders aligned 3-tier layout, effort model name, and single total cost', () => {
  const { win, doc } = createFakeDom();
  const bar = composerBar.createComposerBar({ doc, win });
  try {
    const baseMain = {
      turns: 2,
      steps: 10,
      inputTokens: 570000,
      outputTokens: 71500,
      cacheReadTokens: 4000000,
      totalTokens: 4641500,
      cacheHitRate: 0.875,
      avgTtftMs: 6300,
      outputSpeedTps: 150,
      modelTimeMs: 647000,
      waterline: { usedTokens: 200000, contextLimit: 512000, ratio: 0.39, percent: 39, level: 'green' },
      primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
      cost: { priced: true, costUsd: 3.42 }
    };

    bar.updateSession({
      main: baseMain,
      totalTokens: 4641500,
      totalCost: { priced: true, costUsd: 3.42, hasUnpriced: false },
      subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
    });
    bar.openCard('session');

    const popNoSub = bar.shadow.querySelector('.agt-popover').innerHTML;
    // Single-model main session shows full model + effort directly in Session header and omits bottom Models section
    assert.ok(popNoSub.includes('agt-model-chip'));
    assert.ok(popNoSub.includes('Gemini 4 Neon (High)'));
    assert.equal(popNoSub.includes('agt-sec-models'), false);
    assert.equal(popNoSub.includes('toggle-more-stats'), false);
    assert.ok(popNoSub.includes('2 turns · 10 steps'));
    assert.ok(popNoSub.includes('4.6M'));
    assert.ok(popNoSub.includes('71.5K'));
    assert.ok(popNoSub.includes('$3.42'));
    assert.ok(popNoSub.includes('Tokens &amp; Cache'));
    assert.ok(popNoSub.includes('Hit 87.5%'));
    assert.ok(popNoSub.includes('agt-stack-bar'));
    assert.ok(popNoSub.includes('agt-tok-mix'));
    assert.equal(popNoSub.includes('agt-block-quiet'), false);
    assert.ok(popNoSub.includes('Speed'));
    assert.ok(popNoSub.includes('TTFT'));
    assert.ok(popNoSub.includes('Active Time'));
    assert.equal(popNoSub.includes('agt-hero-split'), false);

    bar.updateSession({
      main: baseMain,
      totalTokens: 5100000,
      totalCost: { priced: true, costUsd: 4.12, hasUnpriced: false },
      subagentSummary: { runningCount: 0, totalCount: 2, hasRunning: false, badgeText: '0/2', items: [] }
    });
    const popWithSub = bar.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(popWithSub.includes('agt-hero-split'));
    assert.ok(popWithSub.includes('Main 4.6M · Sub 459K'));
    assert.ok(popWithSub.includes('Main: 4.6M ($3.42) · 2 subagents: 459K'));
    assert.ok(popWithSub.includes('$4.12'));
    assert.ok(popWithSub.includes('5.1M'));
  } finally {
    bar.dispose();
  }
});

test('composer-bar: clean 16px Context ring without center compaction count while popover compaction pill survives updateContext', () => {
  const { win, doc } = createFakeDom();
  const bar = composerBar.createComposerBar({ doc, win });
  try {
    const makeMain = (compaction) => ({
      turns: 4,
      steps: 18,
      inputTokens: 12000,
      outputTokens: 3000,
      cacheReadTokens: 11000,
      totalTokens: 26000,
      cacheHitRate: 0.48,
      avgTtftMs: 1200,
      outputSpeedTps: 120,
      modelTimeMs: 15000,
      waterline: { usedTokens: 23014, contextLimit: 512000, ratio: 23014 / 512000, percent: 4, level: 'green' },
      compaction,
      primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (xhigh)' },
      cost: { priced: true, costUsd: 0.12 }
    });

    // Uncompacted: 16px ring, empty center, no banner
    bar.updateSession({
      main: makeMain({ compacted: false, count: 0, lastBeforeTokens: null, lastAfterTokens: null }),
      totalTokens: 26000,
      totalCost: { priced: true, costUsd: 0.12, hasUnpriced: false },
      subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
    });
    assert.equal(bar.shadow.querySelector('[data-trigger="context"]').getAttribute('data-compacted'), 'false');
    const uncompRing = bar.shadow.querySelector('[data-slot="ctx-ring"]').innerHTML;
    assert.ok(uncompRing.includes('width="16"'));
    assert.equal(uncompRing.includes('data-ring-label'), false);

    // 1x compacted: persistent ring stays clean (no center number), popover pill shows ↻ 1×
    bar.updateSession({
      main: makeMain({ compacted: true, count: 1, lastBeforeTokens: 514867, lastAfterTokens: 23014 }),
      totalTokens: 26000,
      totalCost: { priced: true, costUsd: 0.12, hasUnpriced: false },
      subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
    });
    assert.equal(bar.shadow.querySelector('[data-trigger="context"]').getAttribute('data-compacted'), 'true');
    const ring1x = bar.shadow.querySelector('[data-slot="ctx-ring"]').innerHTML;
    assert.ok(ring1x.includes('width="16"'));
    assert.equal(ring1x.includes('data-ring-text'), false);
    assert.equal(ring1x.includes('data-ring-label'), false);

    bar.openCard('context');
    bar.updateContext({
      breakdownAvailable: true,
      exactPromptTokens: 23014,
      waterline: { usedTokens: 23014, contextLimit: 512000, ratio: 23014 / 512000, percent: 4, level: 'green' },
      categories: [{ key: 'system_prompt', label: 'System Prompt', tokens: 23014, percent: 100 }]
    });
    assert.equal(bar.shadow.querySelector('[data-slot="ctx-ring"]').innerHTML.includes('data-ring-text'), false);
    const html1x = bar.shadow.querySelector('.agt-popover').innerHTML;
    assert.equal(html1x.includes('agt-compact-banner'), false);
    assert.ok(html1x.includes('agt-ctx-compact'));
    assert.ok(html1x.includes('↻ 1×'));
    assert.ok(html1x.includes('Compacted 1×'));
    assert.ok(html1x.includes('514.9K → 23.0K'));
    assert.equal(html1x.includes('#c49bf5'), false);
    assert.ok(html1x.indexOf('agt-ctx-compact') < html1x.indexOf('agt-ctx-list'));

    // 3x compacted -> ring stays clean, inline pill shows "↻ 3×" with "Last " tooltip
    bar.updateSession({
      main: makeMain({ compacted: true, count: 3, lastBeforeTokens: 514867, lastAfterTokens: 23014 }),
      totalTokens: 26000,
      totalCost: { priced: true, costUsd: 0.12, hasUnpriced: false },
      subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
    });
    assert.equal(bar.shadow.querySelector('[data-slot="ctx-ring"]').innerHTML.includes('data-ring-text'), false);
    const html3x = bar.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(html3x.includes('↻ 3×'));
    assert.ok(html3x.includes('Compacted 3×'));
    assert.ok(html3x.includes('Last 514.9K → 23.0K'));

    // 12x compacted -> ring stays clean, inline pill keeps exact "↻ 12×" and tooltip "Compacted 12×"
    bar.updateSession({
      main: makeMain({ compacted: true, count: 12, lastBeforeTokens: 514867, lastAfterTokens: 23014 }),
      totalTokens: 26000,
      totalCost: { priced: true, costUsd: 0.12, hasUnpriced: false },
      subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
    });
    assert.equal(bar.shadow.querySelector('[data-slot="ctx-ring"]').innerHTML.includes('data-ring-text'), false);
    assert.ok(bar.shadow.querySelector('.agt-popover').innerHTML.includes('↻ 12×'));
    assert.ok(bar.shadow.querySelector('.agt-popover').innerHTML.includes('Compacted 12×'));
  } finally {
    bar.dispose();
  }
});

test('topbar: Quota panel renders official names, 5h/Weekly limits, Ultra (5x), per-pool Last reset, and local cycle usage', () => {
  const { win, doc } = createFakeDom();
  const bar = topbarBar.createTopbarBar({ doc, win });
  try {
    const nowMs = Date.UTC(2026, 10, 24, 12, 0);
    bar.updateQuota({
      profile: { planBadge: 'Ultra', planFullName: 'Google AI Ultra (5x)' },
      updatedAtMs: nowMs,
      summaryRings: {
        window5h: { remainingFraction: 0.79, percent: 79 },
        window7d: { remainingFraction: 0.94, percent: 94 }
      },
      pools: [
        {
          poolKey: 'gemini_main',
          title: 'Gemini Models',
          bucket5h: { label: '5h limit', percent: 79, countdown: '14m' },
          bucket7d: { label: 'Weekly limit', percent: 94, countdown: '6d 14h' },
          weeklyCycle: {
            lastResetAtMs: nowMs - 10 * 3600000
          },
          cycleUsage: {
            sinceMs: nowMs - 10 * 3600000,
            totalTokens: 142_300_000,
            costUsd: 38.4,
            isPriced: true,
            hasUnpriced: false,
            callCount: 42
          },
          buckets: []
        },
        {
          poolKey: 'claude_3p',
          title: 'Claude and GPT models',
          bucket5h: { label: '5h limit', percent: 100, countdown: null },
          bucket7d: { label: 'Weekly limit', percent: 100, countdown: null },
          weeklyCycle: {
            lastResetAtMs: null
          },
          cycleUsage: {
            sinceMs: null,
            totalTokens: 0,
            costUsd: null,
            isPriced: false,
            hasUnpriced: false,
            callCount: 0
          },
          buckets: []
        }
      ]
    });
    bar.openPanel('quota');

    const html = bar.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(html.includes('data-plan="ultra5"'));
    assert.ok(html.includes('>Google AI Ultra<'));
    assert.ok(html.includes('>5x<'));
    assert.equal(html.includes('title="Google AI Ultra (5x)"'), false);
    assert.ok(html.includes('Gemini Models'));
    assert.ok(html.includes('Claude and GPT models'));
    assert.ok(html.includes('5h limit'));
    assert.ok(html.includes('Weekly limit'));
    assert.ok(html.includes('agt-quota-meta'));
    assert.ok(html.includes('agt-q-pct'));
    assert.ok(html.includes('agt-q-phrase'));
    assert.ok(html.includes('agt-q-word'));
    assert.ok(html.includes('agt-q-time'));
    assert.ok(html.includes('Resets in'));
    assert.ok(html.indexOf('agt-q-phrase') < html.indexOf('agt-q-pct'));
    assert.ok(html.includes('Last reset:'));
    assert.ok(html.includes('142.3M'));
    assert.ok(html.includes('~$38.40'));
    assert.ok(html.includes('data-tip="Local usage since last reset"'));
    assert.ok(html.includes('>No usage<'));
    assert.equal(html.includes('Early cycle'), false);
    assert.equal(html.includes('On track'), false);
    assert.equal(html.includes('On pace'), false);
    assert.equal(html.includes('High burn'), false);
    assert.equal(html.includes('Fuck Anthropic'), false);
    assert.equal(html.includes('Next reset'), false);

    // Low-quota (<30% orange, <15% red) semantic colors apply to trigger ring and pool bars
    bar.updateQuota({
      profile: { planBadge: 'Ultra', planFullName: 'Google AI Ultra (5x)' },
      updatedAtMs: nowMs,
      summaryRings: {
        window5h: { remainingFraction: 0.12, percent: 12, poolKey: 'gemini_main' },
        window7d: { remainingFraction: 0.25, percent: 25, poolKey: 'gemini_main' }
      },
      pools: [
        {
          poolKey: 'gemini_main',
          title: 'Gemini Models',
          bucket5h: { label: '5h limit', percent: 12, countdown: '10m' },
          bucket7d: { label: 'Weekly limit', percent: 25, countdown: '2d' },
          buckets: []
        }
      ]
    });
    assert.ok(bar.shadow.querySelector('[data-slot="ring-5h"]').innerHTML.includes(styles.THEMES.dark.contextLevels.red));
    const lowHtml = bar.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(lowHtml.includes(styles.THEMES.dark.contextLevels.red));
    assert.ok(lowHtml.includes(styles.THEMES.dark.contextLevels.orange));
    assert.ok(lowHtml.includes('title="Active pool"'));

    // Resetting countdown omits .agt-q-word so no extra empty span gap is rendered
    bar.updateQuota({
      profile: { planBadge: 'Ultra', planFullName: 'Google AI Ultra (5x)' },
      updatedAtMs: nowMs,
      summaryRings: {},
      pools: [
        {
          poolKey: 'gemini_main',
          title: 'Gemini Models',
          bucket5h: { label: '5h limit', percent: 100, countdown: 'Resetting' },
          buckets: []
        }
      ]
    });
    const resettingHtml = bar.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(resettingHtml.includes('agt-q-phrase'));
    assert.ok(resettingHtml.includes('Resetting'));
    assert.equal(resettingHtml.includes('agt-q-word'), false);
  } finally {
    bar.dispose();
  }
});

test('topbar: unified tabbed panel clamps at 388px, preserves full username row, remembers last tab, and uses no-wrap flex CSS', () => {
  const { win, doc } = createFakeDom();
  win.innerWidth = 436;
  const bar = topbarBar.createTopbarBar({ doc, win });
  try {
    const telemetryTrigger = bar.shadow.querySelector('[data-trigger="telemetry"]');
    telemetryTrigger._rect = { left: 260, top: 8, right: 340, bottom: 34, width: 80, height: 26 };

    const sampleUsage = {
      today: { totalTokens: 1000 },
      summary: { tokens: 1000, estUsd: 1.5, avg7dTokens: 1000, avgPerChatTokens: 1000, dailyTimeMs: 60000 },
      heatmap: [],
      byModel: [{ displayName: 'Gemini 4 Neon', totalTokens: 1000, isPriced: true, costUsd: 1.5 }],
      topSessions: [
        {
          title: 'Chat',
          primaryModel: { displayName: 'Gemini 4 Neon' },
          totalTokens: 1000,
          subagentCount: 0,
          isPriced: true,
          costUsd: 1.5,
          hasUnpriced: false
        }
      ]
    };

    bar.updateUsage(sampleUsage, { profile: { name: 'Naerelyth Long Name', email: 'pilot@example.com', planBadge: 'Ultra', planFullName: 'Google AI Ultra (5x)', initials: 'NA' } });
    bar.openPanel('usage');
    const pop = bar.shadow.querySelector('.agt-popover');
    assert.ok(pop.innerHTML.includes('Naerelyth Long Name'));
    assert.ok(pop.innerHTML.includes('data-plan="ultra5"'));
    assert.ok(pop.innerHTML.includes('>Google AI Ultra<'));
    assert.ok(pop.innerHTML.includes('>5x<'));
    assert.equal(pop.innerHTML.includes('title="Naerelyth Long Name"'), false);
    assert.equal(pop.innerHTML.includes('title="Google AI Ultra (5x)"'), false);
    // Right-aligned: desiredLeft = 340 - 388 = -48 -> clamped to 8px
    assert.equal(pop.style.left, '8px');

    // Closing and clicking unified trigger remembers Usage tab
    bar.close();
    telemetryTrigger.dispatchEvent({ type: 'click' });
    assert.equal(bar.getOpenPanel(), 'usage');

    // Fallback to planBadge when planFullName is absent
    bar.updateUsage(sampleUsage, { profile: { name: 'Pilot', email: 'pilot@example.com', planBadge: 'Ultra', initials: 'PI' } });
    assert.ok(pop.innerHTML.includes('>Ultra<'));
    assert.equal(pop.innerHTML.includes('Google AI Ultra (5x)'), false);

    // CSS assertions for no-wrap badge, 388px unified panel, Q3 quota meta, U1 3-col model meta, and 30-day mini-bar chart
    assert.deepEqual(styles.COLORS.heatmapRamp, ['#343944', '#1b466e', '#2c70ad', '#52a3e8', '#b5dcff']);
    assert.ok(styles.TOPBAR_CSS.includes('repeat(30, minmax(0, 1fr))'));
    assert.match(styles.TOPBAR_CSS, /\.agt-heat-bar\s*\{[^}]*min-height:\s*2px;[^}]*border-radius:\s*2px;/s);
    assert.match(styles.SHARED_CSS, /\.agt-badge\s*\{[^}]*white-space:\s*nowrap;[^}]*flex-shrink:\s*0;/s);
    assert.match(styles.TOPBAR_CSS, /\.agt-panel\s*\{[^}]*width:\s*388px;/s);
    assert.match(styles.TOPBAR_CSS, /\.agt-quota-meta\s*\{[^}]*display:\s*inline-grid;[^}]*grid-template-columns:\s*minmax\(0,\s*auto\)\s+42px;[^}]*white-space:\s*nowrap;/s);
    assert.match(styles.TOPBAR_CSS, /\.agt-usage-meta\s*\{[^}]*display:\s*inline-grid;[^}]*grid-template-columns:\s*30px\s+minmax\(46px,\s*auto\)\s+60px;[^}]*white-space:\s*nowrap;/s);
  } finally {
    bar.dispose();
  }
});

test('mount: 3-pane and 4-pane splits (narrow fallback, 2x2 vertical popover flip, global popover mutex, and pane close cleanup)', async () => {
  const id1 = '11111111-1111-1111-1111-111111111111';
  const id2 = '22222222-2222-2222-2222-222222222222';
  const id3 = '33333333-3333-3333-3333-333333333333';
  const id4 = '44444444-4444-4444-4444-444444444444';

  const { win, doc, pane } = createFakeDom('https://127.0.0.1:43000/');
  win.innerWidth = 1400;
  win.innerHeight = 800;
  pane.remove();

  const pane1 = buildSplitPaneNode(doc, { paneId: 'pane-1', cascadeId: id1, modelLabel: 'Gemini 4 Neon (High)', unfocused: false });
  const pane2 = buildSplitPaneNode(doc, { paneId: 'pane-2', cascadeId: id2, modelLabel: 'Gemini 4 Carbon (High)', unfocused: true });
  const pane3 = buildSplitPaneNode(doc, { paneId: 'pane-3', cascadeId: id3, modelLabel: 'Claude Opus 5.5 (High)', unfocused: true });
  for (const p of [pane1, pane2, pane3]) {
    p.footer._rect = { left: 20, top: 660, right: 460, bottom: 690, width: 440, height: 30 };
    p.inputBox._rect = { left: 20, top: 600, right: 460, bottom: 700, width: 440, height: 100 };
    doc.body.appendChild(p.outer);
  }

  const tokensById = { [id1]: 100000, [id2]: 200000, [id3]: 300000, [id4]: 400000 };
  const api = {
    getQuota: async () => ({ ok: true, data: { summaryRings: {}, pools: [] } }),
    getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
    getSession: async ({ conversationId }) => {
      const tok = tokensById[conversationId] || 0;
      return {
        ok: true,
        data: {
          main: {
            turns: 1,
            steps: 2,
            inputTokens: tok,
            outputTokens: 100,
            cacheReadTokens: 0,
            totalTokens: tok + 100,
            cacheHitRate: 0,
            avgTtftMs: 1000,
            outputSpeedTps: 100,
            modelTimeMs: 5000,
            waterline: { usedTokens: tok, contextLimit: 1000000, ratio: tok / 1000000, percent: Math.round((tok / 1000000) * 100), level: 'green' },
            primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
            cost: { priced: true, costUsd: 1.0 }
          },
          totalTokens: tok + 100,
          totalCost: { priced: true, costUsd: 1.0, hasUnpriced: false },
          subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
        }
      };
    }
  };

  const ctrl = mount.start({ win, doc, api });
  try {
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ctrl.composers.size, 3);

    const c1 = ctrl.composers.get('pane:pane-1');
    const c2 = ctrl.composers.get('pane:pane-2');
    const c3 = ctrl.composers.get('pane:pane-3');
    assert.equal(c1.shadow.querySelector('[data-slot="session-val"]').textContent, '100 t/s');
    assert.equal(c2.shadow.querySelector('[data-slot="session-val"]').textContent, '100 t/s');
    assert.equal(c3.shadow.querySelector('[data-slot="session-val"]').textContent, '100 t/s');
    assert.equal(c1.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '10.0%');
    assert.equal(c2.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '20.0%');
    assert.equal(c3.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '30.0%');
    assert.equal(c1.shadow.querySelector('.agt-comp-row').getAttribute('data-compact'), 'true');
    assert.equal(c2.shadow.querySelector('.agt-comp-row').getAttribute('data-compact'), 'true');
    assert.equal(c3.shadow.querySelector('.agt-comp-row').getAttribute('data-compact'), 'true');

    // Global popover mutex: opening pane-1, then topbar, then pane-3
    c1.shadow.querySelector('[data-trigger="session"]').dispatchEvent({ type: 'click' });
    assert.equal(c1.getOpenCard(), 'session');
    ctrl.topbar.shadow.querySelector('[data-trigger="telemetry"]').dispatchEvent({ type: 'click' });
    assert.equal(ctrl.topbar.getOpenPanel(), 'quota');
    assert.equal(c1.getOpenCard(), null);

    c3.shadow.querySelector('[data-trigger="session"]').dispatchEvent({ type: 'click' });
    assert.equal(c3.getOpenCard(), 'session');
    assert.equal(c1.getOpenCard(), null);
    assert.equal(ctrl.topbar.getOpenPanel(), null);

    // Add 4th extreme narrow pane (<220px) near top edge of viewport (2x2 split top-right quadrant)
    const pane4 = buildSplitPaneNode(doc, { paneId: 'pane-4', cascadeId: id4, modelLabel: 'Gemini 4 Neon (High)', unfocused: true });
    pane4.footer._rect = { left: 720, top: 120, right: 920, bottom: 144, width: 200, height: 24 };
    pane4.inputBox._rect = { left: 720, top: 60, right: 920, bottom: 150, width: 200, height: 90 };
    doc.body.appendChild(pane4.outer);

    ctrl.refreshNow();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ctrl.composers.size, 4);

    const c4 = ctrl.composers.get('pane:pane-4');
    assert.equal(c4.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '40.0%');
    assert.equal(c4.shadow.querySelector('.agt-comp-row').getAttribute('data-fallback'), 'true');
    assert.equal(c4.host.parentElement, pane4.inputBox.parentElement);
    assert.equal(pane4.inputBox.nextSibling, c4.host);

    // Top-quadrant trigger flips popover downward instead of clipping above viewport
    const c4SessionBtn = c4.shadow.querySelector('[data-trigger="session"]');
    c4SessionBtn._rect = { left: 730, top: 120, right: 790, bottom: 144, width: 60, height: 24 };
    c4SessionBtn.dispatchEvent({ type: 'click' });
    assert.equal(c4.getOpenCard(), 'session');
    assert.equal(c3.getOpenCard(), null);
    const c4Pop = c4.shadow.querySelector('.agt-popover');
    assert.equal(c4Pop.style.top, '152px');
    assert.equal(c4Pop.style.bottom, 'auto');

    // Close pane-2 and pane-4 -> cleaned up cleanly while pane-1 & pane-3 keep intact
    pane2.outer.remove();
    pane4.outer.remove();
    ctrl.refreshNow();
    assert.equal(ctrl.composers.size, 2);
    assert.ok(ctrl.composers.has('pane:pane-1'));
    assert.ok(ctrl.composers.has('pane:pane-3'));
    assert.equal(c1.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '10.0%');
    assert.equal(c3.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '30.0%');
  } finally {
    ctrl.dispose();
  }
});

test('theme: detectHostTheme handles data-theme, classes, color-scheme, background luminance, and matchMedia', () => {
  assert.ok(styles.SHARED_CSS.includes(':host([data-theme="light"])'));
  assert.ok(styles.SHARED_CSS.includes('color-scheme: light'));

  // 1. data-theme attribute takes precedence
  const docAttr = {
    documentElement: new FakeElement('HTML', null),
    body: new FakeElement('BODY', null)
  };
  docAttr.documentElement.setAttribute('data-theme', 'light');
  assert.equal(styles.detectHostTheme(docAttr, {}), 'light');
  docAttr.documentElement.setAttribute('data-theme', 'dark');
  assert.equal(styles.detectHostTheme(docAttr, {}), 'dark');

  // 2. Class names (html.light / html.dark / vscode-light)
  const docCls = {
    documentElement: new FakeElement('HTML', null),
    body: new FakeElement('BODY', null)
  };
  docCls.documentElement.className = 'antigravity light';
  assert.equal(styles.detectHostTheme(docCls, {}), 'light');
  docCls.documentElement.className = 'antigravity dark';
  assert.equal(styles.detectHostTheme(docCls, {}), 'dark');
  docCls.documentElement.className = '';
  docCls.body.className = 'vscode-light';
  assert.equal(styles.detectHostTheme(docCls, {}), 'light');

  // 3. Computed color-scheme & background luminance (--background and backgroundColor)
  const docLum = {
    documentElement: new FakeElement('HTML', null),
    body: new FakeElement('BODY', null)
  };
  const winLightScheme = {
    getComputedStyle: () => ({ colorScheme: 'light', getPropertyValue: () => '' })
  };
  assert.equal(styles.detectHostTheme(docLum, winLightScheme), 'light');

  const winLightBg = {
    getComputedStyle: (el) => ({
      colorScheme: 'light dark',
      backgroundColor: el.tagName === 'BODY' ? 'rgb(248, 250, 252)' : 'rgba(0, 0, 0, 0)',
      getPropertyValue: (prop) => (prop === '--background' && el.tagName === 'HTML' ? '#ffffff' : '')
    })
  };
  assert.equal(styles.detectHostTheme(docLum, winLightBg), 'light');

  const winDarkBg = {
    getComputedStyle: () => ({
      colorScheme: '',
      backgroundColor: 'rgb(24, 26, 32)',
      getPropertyValue: () => ''
    })
  };
  assert.equal(styles.detectHostTheme(docLum, winDarkBg), 'dark');

  // 4. matchMedia fallback & default dark
  const docEmpty = {
    documentElement: new FakeElement('HTML', null),
    body: new FakeElement('BODY', null)
  };
  const winMediaLight = {
    matchMedia: (q) => ({ matches: q.includes('light') })
  };
  assert.equal(styles.detectHostTheme(docEmpty, winMediaLight), 'light');
  assert.equal(styles.detectHostTheme(docEmpty, {}), 'dark');
});

test('theme: mountController auto-detects light mode and live-syncs host theme switches', async () => {
  const { win, doc } = createFakeDom();
  doc.documentElement = new FakeElement('HTML', doc);
  doc.documentElement.className = 'light';

  let observerCb = null;
  let observerDisconnected = false;
  win.MutationObserver = class FakeMutationObserver {
    constructor(cb) {
      observerCb = cb;
    }
    observe() {}
    disconnect() {
      observerDisconnected = true;
    }
  };

  const mediaListeners = [];
  win.matchMedia = () => ({
    matches: false,
    addEventListener: (_ev, fn) => mediaListeners.push(fn),
    removeEventListener: (_ev, fn) => {
      const idx = mediaListeners.indexOf(fn);
      if (idx >= 0) mediaListeners.splice(idx, 1);
    }
  });

  const fakeApi = {
    getQuota: async () => ({
      ok: true,
      data: {
        updatedAtMs: Date.now(),
        summaryRings: {
          window5h: { remainingFraction: 0.75, percent: 75 },
          window7d: { remainingFraction: 0.5, percent: 50 }
        },
        pools: []
      }
    }),
    getToday: async () => ({ ok: true, data: { totalTokens: 1000 } }),
    getSession: async () => ({
      ok: true,
      data: {
        totalTokens: 5000,
        totalCost: { costUsd: 0.05, priced: true, hasUnpriced: false },
        main: {
          turns: 1,
          steps: 2,
          inputTokens: 1000,
          outputTokens: 500,
          cacheReadTokens: 3500,
          cacheHitRate: 0.777,
          avgTtftMs: 400,
          outputSpeedTps: 60,
          modelTimeMs: 2000,
          primaryModel: { displayName: 'Gemini 4 Neon' },
          cost: { costUsd: 0.05, priced: true },
          waterline: { usedTokens: 100000, contextLimit: 1000000, ratio: 0.1, percent: 10, level: 'green' }
        },
        subagentSummary: { totalCount: 0, runningCount: 0, hasRunning: false, badgeText: '0', items: [] }
      }
    }),
    getUsage: async () => ({
      ok: true,
      data: {
        summary: { tokens: 5000, estUsd: 0.05, dailyAvgTokens: 5000, avgPerChatTokens: 5000, activeDailyTimeMs: 60000 },
        heatmap: [{ dateKey: '2026-11-25', totalTokens: 5000, level: 3, costUsd: 0.05 }],
        byModel: [],
        topSessions: []
      }
    })
  };

  const ctrl = mount.mountController({ win, doc, api: fakeApi });
  try {
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ctrl.getState().theme, 'light');
    assert.equal(ctrl.topbar.host.getAttribute('data-theme'), 'light');
    assert.equal(ctrl.composer.host.getAttribute('data-theme'), 'light');

    // Light-mode ring colors and heatmap ramp are used
    assert.ok(ctrl.topbar.shadow.querySelector('[data-slot="ring-5h"]').innerHTML.includes(styles.THEMES.light.iceBlue));
    assert.ok(ctrl.composer.shadow.querySelector('[data-slot="ctx-ring"]').innerHTML.includes(styles.THEMES.light.contextLevels.green));

    ctrl.topbar.openPanel('usage');
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(ctrl.topbar.shadow.querySelector('.agt-popover').innerHTML.includes(styles.THEMES.light.heatmapRamp[3]));

    // Switch host theme from light -> dark via MutationObserver
    doc.documentElement.className = 'dark';
    assert.ok(typeof observerCb === 'function');
    observerCb();

    assert.equal(ctrl.getState().theme, 'dark');
    assert.equal(ctrl.topbar.host.getAttribute('data-theme'), 'dark');
    assert.equal(ctrl.composer.host.getAttribute('data-theme'), 'dark');
    assert.ok(ctrl.topbar.shadow.querySelector('[data-slot="ring-5h"]').innerHTML.includes(styles.THEMES.dark.iceBlue));
    assert.ok(ctrl.composer.shadow.querySelector('[data-slot="ctx-ring"]').innerHTML.includes(styles.THEMES.dark.contextLevels.green));
    assert.ok(ctrl.topbar.shadow.querySelector('.agt-popover').innerHTML.includes(styles.THEMES.dark.heatmapRamp[3]));
  } finally {
    ctrl.dispose();
  }
  assert.equal(observerDisconnected, true);
  assert.equal(mediaListeners.length, 0);
});

test('split-pane & Top Layer: pane-bounded left alignment, narrow pane fallback, popover="manual" lifecycle, and modal dialog auto-close', async () => {
  const id1 = '11111111-1111-1111-1111-111111111111';
  const id2 = '22222222-2222-2222-2222-222222222222';
  const { win, doc, pane } = createFakeDom('https://127.0.0.1:43000/');
  win.innerWidth = 1400;
  win.innerHeight = 800;
  pane.remove();

  const pane1 = buildSplitPaneNode(doc, { paneId: 'pane-1', cascadeId: id1, modelLabel: 'Gemini 4 Neon (High)', unfocused: false });
  const pane2 = buildSplitPaneNode(doc, { paneId: 'pane-2', cascadeId: id2, modelLabel: 'Gemini 4 Carbon (High)', unfocused: true });
  pane1.outer._rect = { left: 0, top: 40, right: 700, bottom: 800, width: 700, height: 760 };
  pane1.inner._rect = pane1.outer._rect;
  pane1.footer._rect = { left: 20, top: 720, right: 680, bottom: 750, width: 660, height: 30 };
  pane1.inputBox._rect = { left: 20, top: 650, right: 680, bottom: 760, width: 660, height: 110 };

  pane2.outer._rect = { left: 700, top: 40, right: 1400, bottom: 800, width: 700, height: 760 };
  pane2.inner._rect = pane2.outer._rect;
  pane2.footer._rect = { left: 720, top: 720, right: 1380, bottom: 750, width: 660, height: 30 };
  pane2.inputBox._rect = { left: 720, top: 650, right: 1380, bottom: 760, width: 660, height: 110 };

  doc.body.appendChild(pane1.outer);
  doc.body.appendChild(pane2.outer);

  const api = {
    getQuota: async () => ({ ok: true, data: { summaryRings: {}, pools: [] } }),
    getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
    getSession: async () => ({
      ok: true,
      data: {
        main: {
          turns: 1,
          steps: 2,
          inputTokens: 1000,
          outputTokens: 200,
          cacheReadTokens: 0,
          totalTokens: 1200,
          cacheHitRate: 0,
          avgTtftMs: 500,
          outputSpeedTps: 80,
          modelTimeMs: 2500,
          waterline: { usedTokens: 10000, contextLimit: 1000000, ratio: 0.01, percent: 1, level: 'green' },
          primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
          cost: { priced: true, costUsd: 0.01 }
        },
        totalTokens: 1200,
        totalCost: { priced: true, costUsd: 0.01, hasUnpriced: false },
        subagentSummary: {
          runningCount: 0,
          totalCount: 1,
          hasRunning: false,
          badgeText: '0/1',
          items: [
            {
              title: 'Independent Manuscript Reviewer',
              status: 'Done',
              modelDisplayName: 'Gemini 4 Carbon',
              currentContextTokens: 49200,
              waterline: { percent: 10 }
            }
          ]
        }
      }
    })
  };

  const ctrl = mount.start({ win, doc, api });
  try {
    await new Promise((r) => setTimeout(r, 20));
    const c1 = ctrl.composers.get('pane:pane-1');
    const c2 = ctrl.composers.get('pane:pane-2');
    const c1Pop = c1.shadow.querySelector('.agt-popover');
    const c2Pop = c2.shadow.querySelector('.agt-popover');
    const topPop = ctrl.topbar.shadow.querySelector('.agt-popover');

    assert.equal(c1Pop.getAttribute('popover'), 'manual');
    assert.equal(c2Pop.getAttribute('popover'), 'manual');
    assert.equal(topPop.getAttribute('popover'), 'manual');

    // 1a. Left pane trigger with room [320, 366] pure left-aligns inside left pane (320 + 296 = 616 <= 692)
    const c1SubBtn = c1.shadow.querySelector('[data-trigger="subagents"]');
    c1SubBtn._rect = { left: 320, top: 720, right: 366, bottom: 744, width: 46, height: 24 };
    c1SubBtn.dispatchEvent({ type: 'click' });
    assert.equal(c1.getOpenCard(), 'subagents');
    assert.equal(c1Pop.style.left, '320px');
    assert.equal(c1Pop._popoverOpen, true);
    assert.equal(c1Pop.popoverShowCalls, 1);

    // Periodic updateSession while open does not double-call showPopover() or throw
    c1.updateSession({
      main: {
        turns: 2,
        steps: 3,
        inputTokens: 2000,
        outputTokens: 300,
        cacheReadTokens: 0,
        totalTokens: 2300,
        cacheHitRate: 0,
        avgTtftMs: 500,
        outputSpeedTps: 80,
        modelTimeMs: 3000,
        waterline: { usedTokens: 12000, contextLimit: 1000000, ratio: 0.012, percent: 1, level: 'green' },
        primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
        cost: { priced: true, costUsd: 0.02 }
      },
      totalTokens: 2300,
      totalCost: { priced: true, costUsd: 0.02, hasUnpriced: false },
      subagentSummary: { runningCount: 0, totalCount: 1, hasRunning: false, badgeText: '0/1', items: [] }
    });
    assert.equal(c1Pop.popoverShowCalls, 1);
    assert.equal(c1Pop._popoverOpen, true);

    // 1b. Left pane Subagents trigger near right side [523, 566] would cross 700 -> clamps to 700 - 340 - 8 = 352px
    c1SubBtn._rect = { left: 523, top: 720, right: 566, bottom: 744, width: 43, height: 24 };
    c1.reposition();
    assert.equal(c1Pop.style.left, '352px');

    // 1c. Right pane trigger [740, 780] pure left-aligns at 740px; near right edge [1223, 1266] clamps to 1400 - 340 - 8 = 1052px
    const c2SubBtn = c2.shadow.querySelector('[data-trigger="subagents"]');
    c2SubBtn._rect = { left: 740, top: 720, right: 780, bottom: 744, width: 40, height: 24 };
    c2SubBtn.dispatchEvent({ type: 'click' });
    assert.equal(c1.getOpenCard(), null);
    assert.equal(c1Pop._popoverOpen, false);
    assert.equal(c1Pop.popoverHideCalls, 1);
    assert.equal(c2.getOpenCard(), 'subagents');
    assert.equal(c2Pop.style.left, '740px');
    assert.equal(c2Pop._popoverOpen, true);

    c2SubBtn._rect = { left: 1223, top: 720, right: 1266, bottom: 744, width: 43, height: 24 };
    c2.reposition();
    assert.equal(c2Pop.style.left, '1052px');

    // 2. Ultra-narrow pane (<220px): centers over pane and clamps within viewport while staying in Top Layer
    pane1.outer._rect = { left: 0, top: 40, right: 200, bottom: 800, width: 200, height: 760 };
    pane1.inner._rect = pane1.outer._rect;
    pane1.footer._rect = { left: 10, top: 720, right: 190, bottom: 750, width: 180, height: 30 };
    pane1.inputBox._rect = { left: 10, top: 650, right: 190, bottom: 760, width: 180, height: 110 };
    c1SubBtn._rect = { left: 140, top: 720, right: 180, bottom: 744, width: 40, height: 24 };
    c1SubBtn.dispatchEvent({ type: 'click' });
    assert.equal(c1Pop.style.left, '8px');
    assert.equal(c1Pop._popoverOpen, true);

    // Re-parenting into <220px fallback row while open re-promotes popover to Top Layer
    const showCallsBeforeReparent = c1Pop.popoverShowCalls;
    ctrl.refreshNow();
    assert.equal(c1.host.parentElement, pane1.inputBox.parentElement);
    assert.equal(c1Pop._popoverOpen, true);
    assert.equal(c1Pop.popoverShowCalls, showCallsBeforeReparent + 1);

    // Ultra-narrow pane in middle/right [700, 960] centers at (700+960-340)/2 = 660px
    pane2.outer._rect = { left: 700, top: 40, right: 960, bottom: 800, width: 260, height: 760 };
    pane2.inner._rect = pane2.outer._rect;
    pane2.footer._rect = { left: 710, top: 720, right: 950, bottom: 750, width: 240, height: 30 };
    pane2.inputBox._rect = { left: 710, top: 650, right: 950, bottom: 760, width: 240, height: 110 };
    c2SubBtn._rect = { left: 880, top: 720, right: 920, bottom: 744, width: 40, height: 24 };
    c2SubBtn.dispatchEvent({ type: 'click' });
    assert.equal(c2Pop.style.left, '660px');
    assert.equal(c2Pop._popoverOpen, true);

    // 3. Topbar popover uses Top Layer lifecycle and closes on hide
    const quotaBtn = ctrl.topbar.shadow.querySelector('[data-trigger="telemetry"]');
    quotaBtn._rect = { left: 960, top: 8, right: 1080, bottom: 34, width: 120, height: 26 };
    quotaBtn.dispatchEvent({ type: 'click' });
    assert.equal(ctrl.topbar.getOpenPanel(), 'quota');
    assert.equal(c2.getOpenCard(), null);
    assert.equal(c2Pop._popoverOpen, false);
    assert.equal(topPop._popoverOpen, true);
    assert.equal(topPop.popoverShowCalls, 1);

    // 4. Focusin on regular chat input does NOT close open popover; focusin inside [role="dialog"] closes it
    const regularInput = doc.createElement('textarea');
    pane1.inputBox.appendChild(regularInput);
    doc.dispatchEvent({ type: 'focusin', target: regularInput });
    assert.equal(ctrl.topbar.getOpenPanel(), 'quota');
    assert.equal(topPop._popoverOpen, true);

    const modalDialog = doc.createElement('div');
    modalDialog.setAttribute('role', 'dialog');
    const modalInput = doc.createElement('input');
    modalDialog.appendChild(modalInput);
    doc.body.appendChild(modalDialog);
    doc.dispatchEvent({ type: 'focusin', target: modalInput });
    assert.equal(ctrl.topbar.getOpenPanel(), null);
    assert.equal(topPop._popoverOpen, false);
    assert.equal(topPop.popoverHideCalls, 1);
  } finally {
    ctrl.dispose();
  }

  // Standalone disconnected createComposerBar opens without throwing InvalidStateError
  const { win: w2, doc: d2 } = createFakeDom();
  const standalone = composerBar.createComposerBar({ doc: d2, win: w2 });
  try {
    standalone.openCard('subagents');
    assert.equal(standalone.getOpenCard(), 'subagents');
    assert.equal(standalone.shadow.querySelector('.agt-popover')._popoverOpen, false);
  } finally {
    standalone.dispose();
  }
});


test('mount: coalesces resize via requestAnimationFrame, cancels on dispose, and deduplicates nav microtasks', async () => {
  const { win, doc } = createFakeDom('https://127.0.0.1:43000/');
  const winListeners = new Map();
  const navListeners = new Map();
  const rafQueue = new Map();
  let rafSeq = 1;
  let cancelledIds = [];

  win.addEventListener = (t, fn) => {
    const arr = winListeners.get(t) || [];
    arr.push(fn);
    winListeners.set(t, arr);
  };
  win.removeEventListener = (t, fn) => {
    winListeners.set(t, (winListeners.get(t) || []).filter((f) => f !== fn));
  };
  win.requestAnimationFrame = (fn) => {
    const id = rafSeq++;
    rafQueue.set(id, fn);
    return id;
  };
  win.cancelAnimationFrame = (id) => {
    cancelledIds.push(id);
    rafQueue.delete(id);
  };
  win.navigation = {
    addEventListener(t, fn) {
      const arr = navListeners.get(t) || [];
      arr.push(fn);
      navListeners.set(t, arr);
    },
    removeEventListener(t, fn) {
      navListeners.set(t, (navListeners.get(t) || []).filter((f) => f !== fn));
    }
  };

  let queryAllCalls = 0;
  const origQueryAll = doc.querySelectorAll.bind(doc);
  doc.querySelectorAll = (sel) => {
    queryAllCalls++;
    return origQueryAll(sel);
  };

  const ctrl = mount.start({
    win,
    doc,
    api: {
      getQuota: async () => ({ ok: false }),
      getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
      getSession: async () => ({ ok: false })
    }
  });

  try {
    // 1. Multiple resize events in one frame coalesce into a single syncAll
    queryAllCalls = 0;
    for (let i = 0; i < 10; i++) {
      for (const fn of winListeners.get('resize') || []) fn();
    }
    assert.equal(queryAllCalls, 0);
    assert.equal(rafQueue.size, 1);
    const [pendingId, pendingFn] = rafQueue.entries().next().value;
    rafQueue.delete(pendingId);
    pendingFn(16);
    assert.equal(queryAllCalls, 1);

    // 2. Navigation currententrychange runs only 1 syncAll in microtask (not 2)
    queryAllCalls = 0;
    win.location.href = 'https://127.0.0.1:43000/c/55555555-5555-5555-5555-555555555555';
    for (const fn of navListeners.get('currententrychange') || []) fn();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(queryAllCalls, 1);

    // 3. Pending rAF resize callback is cancelled on dispose()
    for (const fn of winListeners.get('resize') || []) fn();
    assert.equal(rafQueue.size, 1);
    const queuedId = rafQueue.keys().next().value;
    ctrl.dispose();
    assert.ok(cancelledIds.includes(queuedId));
    assert.equal(rafQueue.size, 0);
  } finally {
    ctrl.dispose();
  }
});

test('enhancements: host CSS variable theme palette, pending ≈ context, orchestrator Plan/Exec, clickable subagent card, IME guard, and step quota cooldown', async () => {
  const convId = '77777777-7777-7777-7777-777777777777';
  const convId2 = '88888888-8888-8888-8888-888888888888';
  const subId = '99999999-9999-9999-9999-999999999999';
  const { win, doc, composerFooter } = createFakeDom(`https://127.0.0.1:43000/c/${convId}`);

  // Host CSS theme vars using nested var() and hsl()
  const cssVars = {
    '--background': 'hsl(220, 20%, 12%)',
    '--primary': 'var(--seed-accent, #34d399)',
    '--seed-accent': '#34d399',
    '--success': '#22c55e',
    '--warning': '#f59e0b',
    '--error': '#ef4444'
  };
  doc.documentElement = doc.createElement('html');
  win.getComputedStyle = () => ({
    colorScheme: 'dark',
    getPropertyValue: (name) => cssVars[name] || ''
  });

  // Subagent node target in DOM + second subagent composer card without model-selector-trigger
  let subagentNodeClicked = false;
  const subNode = doc.createElement('div');
  subNode.setAttribute('data-testid', 'subagent-node');
  subNode.setAttribute('data-cascade-id', subId);
  subNode.click = () => {
    subagentNodeClicked = true;
  };
  doc.body.appendChild(subNode);

  const subCard = doc.createElement('div');
  subCard.className = 'surface-composer-card';
  subCard.setAttribute('data-cascade-id', subId);
  const subFooter = doc.createElement('div');
  subFooter.className = 'agy-composer-footer';
  const subSend = doc.createElement('button');
  subFooter.appendChild(subSend);
  subCard.appendChild(subFooter);
  doc.body.appendChild(subCard);

  let stepsCount = 2;
  let quotaForceCalls = 0;
  const fakeApi = {
    getQuota: async ({ force }) => {
      if (force) quotaForceCalls++;
      return {
        ok: true,
        data: {
          summaryRings: {
            window5h: { percent: 80, remainingFraction: 0.8 },
            window7d: { percent: 90, remainingFraction: 0.9 }
          },
          pools: [],
          profile: {}
        }
      };
    },
    getToday: async () => ({ ok: true, data: { totalTokens: 12000 } }),
    getSession: async ({ conversationId }) => ({
      ok: true,
      data: {
        totalTokens: conversationId === subId ? 5000 : 120000,
        totalCost: { costUsd: 0.25, priced: true, hasUnpriced: false },
        main: {
          turns: 2,
          steps: stepsCount,
          inputTokens: 20000,
          outputTokens: 3000,
          cacheReadTokens: 97000,
          cacheHitRate: 97000 / 117000,
          avgTtftMs: 1200,
          outputSpeedTps: 64,
          modelTimeMs: 4200,
          currentContextTokens: 24000,
          waterline: { usedTokens: 24000, contextLimit: 1000000, ratio: 0.024, percent: 2.4, level: 'green', isEstimated: true },
          compaction: { compacted: true, count: 1, lastBeforeTokens: 500000, lastAfterTokens: 24000, pending: true },
          modelContexts:
            conversationId === convId
              ? [
                  {
                    role: 'planner',
                    label: 'Plan',
                    model: { displayName: 'Gemini 4 Neon' },
                    usedTokens: 50000,
                    waterline: { usedTokens: 50000, contextLimit: 1000000, ratio: 0.05, percent: 5, level: 'green' }
                  },
                  {
                    role: 'execution',
                    label: 'Exec',
                    model: { displayName: 'Gemini 4 Carbon' },
                    usedTokens: 20000,
                    waterline: { usedTokens: 20000, contextLimit: 512000, ratio: 0.039, percent: 4, level: 'green' }
                  }
                ]
              : [],
          primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
          cost: { costUsd: 0.25, priced: true }
        },
        subagentSummary: {
          totalCount: 1,
          runningCount: 1,
          hasRunning: true,
          badgeText: '1/1',
          items: [
            {
              conversationId: subId,
              title: 'Theme Worker',
              status: 'Running',
              modelDisplayName: 'Gemini 4 Carbon',
              currentContextTokens: 5000,
              waterline: { percent: 1 }
            }
          ]
        }
      }
    }),
    getContext: async () => ({
      ok: true,
      data: {
        isEstimated: true,
        breakdownSource: 'host',
        breakdownAvailable: true,
        exactPromptTokens: 24000,
        waterline: { usedTokens: 24000, contextLimit: 1000000, ratio: 0.024, percent: 2.4, level: 'green', isEstimated: true },
        categories: [
          { key: 'system_prompt', label: 'System Prompt', tokens: 10000, percent: 41.7 },
          { key: 'skills_rules', label: 'Skills & Rules', tokens: 4000, percent: 16.7 },
          { key: 'mcp_tools', label: 'MCP Tools', tokens: 3000, percent: 12.5 },
          { key: 'builtin_tools', label: 'Built-in Tools', tokens: 3000, percent: 12.5 },
          { key: 'messages_outputs', label: 'Messages & Outputs', tokens: 4000, percent: 16.7 }
        ]
      }
    }),
    getUsage: async () => ({ ok: false })
  };

  const ctrl = mount.mountController({ win, doc, api: fakeApi });
  try {
    await new Promise((r) => setTimeout(r, 25));

    // Host CSS variable accent (#34d399) propagates to topbar rings & CSS var
    assert.equal(ctrl.getState().theme, 'dark');
    assert.ok(ctrl.topbar.shadow.querySelector('[data-slot="ring-5h"]').innerHTML.includes('#34d399'));
    assert.equal(ctrl.topbar.host.style._props.get('--agt-ice'), '#34d399');

    // Both primary composer and subagent .surface-composer-card are mounted, plus timeline subagent badge
    assert.equal(ctrl.composers.size, 2);
    assert.equal(subFooter.children[0].getAttribute('data-agy-pitot-composer'), 'true');
    const subComps = Array.from(ctrl.composers.values()).filter((c) => c !== ctrl.composer);
    assert.equal(subComps.length, 1);
    assert.equal(subComps[0].shadow.querySelector('[data-slot="subagent-model"]').hidden, false);
    assert.ok(subNode.querySelector('[data-agy-pitot-tl-badge="true"]'));

    // Pending post-compact shows Est. pill + ≈ prefix without redundant "(est.)" wrap or capitalized "Estimated"
    assert.ok(ctrl.composer.shadow.querySelector('[data-slot="ctx-pct"]').textContent.startsWith('≈'));
    ctrl.composer.openCard('context');
    await new Promise((r) => setTimeout(r, 20));
    const ctxHtml = ctrl.composer.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(ctxHtml.includes('agt-est-tag'));
    assert.ok(ctxHtml.includes('≈'));
    assert.equal(ctxHtml.includes('(est.)'), false);
    assert.equal(ctxHtml.includes('Estimated'), false);
    assert.ok(ctxHtml.includes('Plan') && ctxHtml.includes('Exec'));

    // Clicking subagent item expands details inline and reveals Open button only when timeline node exists
    ctrl.composer.openCard('subagents');
    const subBtn = ctrl.composer.shadow.querySelector(`[data-subagent-id="${subId}"]`);
    assert.ok(subBtn);
    subBtn.dispatchEvent({ type: 'click', target: subBtn });
    assert.equal(subagentNodeClicked, false);
    const openSubBtn = ctrl.composer.shadow.querySelector(`[data-open-subagent-id="${subId}"]`);
    assert.ok(openSubBtn);
    openSubBtn.dispatchEvent({ type: 'click', target: openSubBtn });
    assert.equal(subagentNodeClicked, true);

    // Step growth triggers silent quota refresh (force: true without error/spinner breakage)
    stepsCount = 3;
    ctrl.refreshNow();
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(quotaForceCalls >= 1);

    // Anti-flicker session cache populates immediately on switch back
    win.location.href = `https://127.0.0.1:43000/c/${convId2}`;
    ctrl.refreshNow();
    win.location.href = `https://127.0.0.1:43000/c/${convId}`;
    ctrl.refreshNow();
    assert.equal(ctrl.composer.shadow.querySelector('[data-slot="session-val"]').textContent, '64 t/s');
    const mainModelTrig = doc.querySelector('[data-testid="model-selector-trigger"]');
    assert.equal(mainModelTrig.nextSibling, ctrl.composer.host);

    // IME compositionstart blocks DOM insertBefore reparenting until compositionend (which flushes)
    doc.dispatchEvent({ type: 'compositionstart', target: doc.body });
    const compHost = ctrl.composer.host;
    compHost.parentElement.removeChild(compHost);
    ctrl.refreshNow();
    assert.equal(compHost.parentElement, null);
    doc.dispatchEvent({ type: 'compositionend', target: doc.body });
    await Promise.resolve();
    assert.equal(compHost.parentElement, mainModelTrig.parentElement);
  } finally {
    ctrl.dispose();
  }
});

test('composer-bar UI polish: unified Context bar, Remaining/PromptSplit, Session More stats disclosure, tooltips, and Subagent mini-bar', () => {
  const { win, doc } = createFakeDom();
  const bar = composerBar.createComposerBar({ doc, win });
  try {
    assert.equal(styles.formatRelativeAge(Date.now() - 125000), '2m ago');
    assert.equal(styles.formatRelativeAge(null), '—');

    bar.updateSession({
      main: {
        turns: 3,
        steps: 6,
        inputTokens: 10000,
        outputTokens: 2000,
        cacheReadTokens: 80000,
        totalTokens: 92000,
        cacheHitRate: 80000 / 90000,
        avgTtftMs: 900,
        outputSpeedTps: 60,
        latestSpeedTps: 42,
        peakSpeedTps: 120,
        thinkingOutputTokens: 800,
        lastCallTimestampMs: Date.now() - 180000,
        modelTimeMs: 4500,
        waterline: { usedTokens: 90000, contextLimit: 500000, ratio: 0.18, percent: 18, level: 'green' },
        primaryModel: { displayName: 'Gemini 4 Carbon', displayNameWithEffort: 'Gemini 4 Carbon (medium)' },
        cost: { priced: true, costUsd: 0.14 }
      },
      totalTokens: 112000,
      totalCost: { priced: true, costUsd: 0.19, hasUnpriced: false },
      subagentSummary: {
        runningCount: 1,
        totalCount: 1,
        hasRunning: true,
        badgeText: '1/1',
        subagentTokens: 20000,
        subagentCostUsd: 0.05,
        items: [
          {
            conversationId: 'sub-polish-1',
            title: 'Researcher',
            status: 'Running',
            modelDisplayName: 'Gemini 4 Carbon',
            totalTokens: 20000,
            currentContextTokens: 50000,
            cacheHitRate: 0.75,
            waterline: { usedTokens: 50000, contextLimit: 500000, ratio: 0.1, percent: 10, level: 'green' },
            cost: { priced: true, costUsd: 0.05 }
          }
        ]
      }
    });

    // Dynamic glanceable trigger tooltips (data-tip + aria-label, no native title)
    assert.ok(bar.shadow.querySelector('[data-trigger="session"]').getAttribute('data-tip').includes('112.0K tokens'));
    assert.ok(bar.shadow.querySelector('[data-trigger="context"]').getAttribute('data-tip').includes('90.0K / 500.0K'));
    assert.ok(bar.shadow.querySelector('[data-trigger="subagents"]').getAttribute('data-tip').includes('1 active / 1 total'));
    assert.equal(bar.shadow.querySelector('[data-trigger="session"]').getAttribute('title'), null);

    // High-cohesion 4-section Session card surfaces Last Call, closed-loop Main/Sub split, Think tokens, and Speed tooltip without More stats toggle
    bar.openCard('session');
    const pop = bar.shadow.querySelector('.agt-popover');
    assert.equal(pop.innerHTML.includes('More stats'), false);
    assert.equal(pop.querySelector('[data-action="toggle-more-stats"]'), null);
    assert.ok(pop.querySelector('[data-slot="last-call"]'));
    assert.ok(pop.innerHTML.includes('· 3m ago'));
    assert.ok(pop.innerHTML.includes('Main 92K · Sub 20K'));
    assert.ok(pop.innerHTML.includes('Thinking 800'));
    assert.equal(pop.innerHTML.includes('Think 800'), false);
    assert.ok(pop.innerHTML.includes('Latest: 42 t/s'));
    assert.ok(pop.innerHTML.includes('Peak: 120 t/s'));

    // Unified Context bar + Remaining row + Cached Prompt / New Input split
    bar.openCard('context');
    bar.updateContext({
      isEstimated: false,
      breakdownSource: 'host',
      breakdownAvailable: true,
      exactPromptTokens: 90000,
      remainingTokens: 410000,
      remainingPercent: 82.0,
      promptSplit: { cacheReadTokens: 80000, inputTokens: 10000, cacheHitRate: 80000 / 90000 },
      waterline: { usedTokens: 90000, contextLimit: 500000, ratio: 0.18, percent: 18, level: 'green' },
      categories: [
        { key: 'system_prompt', label: 'System Prompt', tokens: 10000, percent: 11.1, windowPercent: 2.0 },
        { key: 'messages_outputs', label: 'Messages & Outputs', tokens: 80000, percent: 88.9, windowPercent: 16.0 }
      ]
    });
    assert.ok(pop.innerHTML.includes('agt-ctx-bar'));
    assert.ok(pop.innerHTML.includes('agt-ctx-seg'));
    assert.ok(pop.innerHTML.includes('Remaining'));
    assert.ok(pop.innerHTML.includes('410.0K'));
    assert.ok(pop.innerHTML.includes('82.0%'));
    assert.ok(pop.innerHTML.includes('Cached Prompt'));
    assert.ok(pop.innerHTML.includes('New Input'));

    // Subagents card renders compact 3px waterline mini-bar and token/cost summary
    bar.openCard('subagents');
    assert.ok(pop.innerHTML.includes('agt-sub-bar-fill'));
    assert.ok(pop.innerHTML.includes('20K'));
    assert.ok(pop.innerHTML.includes('$0.05'));
  } finally {
    bar.dispose();
  }
});

test('composer-bar empty session: Session, Context, and Subagents popovers share unified hairline .agt-sec layout', () => {
  const { win, doc } = createFakeDom();
  const bar = composerBar.createComposerBar({ doc, win });
  try {
    bar.updateSession(null);
    const pop = bar.shadow.querySelector('.agt-popover');

    for (const [card, expectedText] of [
      ['session', 'No activity in this session yet'],
      ['context', 'No context data yet'],
      ['subagents', 'No subagents in this session']
    ]) {
      bar.openCard(card);
      assert.ok(pop.innerHTML.includes('agt-sec agt-muted'), `${card} empty state should use .agt-sec.agt-muted`);
      assert.equal(pop.innerHTML.includes('agt-block'), false, `${card} empty state should not use .agt-block`);
      assert.ok(pop.innerHTML.includes(expectedText), `${card} empty state should show "${expectedText}"`);
    }
  } finally {
    bar.dispose();
  }
});

test('composer-bar redesign: signature diffing, two-way hover highlight, trend sparkline, cache window, density tiers, and prefetch', async () => {
  const { win, doc } = createFakeDom();
  const bar = composerBar.createComposerBar({ doc, win });
  try {
    const sampleSession = {
      main: {
        turns: 3,
        steps: 6,
        inputTokens: 150000,
        outputTokens: 2000,
        cacheReadTokens: 80000,
        totalTokens: 232000,
        cacheHitRate: 80000 / 230000,
        lastTurnCacheHitRate: 0.65,
        avgTtftMs: 900,
        p50TtftMs: 750,
        outputSpeedTps: 72,
        e2eSpeedTps: 54,
        latestSpeedTps: 88,
        peakSpeedTps: 130,
        toolTimeMs: 3200,
        cacheMissSurges: 1,
        switchColdStarts: 1,
        lastCallTimestampMs: Date.now() - 45000,
        modelTimeMs: 4500,
        shortModel: 'Carbon',
        contextLimits: { effective: 256000, compactionLimit: 256000, modelMax: 1000000 },
        contextTrend: [
          { tokens: 40000, compacted: false },
          { tokens: 90000, compacted: false },
          { tokens: 24000, compacted: true, beforeTokens: 90000, afterTokens: 24000 }
        ],
        waterline: { usedTokens: 90000, contextLimit: 256000, ratio: 90000 / 256000, percent: 35, level: 'green' },
        primaryModel: { displayName: 'Gemini 4 Carbon', displayNameWithEffort: 'Gemini 4 Carbon (medium)' },
        cost: { priced: true, costUsd: 0.14 }
      },
      totalTokens: 232000,
      totalCost: { priced: true, costUsd: 0.14, hasUnpriced: false },
      subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
    };

    bar.updateSession(sampleSession);
    assert.equal(bar.shadow.querySelector('[data-slot="session-val"]').textContent, '88 t/s');
    assert.equal(bar.shadow.querySelector('[data-trigger="subagents"]').hidden, true);

    // Value-signature diffing skips identical updateSession SVG/innerHTML churn
    bar.openCard('session');
    const pop = bar.shadow.querySelector('.agt-popover');
    assert.ok(pop.innerHTML.includes('Tokens &amp; Cache'));
    const cacheWinSlot = pop.querySelector('[data-slot="cache-win"]');
    assert.ok(cacheWinSlot);
    assert.ok(pop.innerHTML.includes('Warm '));
    assert.ok(pop.innerHTML.includes('Last 65.0%'));
    assert.ok(pop.innerHTML.includes('1 surge'));
    assert.ok(pop.innerHTML.includes('Switch cold starts: 1'));
    assert.ok(pop.innerHTML.includes('Avg 72 t/s'));
    assert.ok(pop.innerHTML.includes('E2E: 54 t/s'));
    assert.ok(pop.innerHTML.includes('750ms'));
    assert.ok(pop.innerHTML.includes('Avg 900ms'));
    assert.ok(pop.innerHTML.includes('Tools 3.2s'));

    let innerSets = 0;
    const origDesc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(pop), 'innerHTML');
    Object.defineProperty(pop, 'innerHTML', {
      get: () => origDesc.get.call(pop),
      set: (v) => {
        innerSets++;
        origDesc.set.call(pop, v);
      },
      configurable: true
    });
    bar.updateSession(sampleSession);
    assert.equal(innerSets, 0);

    // Context popover: granular categories, swatch, two-way hover highlight, and Context Trend sparkline
    bar.openCard('context');
    bar.updateContext({
      isEstimated: false,
      breakdownSource: 'host',
      breakdownAvailable: true,
      exactPromptTokens: 90000,
      compactionLimit: 256000,
      modelMaxLimit: 1000000,
      remainingTokens: 166000,
      remainingPercent: 64.8,
      waterline: { usedTokens: 90000, contextLimit: 256000, ratio: 90000 / 256000, percent: 35, level: 'green' },
      categories: [
        { key: 'messages_outputs', label: 'Messages', tokens: 60000, percent: 66.7, windowPercent: 23.4 },
        { key: 'skills', label: 'Skills', tokens: 10000, percent: 11.1, windowPercent: 3.9 },
        { key: 'plugins', label: 'Plugins', tokens: 20000, percent: 22.2, windowPercent: 7.8 }
      ]
    });
    const ctxPopHtml = pop.innerHTML;
    assert.ok(ctxPopHtml.includes('Skills'));
    assert.ok(ctxPopHtml.includes('Plugins'));
    assert.ok(ctxPopHtml.includes('agt-swatch'));
    assert.ok(ctxPopHtml.includes('agt-swatch-hollow'));
    assert.ok(ctxPopHtml.includes('agt-trend-svg'));
    assert.ok(ctxPopHtml.includes('Context Trend'));

    const skillsRow = pop.querySelector('.agt-ctx-row[data-cat="skills"]');
    const skillsSeg = pop.querySelector('.agt-ctx-seg[data-cat="skills"]');
    assert.ok(skillsRow && skillsSeg);
    bar.shadow.dispatchEvent({ type: 'pointerover', target: skillsRow });
    assert.equal(pop.querySelector('.agt-ctx-list').getAttribute('data-has-hover'), 'true');
    assert.equal(skillsSeg.getAttribute('data-cat-active'), 'true');
    bar.shadow.dispatchEvent({ type: 'pointerout', target: skillsRow, relatedTarget: bar.host });
    assert.equal(pop.querySelector('.agt-ctx-list').getAttribute('data-has-hover'), null);

    // Progressive density tiers
    bar.setDensity('tight');
    assert.equal(bar.shadow.querySelector('.agt-comp-row').getAttribute('data-density'), 'tight');
    bar.setDensity('icons');
    assert.equal(bar.shadow.querySelector('.agt-comp-row').getAttribute('data-density'), 'icons');
  } finally {
    bar.dispose();
  }

  // Sidebar pointerdown prefetches target session into cache
  const convA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const convB = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  const { win: pWin, doc: pDoc } = createFakeDom(`https://127.0.0.1:43000/c/${convA}`);
  const sidebarLink = pDoc.createElement('a');
  sidebarLink.setAttribute('href', `/c/${convB}`);
  sidebarLink.setAttribute('data-sidebar-row-id', convB);
  pDoc.body.appendChild(sidebarLink);

  const fetchedIds = [];
  const pCtrl = mount.mountController({
    win: pWin,
    doc: pDoc,
    api: {
      getQuota: async () => ({ ok: false }),
      getToday: async () => ({ ok: false }),
      getSession: async ({ conversationId }) => {
        fetchedIds.push(conversationId);
        return {
          ok: true,
          data: {
            totalTokens: 1000,
            totalCost: { priced: false, costUsd: null },
            main: {
              turns: 1,
              steps: 1,
              inputTokens: 800,
              outputTokens: 200,
              cacheReadTokens: 0,
              outputSpeedTps: 45,
              waterline: { usedTokens: 800, contextLimit: 100000, ratio: 0.008, percent: 1, level: 'green' },
              primaryModel: { displayName: 'Gemini 4 Carbon' },
              cost: { priced: false, costUsd: null }
            },
            subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
          }
        };
      }
    }
  });
  try {
    await new Promise((r) => setTimeout(r, 15));
    assert.deepEqual(fetchedIds, [convA]);
    pDoc.dispatchEvent({ type: 'pointerdown', target: sidebarLink });
    await new Promise((r) => setTimeout(r, 15));
    assert.deepEqual(fetchedIds, [convA, convB]);
  } finally {
    pCtrl.dispose();
  }
});

test('narrow & tight composer layout: real inner-width budgeting, hysteresis, fallback slim row, minimal ring, and ResizeObserver', async () => {
  // 1. Pure computeComposerLayout tiers with realistic long model name (left=260, right=140, reserve=16 -> room = footer - 416)
  const common = { nativeLeftWidth: 260, nativeRightWidth: 140, hasSubagents: true, hasModelPill: false, canFallbackRow: true };
  assert.deepEqual(mount.computeComposerLayout({ ...common, footerWidth: 640 }), { useFallback: false, density: 'full' });     // room=224 >= 194
  assert.deepEqual(mount.computeComposerLayout({ ...common, footerWidth: 590 }), { useFallback: false, density: 'compact' });  // room=174 >= 166
  assert.deepEqual(mount.computeComposerLayout({ ...common, footerWidth: 550 }), { useFallback: false, density: 'tight' });    // room=134 >= 128
  assert.deepEqual(mount.computeComposerLayout({ ...common, footerWidth: 505 }), { useFallback: false, density: 'icons' });    // room=89 >= 84
  assert.deepEqual(mount.computeComposerLayout({ ...common, footerWidth: 480 }), { useFallback: true, density: 'full' });      // room=64 < 84 -> slim fallback row below!

  // 2. Hysteresis (+16px) prevents jitter on tiny 2px boundary wiggle
  const stayedIcons = mount.computeComposerLayout({
    ...common,
    footerWidth: 552, // room=136 (128 <= 136 < 128+16=144) -> stays in icons
    prevLayout: { useFallback: false, density: 'icons' }
  });
  assert.deepEqual(stayedIcons, { useFallback: false, density: 'icons' });

  // 3. Standalone card with canFallbackRow=false drops to minimal single Context ring icon
  assert.deepEqual(
    mount.computeComposerLayout({ ...common, footerWidth: 450, canFallbackRow: false }),
    { useFallback: false, density: 'minimal' }
  );

  // 4. Real DOM child rects + model truncation + ResizeObserver coalesced via rAF & cleaned up on dispose
  const { win, doc, inputBox, composerFooter, leftCluster, rightCluster, modelTrigger } = createFakeDom();
  let roObserved = [];
  let roDisconnected = false;
  let roCallback = null;
  win.ResizeObserver = class FakeResizeObserver {
    constructor(cb) {
      roCallback = cb;
    }
    observe(el) {
      roObserved.push(el);
    }
    unobserve(el) {
      roObserved = roObserved.filter((x) => x !== el);
    }
    disconnect() {
      roDisconnected = true;
      roObserved = [];
    }
  };

  composerFooter._rect = { left: 20, top: 660, right: 500, bottom: 690, width: 480, height: 30 };
  inputBox._rect = { left: 20, top: 600, right: 500, bottom: 700, width: 480, height: 100 };
  leftCluster._rect = { left: 24, top: 662, right: 294, bottom: 688, width: 270, height: 26 };
  modelTrigger._rect = { left: 24, top: 662, right: 284, bottom: 688, width: 260, height: 26 };
  modelTrigger.clientWidth = 260;
  modelTrigger.scrollWidth = 310; // native model selector already clipped!
  rightCluster._rect = { left: 340, top: 662, right: 496, bottom: 688, width: 156, height: 26 };

  const ctrl = mount.mountController({
    win,
    doc,
    api: {
      getQuota: async () => ({ ok: false }),
      getToday: async () => ({ ok: false }),
      getSession: async () => ({ ok: false })
    }
  });
  try {
    assert.ok(roObserved.includes(composerFooter));
    // Insufficient room + truncated model selector -> fallback full-width row below inputBox!
    assert.equal(ctrl.composer.shadow.querySelector('.agt-comp-row').getAttribute('data-fallback'), 'true');
    assert.equal(ctrl.composer.host.parentElement, inputBox.parentElement);
    assert.equal(inputBox.nextSibling, ctrl.composer.host);
    assert.equal(ctrl.composer.host.style.width, '100%');

    // Expand footer cleanly via ResizeObserver -> moves back inline right after modelTrigger
    composerFooter._rect = { left: 20, top: 660, right: 780, bottom: 690, width: 760, height: 30 };
    modelTrigger.clientWidth = 260;
    modelTrigger.scrollWidth = 260;
    rightCluster._rect = { left: 620, top: 662, right: 776, bottom: 688, width: 156, height: 26 };
    roCallback();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(ctrl.composer.shadow.querySelector('.agt-comp-row').getAttribute('data-fallback'), 'false');
    assert.equal(ctrl.composer.shadow.querySelector('.agt-comp-row').getAttribute('data-density'), 'full');
    assert.equal(ctrl.composer.host.parentElement, leftCluster);
    assert.equal(modelTrigger.nextSibling, ctrl.composer.host);
  } finally {
    ctrl.dispose();
  }
  assert.equal(roDisconnected, true);
});

test('mount anchor regression: wrapped model selector stays inline and topbar mounts left of right actions', async () => {
  const { win, doc, titlebar, tbTitle, tbRight, leftCluster, modelTrigger } = createFakeDom();

  // 1. Wrap modelTrigger inside a flex-col wrapper inside leftCluster (mirrors Electron DOM)
  leftCluster.removeChild(modelTrigger);
  const plusBtn = doc.createElement('button');
  const modelWrapper = doc.createElement('div');
  modelWrapper.className = 'flex flex-col';
  modelWrapper.appendChild(modelTrigger);
  leftCluster.appendChild(plusBtn);
  leftCluster.appendChild(modelWrapper);

  // 2. Give titlebar [data-testid="pane-titlebar-toolbar"] ancestor AND right-side action buttons
  titlebar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  const moreBtn = doc.createElement('button');
  moreBtn.setAttribute('data-testid', 'titlebar-more-actions');
  const auxBtn = doc.createElement('button');
  auxBtn.setAttribute('data-testid', 'toggle-aux-sidebar');
  const openIdeBtn = tbRight.firstElementChild;
  tbRight.removeChild(openIdeBtn);
  tbRight.appendChild(moreBtn);
  tbRight.appendChild(openIdeBtn);
  tbRight.appendChild(auxBtn);

  const anchors = mount.findComposerAnchors(doc, win);
  assert.equal(anchors[0].modelAnchor, modelWrapper);

  const ctrl = mount.mountController({
    win,
    doc,
    api: {
      getQuota: async () => ({ ok: false }),
      getToday: async () => ({ ok: false }),
      getSession: async () => ({ ok: false })
    }
  });
  try {
    // Composer HUD mounts in leftCluster after modelWrapper, NOT inside modelWrapper
    assert.equal(ctrl.composer.host.parentElement, leftCluster);
    assert.equal(modelWrapper.nextSibling, ctrl.composer.host);

    // Topbar HUD mounts inside tbRight immediately before titlebar-more-actions, NOT before tbTitle
    assert.equal(ctrl.topbar.host.parentElement, tbRight);
    assert.equal(ctrl.topbar.host.nextSibling, moreBtn);
    assert.notEqual(titlebar.firstElementChild, ctrl.topbar.host);
    assert.equal(titlebar.firstElementChild, tbTitle);

    // Also test flat pane-titlebar-toolbar where title and right icons are direct siblings
    const flatDoc = createFakeDom().doc;
    const flatToolbar = flatDoc.createElement('div');
    flatToolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
    flatToolbar.className = 'flex items-center';
    const flatTitle = flatDoc.createElement('div');
    const flatMore = flatDoc.createElement('button');
    flatMore.setAttribute('data-testid', 'titlebar-more-actions');
    const flatAux = flatDoc.createElement('button');
    flatAux.setAttribute('data-testid', 'toggle-aux-sidebar');
    flatToolbar.appendChild(flatTitle);
    flatToolbar.appendChild(flatMore);
    flatToolbar.appendChild(flatAux);
    flatDoc.body.appendChild(flatToolbar);

    const flatAnchor = mount.findTopbarAnchor(flatDoc, win);
    assert.equal(flatAnchor.container, flatToolbar);
    assert.equal(flatAnchor.beforeNode, flatMore);
  } finally {
    ctrl.dispose();
  }
});

test('composer-bar subagents popover: dedicated model+effort line, non-wrapping stats, compaction badge, and unpriced honesty', () => {
  const { win, doc } = createFakeDom();
  const bar = composerBar.createComposerBar({ doc, win });
  try {
    bar.updateSession({
      main: {
        turns: 2,
        steps: 8,
        inputTokens: 10000,
        outputTokens: 2000,
        cacheReadTokens: 80000,
        totalTokens: 92000,
        cacheHitRate: 0.89,
        outputSpeedTps: 140,
        waterline: { usedTokens: 90000, contextLimit: 1000000, ratio: 0.09, percent: 9, level: 'green' },
        primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
        cost: { priced: true, costUsd: 0.25 }
      },
      totalTokens: 3692000,
      totalCost: { priced: true, costUsd: 2.33, hasUnpriced: true },
      subagentSummary: {
        runningCount: 1,
        totalCount: 2,
        hasRunning: true,
        badgeText: '1/2',
        subagentTokens: 3600000,
        subagentCostUsd: 2.08,
        subagentHasUnpriced: true,
        items: [
          {
            conversationId: 'sub-long',
            title: 'agy-context-dashboard Analyzer with a deliberately very long subagent title',
            kind: 'subagent',
            status: 'Done',
            modelDisplayName: 'Gemini 4 Neon',
            modelDisplayNameWithEffort: 'Gemini 4 Neon (High)',
            shortModel: 'Neon',
            swarmRole: 'reviewer',
            turns: 2,
            steps: 14,
            inputTokens: 400000,
            outputTokens: 100000,
            cacheReadTokens: 3000000,
            totalTokens: 3500000,
            currentContextTokens: 392000,
            cacheHitRate: 0.89,
            outputSpeedTps: 108,
            avgTtftMs: 420,
            modelTimeMs: 12000,
            toolTimeMs: 6200,
            compaction: { count: 1, lastBeforeTokens: 450000, lastAfterTokens: 210000, lastSavedTokens: 240000 },
            waterline: { usedTokens: 392000, contextLimit: 1000000, ratio: 0.392, percent: 39, level: 'green' },
            cost: { priced: true, costUsd: 2.08 }
          },
          {
            conversationId: 'sub-unpriced',
            title: 'Custom Research Worker',
            kind: 'subagent',
            status: 'Running',
            modelDisplayName: 'Custom Model',
            modelDisplayNameWithEffort: 'Custom Model',
            shortModel: 'Custom',
            swarmRole: '',
            turns: 1,
            steps: 3,
            totalTokens: 100000,
            currentContextTokens: 45000,
            cacheHitRate: 0.5,
            outputSpeedTps: 65,
            avgTtftMs: 900,
            modelTimeMs: 2500,
            toolTimeMs: 0,
            compaction: { count: 0 },
            waterline: { usedTokens: 45000, contextLimit: 200000, ratio: 0.225, percent: 23, level: 'green' },
            cost: { priced: false, costUsd: null }
          }
        ]
      }
    });

    bar.openCard('subagents');
    const pop = bar.shadow.querySelector('.agt-popover');
    assert.ok(pop.innerHTML.includes('agt-card-sub'));
    assert.equal(pop.innerHTML.includes('Subagents total'), false);
    assert.ok(pop.innerHTML.includes('agt-sub-count'));
    assert.ok(pop.innerHTML.includes('1/2'));
    assert.ok(pop.innerHTML.includes('3.6M tokens'));
    assert.ok(pop.innerHTML.includes('agt-sub-model'));
    assert.ok(pop.innerHTML.includes('Gemini 4 Neon (High)'));
    assert.ok(pop.innerHTML.includes('[reviewer]'));
    assert.ok(pop.innerHTML.includes('1×'));
    assert.ok(pop.innerHTML.includes('2t · 14 steps · 18.2s'));
    assert.ok(pop.innerHTML.includes('Context 392K / 1M · 39%'));
    assert.ok(pop.innerHTML.includes('<span class="agt-sub-tok">3.5M</span>'));
    assert.ok(pop.innerHTML.includes('$2.08'));
    assert.ok(pop.innerHTML.includes('Unpriced'));
  } finally {
    bar.dispose();
  }
});

test('topbar: pinned account header stays fixed above Quota and Usage tabs without duplicate plan badge', () => {
  const { win, doc } = createFakeDom();
  const bar = topbarBar.createTopbarBar({ doc, win });
  try {
    const nowMs = Date.UTC(2026, 10, 26, 2, 9);
    bar.updateQuota({
      profile: {
        name: 'Naerelyth Zhou',
        email: 'ztyx0911@gmail.com',
        initials: 'NZ',
        planBadge: 'Ultra',
        planFullName: 'Google AI Ultra (20x)'
      },
      updatedAtMs: nowMs,
      summaryRings: {
        window5h: { remainingFraction: 0.97, percent: 97 },
        window7d: { remainingFraction: 0.80, percent: 80 }
      },
      pools: [
        {
          poolKey: 'gemini_main',
          title: 'Gemini Models',
          bucket5h: { label: '5h limit', percent: 97, countdown: '4h 26m' },
          bucket7d: { label: 'Weekly limit', percent: 80, countdown: '5d 7h' },
          buckets: []
        }
      ]
    });

    // Open Quota tab before Usage is loaded: account header populates from quota.profile
    bar.openPanel('quota');
    const pop = bar.shadow.querySelector('.agt-popover');
    const quotaHtml = pop.innerHTML;
    assert.ok(quotaHtml.indexOf('agt-account-head') !== -1);
    assert.ok(quotaHtml.indexOf('agt-panel-head') !== -1);
    assert.ok(quotaHtml.indexOf('agt-panel-body') !== -1);
    assert.ok(quotaHtml.indexOf('agt-account-head') < quotaHtml.indexOf('agt-panel-head'));
    assert.ok(quotaHtml.indexOf('agt-panel-head') < quotaHtml.indexOf('agt-panel-body'));
    assert.ok(quotaHtml.includes('Naerelyth Zhou'));
    assert.ok(quotaHtml.includes('ztyx0911@gmail.com'));
    assert.ok(quotaHtml.includes('Updated '));
    // Plan badge appears only once (in .agt-account-head) with separate 20x multiplier pill, no hover title on plan or profile
    assert.equal(quotaHtml.split('agt-plan-badge').length - 1, 1);
    assert.ok(quotaHtml.includes('data-plan="ultra20"'));
    assert.ok(quotaHtml.includes('agt-plan-symbol'));
    assert.ok(quotaHtml.includes('>Google AI Ultra<'));
    assert.ok(quotaHtml.includes('<span class="agt-plan-mult agt-num">20x</span>'));
    assert.equal(quotaHtml.includes('title="Google AI Ultra (20x)"'), false);
    assert.equal(quotaHtml.includes('title="Naerelyth Zhou"'), false);
    assert.ok(quotaHtml.indexOf('agt-plan-badge') < quotaHtml.indexOf('agt-panel-head'));

    // Switch to Usage tab: pinned account header remains at top and is not duplicated inside .agt-panel-body
    bar.updateUsage({
      today: { totalTokens: 14500000 },
      summary: { tokens: 1700000000, estUsd: 752.68, dailyAvgTokens: 50500000, avgPerChatTokens: 35000000, activeDailyTimeMs: 5940000 },
      heatmap: [],
      byModel: [],
      topSessions: []
    });
    const usageTabBtn = pop.querySelector('[data-tab="usage"]');
    usageTabBtn.dispatchEvent({ type: 'click', target: usageTabBtn });
    const usageHtml = pop.innerHTML;
    assert.ok(usageHtml.indexOf('agt-account-head') < usageHtml.indexOf('agt-panel-head'));
    assert.ok(usageHtml.includes('Naerelyth Zhou'));
    assert.equal(usageHtml.split('Naerelyth Zhou').length - 1, 1); // text inside single .agt-account-head, no title attr
    assert.equal(usageHtml.split('agt-plan-badge').length - 1, 1);
    assert.ok(usageHtml.includes('<span class="agt-plan-mult agt-num">20x</span>'));

    // Pro / Plus / Team / Free tiers map cleanly to crisp solid icons and balanced optical padding attributes
    bar.updateUsage(null, { profile: { name: 'Studio Dev', email: 'dev@studio.example', planBadge: 'Pro', planFullName: 'Google AI Pro', initials: 'SD' } });
    assert.ok(pop.innerHTML.includes('data-plan="pro"'));
    assert.ok(pop.innerHTML.includes('data-has-icon="true"'));
    assert.equal(pop.innerHTML.includes('data-has-mult="true"'), false);
    assert.equal(pop.innerHTML.includes('stroke-width="2.1"'), false);
    assert.ok(pop.innerHTML.includes('>Google AI Pro<'));
    assert.equal(pop.innerHTML.includes('agt-plan-mult'), false);

    bar.updateUsage(null, { profile: { name: 'Plus Dev', email: 'plus@example.com', planBadge: 'Plus', planFullName: 'Google AI Plus', initials: 'PD' } });
    assert.ok(pop.innerHTML.includes('data-plan="plus"'));
    assert.ok(pop.innerHTML.includes('data-has-icon="true"'));
    assert.ok(pop.innerHTML.includes('agt-plan-symbol'));

    bar.updateUsage(null, { profile: { name: 'Team Dev', email: 'team@example.com', planBadge: 'Team', planFullName: 'Workspace Team', initials: 'TD' } });
    assert.ok(pop.innerHTML.includes('data-plan="team"'));
    assert.ok(pop.innerHTML.includes('fill-rule="evenodd"'));

    bar.updateUsage(null, { profile: { name: 'Free User', email: 'free@example.com', planBadge: 'Free', planFullName: 'Free', initials: 'FU' } });
    assert.ok(pop.innerHTML.includes('data-plan="free"'));
    assert.equal(pop.innerHTML.includes('data-has-icon="true"'), false);
    assert.equal(pop.innerHTML.includes('data-has-mult="true"'), false);
    assert.equal(pop.innerHTML.includes('agt-plan-symbol'), false);

    // Plan badge CSS follows host theme tokens with zero hardcoded per-plan colors, gradients, or shadows
    assert.equal(/\.agt-plan-badge\[data-plan/.test(styles.TOPBAR_CSS), false);
    assert.match(
      styles.TOPBAR_CSS,
      /\.agt-plan-badge\{[^}]*border:1px solid var\(--agt-seg-border\);background:var\(--agt-seg-bg\);color:var\(--agt-text-val\);\}/
    );
    assert.match(styles.TOPBAR_CSS, /\.agt-plan-badge\[data-has-icon="true"\]\{padding-left:8px;\}/);
    assert.match(styles.TOPBAR_CSS, /\.agt-plan-badge\[data-has-mult="true"\]\{padding-right:4px;\}/);
    assert.match(styles.TOPBAR_CSS, /\.agt-plan-symbol\{[^}]*color:var\(--agt-ice\);\}/);
    assert.match(
      styles.TOPBAR_CSS,
      /\.agt-plan-mult\{[^}]*background:var\(--agt-ice-soft\);border:1px solid var\(--agt-ice-border\);color:var\(--agt-ice\);\}/
    );
  } finally {
    bar.dispose();
  }
});

test('popup polish: trigger tooltips stay hidden while popups open, subagents expand inline honestly, bottom padding unified, ChatGPT dual-arc topbar hover', async () => {
  const { win, doc } = createFakeDom();
  let externalPopupOpen = false;
  const bar = composerBar.createComposerBar({
    doc,
    win,
    canOpenSubagent: () => false,
    isAnyPopoverOpen: () => externalPopupOpen
  });
  const top = topbarBar.createTopbarBar({
    doc,
    win,
    isAnyPopoverOpen: () => Boolean(bar.getOpenCard())
  });

  try {
    // 1. Unified bottom spacing CSS rules across all popovers
    assert.match(styles.SHARED_CSS, /\.agt-card > \.agt-sec:last-child,[\s\S]*\.agt-panel-body > \.agt-sec:last-child[\s\S]*padding-bottom:\s*0;/);
    assert.match(styles.COMPOSER_CSS, /\.agt-card\s*\{[^}]*padding:\s*10px 13px;/s);
    assert.match(styles.TOPBAR_CSS, /\.agt-panel-body\s*\{[^}]*padding:\s*0 14px 10px;/s);

    // 2. 26px etched micro-pill displays tightest % inline, expands both arcs together, and shows unified 5h + Weekly tooltip
    const topBtn = top.shadow.querySelector('[data-trigger="telemetry"]');
    const topTip = top.shadow.querySelector('.agt-tb-tip');
    const topPct = top.shadow.querySelector('[data-slot="tb-pct"]');
    assert.equal(topBtn.getAttribute('data-has-pct'), 'false');
    assert.equal(topPct.hidden, true);

    topBtn._rect = { left: 900, top: 7, right: 958, bottom: 33, width: 58, height: 26 };
    top.updateQuota({
      profile: { name: 'Pilot', planBadge: 'Ultra' },
      updatedAtMs: Date.now(),
      summaryRings: {
        window5h: { remainingFraction: 0.97, percent: 97 },
        window7d: { remainingFraction: 0.56, percent: 56 }
      },
      pools: []
    });
    assert.equal(topBtn.getAttribute('title'), null);
    assert.equal(topBtn.getAttribute('data-has-pct'), 'true');
    assert.equal(topBtn.getAttribute('data-alert'), 'calm');
    assert.equal(topPct.hidden, false);
    assert.equal(topPct.textContent, '56%');

    // Hover anywhere on trigger -> unified dual-window capsule, expands both 5h & 7d arcs simultaneously without muting
    topBtn.dispatchEvent({ type: 'pointerover', target: topBtn, clientY: 14 });
    assert.equal(topTip.getAttribute('data-open'), 'true');
    assert.equal(topTip.style.top, '40px');
    assert.equal(topTip.textContent, '5h 97% · Weekly 56%');
    assert.equal(top.shadow.querySelector('[data-arc="5h"]').getAttribute('data-hovered'), 'true');
    assert.equal(top.shadow.querySelector('[data-arc="7d"]').getAttribute('data-hovered'), 'true');
    assert.equal(top.shadow.querySelector('[data-arc="5h"]').getAttribute('data-muted'), null);
    assert.equal(top.shadow.querySelector('[data-arc="7d"]').getAttribute('data-muted'), null);

    // Semantic alert escalation (<30% warn, <15% risk) updates pill tone and single-window fallback text
    top.updateQuota({
      profile: { name: 'Pilot', planBadge: 'Free' },
      updatedAtMs: Date.now(),
      summaryRings: {
        window5h: { remainingFraction: 0.11, percent: 11 },
        window7d: null
      },
      pools: []
    });
    assert.equal(topBtn.getAttribute('data-alert'), 'risk');
    assert.equal(topPct.textContent, '11%');
    assert.equal(topTip.textContent, '5h 11% left');

    // Open topbar popover -> capsule hides immediately & hovering trigger shows NO tip
    top.openPanel('quota');
    assert.equal(topTip.getAttribute('data-open'), 'false');
    topBtn.dispatchEvent({ type: 'pointerover', target: topBtn, clientY: 14 });
    assert.equal(topTip.getAttribute('data-open'), 'false');
    top.close();

    // 3. Composer trigger hover tips suppressed when composer popover OR external (topbar) popover is open
    bar.updateSession({
      main: {
        turns: 1,
        steps: 4,
        inputTokens: 1000,
        outputTokens: 300,
        cacheReadTokens: 8000,
        totalTokens: 9300,
        cacheHitRate: 0.88,
        outputSpeedTps: 120,
        waterline: { usedTokens: 9000, contextLimit: 500000, ratio: 0.018, percent: 2, level: 'green' },
        primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (XHigh)' },
        cost: { priced: true, costUsd: 0.04 }
      },
      totalTokens: 657300,
      totalCost: { priced: true, costUsd: 0.71, hasUnpriced: false },
      subagentSummary: {
        runningCount: 0,
        totalCount: 1,
        hasRunning: false,
        badgeText: '0/1',
        subagentTokens: 648000,
        subagentCostUsd: 0.67,
        subagentHasUnpriced: false,
        items: [
          {
            conversationId: 'sub-compacted',
            title: 'agy-powertools Analyzer',
            kind: 'subagent',
            status: 'Done',
            modelDisplayName: 'Gemini 4 Neon',
            modelDisplayNameWithEffort: 'Gemini 4 Neon (xhigh)',
            shortModel: 'Neon',
            swarmRole: '',
            turns: 0,
            steps: 19,
            inputTokens: 330000,
            outputTokens: 25400,
            cacheReadTokens: 2700000,
            totalTokens: 3055400,
            currentContextTokens: 106000,
            cacheHitRate: 0.82,
            outputSpeedTps: 112,
            avgTtftMs: 5800,
            modelTimeMs: 329000,
            toolTimeMs: 14200,
            compaction: { count: 1, lastBeforeTokens: 450000, lastAfterTokens: 106000 },
            waterline: { usedTokens: 106000, contextLimit: 512000, ratio: 0.21, percent: 21, level: 'green' },
            cost: { priced: true, costUsd: 0.67 }
          }
        ]
      }
    });

    const ctxBtn = bar.shadow.querySelector('[data-trigger="context"]');
    const compTip = bar.shadow.querySelector('.agt-tip');
    ctxBtn._rect = { left: 200, top: 720, right: 260, bottom: 746, width: 60, height: 26 };

    // External popup (topbar) open -> hovering composer trigger suppresses tip
    externalPopupOpen = true;
    bar.shadow.dispatchEvent({ type: 'pointerover', target: ctxBtn });
    await new Promise((r) => setTimeout(r, 220));
    assert.equal(compTip.getAttribute('data-open'), 'false');
    externalPopupOpen = false;

    // Composer popup open -> hovering composer trigger suppresses tip AND hovering topbar trigger suppresses topbar tip
    bar.openCard('subagents');
    bar.shadow.dispatchEvent({ type: 'pointerover', target: ctxBtn });
    await new Promise((r) => setTimeout(r, 220));
    assert.equal(compTip.getAttribute('data-open'), 'false');
    topBtn.dispatchEvent({ type: 'pointerover', target: topBtn, clientY: 14 });
    assert.equal(topTip.getAttribute('data-open'), 'false');

    // 4. Subagent card: no misleading "Click to open" tooltip; clicking expands inline details cleanly without "0 turns" or fake open button
    const pop = bar.shadow.querySelector('.agt-popover');
    assert.equal(pop.innerHTML.includes('Click to open'), false);
    const subCardBtn = pop.querySelector('[data-subagent-id="sub-compacted"]');
    assert.ok(subCardBtn);
    assert.equal(subCardBtn.getAttribute('data-tip'), null);
    assert.equal(pop.innerHTML.includes('agt-sub-details'), false);

    subCardBtn.dispatchEvent({ type: 'click', target: subCardBtn });
    assert.ok(pop.innerHTML.includes('agt-sub-details'));
    assert.ok(pop.innerHTML.includes('agt-tok-mix'));
    assert.ok(pop.innerHTML.includes('agt-tri-row'));
    assert.ok(pop.innerHTML.includes('2.7M'));
    assert.ok(pop.innerHTML.includes('330.0K'));
    assert.ok(pop.innerHTML.includes('25.4K'));
    assert.ok(pop.innerHTML.includes('19 steps'));
    assert.equal(pop.innerHTML.includes('0 turns'), false);
    assert.ok(pop.innerHTML.includes('Model: 5m 29s · Tools (merged): 14.2s'));
    assert.ok(pop.innerHTML.includes('Tools 14.2s'));
    const subDetailsHtml = pop.innerHTML.split('class="agt-sub-details"')[1] || '';
    assert.ok(subDetailsHtml.includes('agt-tok-mix'));
    assert.equal(subDetailsHtml.includes('Compacted'), false);
    assert.equal(subDetailsHtml.includes('450K → 106K'), false);
    assert.equal(pop.innerHTML.includes('data-open-subagent-id'), false);
  } finally {
    bar.dispose();
    top.dispose();
  }
});

test('composer-bar: conditional Session model display (single vs multi vs subagent) and Orchestrator Plan/Exec compaction badges & Plan trend', () => {
  const { win, doc } = createFakeDom();
  const bar = composerBar.createComposerBar({ doc, win });
  try {
    const multiSession = {
      main: {
        turns: 3,
        steps: 12,
        inputTokens: 100000,
        outputTokens: 15000,
        cacheReadTokens: 800000,
        totalTokens: 915000,
        cacheHitRate: 0.888,
        avgTtftMs: 900,
        outputSpeedTps: 130,
        modelTimeMs: 42000,
        waterline: { usedTokens: 120000, contextLimit: 512000, ratio: 0.234, percent: 23, level: 'green' },
        compaction: { compacted: true, count: 1, lastBeforeTokens: 480000, lastAfterTokens: 45000, lastSavedTokens: 435000 },
        primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
        usedModels: [
          { modelKey: 'gemini-4-neon', displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)', shortModel: 'Neon' },
          { modelKey: 'gemini-4-carbon', displayName: 'Gemini 4 Carbon', displayNameWithEffort: 'Gemini 4 Carbon (Medium)', shortModel: 'Carbon' }
        ],
        modelContexts: [
          {
            role: 'planner',
            label: 'Plan',
            model: { displayName: 'Gemini 4 Neon' },
            usedTokens: 120000,
            waterline: { usedTokens: 120000, contextLimit: 512000, ratio: 0.234, percent: 23, level: 'green' },
            compaction: { compacted: true, count: 1, lastBeforeTokens: 480000, lastAfterTokens: 45000 }
          },
          {
            role: 'execution',
            label: 'Exec',
            model: { displayName: 'Gemini 4 Carbon' },
            usedTokens: 40000,
            waterline: { usedTokens: 40000, contextLimit: 512000, ratio: 0.078, percent: 8, level: 'green' },
            compaction: { compacted: true, count: 2, lastBeforeTokens: 420000, lastAfterTokens: 40000 }
          }
        ],
        contextTrendRole: 'planner',
        contextTrend: [
          { tokens: 480000, compacted: false },
          { tokens: 45000, compacted: true, beforeTokens: 480000, afterTokens: 45000 },
          { tokens: 120000, compacted: false }
        ],
        cost: { priced: true, costUsd: 1.25 }
      },
      totalTokens: 915000,
      totalCost: { priced: true, costUsd: 1.25, hasUnpriced: false },
      subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
    };

    // 1. Multi-model session shows lightweight "Neon · Carbon" chip in Session header + direct bottom Models section
    bar.updateSession(multiSession);
    bar.openCard('session');
    const pop = bar.shadow.querySelector('.agt-popover');
    assert.ok(pop.innerHTML.includes('agt-model-chip'));
    assert.ok(pop.innerHTML.includes('Neon · Carbon'));
    assert.ok(pop.innerHTML.includes('agt-sec-models'));
    assert.ok(pop.innerHTML.includes('2 used'));
    assert.ok(pop.innerHTML.includes('Gemini 4 Neon (High)'));
    assert.ok(pop.innerHTML.includes('Gemini 4 Carbon (Medium)'));

    // 1b. 3+ models caps header chip cleanly at "Neon +2" (never overflows) and sorts stacked rows by token share
    bar.updateSession({
      ...multiSession,
      main: {
        ...multiSession.main,
        usedModels: [
          { modelKey: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen', displayNameWithEffort: 'Gemini 4 Hydrogen (High)', shortModel: 'Hydrogen', tokens: 200000 },
          { modelKey: 'gemini-4-neon', displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (XHigh)', shortModel: 'Neon', tokens: 700000 },
          { modelKey: 'claude-sonnet-4-6', displayName: 'Claude Sonnet 4.6', displayNameWithEffort: 'Claude Sonnet 4.6', shortModel: 'Sonnet 4.6', tokens: 100000 }
        ]
      }
    });
    assert.ok(pop.innerHTML.includes('>Neon +2<'));
    assert.ok(pop.innerHTML.includes('3 used'));
    assert.ok(pop.innerHTML.includes('<span class="agt-kv-model-tok">700.0K</span><span class="agt-kv-model-pct">70%</span>'));
    assert.ok(pop.innerHTML.indexOf('Gemini 4 Neon (XHigh)') < pop.innerHTML.indexOf('Gemini 4 Hydrogen (High)'));
    assert.match(styles.COMPOSER_CSS, /\.agt-kv-val\s*\{[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;/s);
    assert.match(styles.COMPOSER_CSS, /\.agt-sub-card\s*\{[^}]*flex-shrink:\s*0;/s);

    // 2. Context card renders "Context Trend · Plan" and per-role compaction badges (1× on Plan, 2× on Exec)
    bar.openCard('context');
    bar.updateContext({
      isEstimated: false,
      breakdownSource: 'host',
      breakdownAvailable: true,
      exactPromptTokens: 120000,
      remainingTokens: 392000,
      remainingPercent: 76.6,
      waterline: { usedTokens: 120000, contextLimit: 512000, ratio: 0.234, percent: 23, level: 'green' },
      categories: [{ key: 'messages_outputs', label: 'Messages & Outputs', tokens: 120000, percent: 100, windowPercent: 23.4 }]
    });
    assert.ok(pop.innerHTML.includes('Context Trend · Plan'));
    assert.ok(pop.innerHTML.includes('agt-orch-compact'));
    assert.ok(pop.innerHTML.includes('Plan compacted 1×'));
    assert.ok(pop.innerHTML.includes('Exec compacted 2×'));

    // 3. Single-model subagent card (no native host selector) DOES show model chip in Session header
    bar.setSubagentCard(true);
    bar.updateSession({
      ...multiSession,
      main: {
        ...multiSession.main,
        usedModels: [
          { modelKey: 'gemini-4-neon', displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)', shortModel: 'Neon' }
        ],
        modelContexts: []
      }
    });
    bar.openCard('session');
    assert.ok(pop.innerHTML.includes('agt-model-chip'));
    assert.ok(pop.innerHTML.includes('Gemini 4 Neon (High)'));
  } finally {
    bar.dispose();
  }
});

test('tooltips: all plugin buttons use themed Antigravity capsule tips following light/dark and host theme vars', async () => {
  // 1. CSS contract: flex-centered 26px capsule, inherited host UI font, host theme vars in both dark & light modes
  assert.match(styles.SHARED_CSS, /\.agt-tip\s*\{[^}]*display:\s*inline-flex;[^}]*align-items:\s*center;[^}]*justify-content:\s*center;[^}]*height:\s*26px;[^}]*border-radius:\s*999px;[^}]*background:\s*var\(--agt-tip-bg\);[^}]*color:\s*var\(--agt-tip-fg\);[^}]*font-family:\s*inherit;[^}]*line-height:\s*1;/s);
  assert.match(styles.SHARED_CSS, /font-family:\s*var\(--agt-font-family,/);

  // Verify resolveHostThemeState samples live host fontFamily and applyPaletteCssVars writes --agt-font-family
  const fontDom = createFakeDom();
  fontDom.win.getComputedStyle = (el) => ({
    fontFamily: el === fontDom.doc.body ? '"Google Sans", "Inter", sans-serif' : '',
    getPropertyValue: () => ''
  });
  const fontState = styles.resolveHostThemeState(fontDom.doc, fontDom.win);
  assert.equal(fontState.palette.fontFamily, '"Google Sans", "Inter", sans-serif');
  const fontHost = fontDom.doc.createElement('div');
  const setProps = new Map();
  fontHost.style.setProperty = (k, v) => setProps.set(k, v);
  fontHost.style.removeProperty = (k) => setProps.delete(k);
  styles.applyPaletteCssVars(fontHost, fontState.theme, fontState.palette);
  assert.equal(setProps.get('--agt-font-family'), '"Google Sans", "Inter", sans-serif');
  assert.match(styles.SHARED_CSS, /--agt-tip-bg:\s*var\(--glass,\s*var\(--card,\s*#131317\)\);/);
  assert.match(styles.SHARED_CSS, /:host\(\[data-theme="light"\]\)[\s\S]*--agt-tip-bg:\s*var\(--glass,\s*var\(--card,\s*#ffffff\)\);/);
  assert.match(styles.SHARED_CSS, /--agt-tip-fg:\s*var\(--secondary-foreground,\s*var\(--foreground,/);
  assert.match(styles.SHARED_CSS, /\.agt-tip\[data-multiline="true"\]\s*\{[^}]*border-radius:\s*10px;/s);

  const { win, doc } = createFakeDom();
  const bar = composerBar.createComposerBar({ doc, win, theme: 'light' });
  const top = topbarBar.createTopbarBar({ doc, win, theme: 'light' });
  try {
    // 2. Composer button hover renders single-line capsule (data-multiline="false", role="tooltip")
    const ctxBtn = bar.shadow.querySelector('[data-trigger="context"]');
    const compTip = bar.shadow.querySelector('.agt-tip');
    assert.equal(compTip.getAttribute('role'), 'tooltip');
    assert.equal(bar.host.getAttribute('data-theme'), 'light');
    ctxBtn._rect = { left: 200, top: 720, right: 260, bottom: 746, width: 60, height: 26 };
    bar.shadow.dispatchEvent({ type: 'pointerover', target: ctxBtn });
    await new Promise((r) => setTimeout(r, 220));
    assert.equal(compTip.getAttribute('data-open'), 'true');
    assert.equal(compTip.getAttribute('data-multiline'), 'false');

    // Theme switches cleanly to dark on both hosts
    bar.setTheme('dark');
    top.setTheme('dark');
    assert.equal(bar.host.getAttribute('data-theme'), 'dark');
    assert.equal(top.host.getAttribute('data-theme'), 'dark');

    // 3. Topbar Refresh button uses unified capsule tip (no native title attribute)
    top.updateQuota({
      profile: { name: 'Pilot', planBadge: 'Ultra' },
      updatedAtMs: Date.now(),
      summaryRings: { window5h: { remainingFraction: 0.9, percent: 90 } },
      pools: []
    });
    top.openPanel('quota');
    const pop = top.shadow.querySelector('.agt-popover');
    const refreshBtn = pop.querySelector('[data-action="refresh-quota"]');
    assert.ok(refreshBtn);
    assert.equal(refreshBtn.getAttribute('title'), null);
    assert.equal(refreshBtn.getAttribute('data-tip'), 'Refresh quota');
    refreshBtn._rect = { left: 950, top: 80, right: 972, bottom: 102, width: 22, height: 22 };
    pop.dispatchEvent({ type: 'pointerover', target: refreshBtn });
    const topTip = top.shadow.querySelector('.agt-tb-tip');
    assert.equal(topTip.getAttribute('role'), 'tooltip');
    assert.equal(topTip.getAttribute('data-open'), 'true');
    assert.equal(topTip.getAttribute('data-multiline'), 'false');
    assert.equal(topTip.textContent, 'Refresh quota');

    // 4. Runtime Google One subscription updates propagate across both Quota and Usage tabs even after Usage cached an older profile
    top.updateUsage(
      { summary: { tokens: 1000, estUsd: 0.01 }, heatmap: [], byModel: [], topSessions: [] },
      { profile: { name: 'Pilot', email: 'pilot@example.com', planBadge: 'Free', planFullName: 'Free' } }
    );
    top.updateQuota({
      profile: { name: 'Pilot', email: 'pilot@example.com', planBadge: 'Free', planFullName: 'Free' },
      updatedAtMs: Date.now(),
      summaryRings: { window5h: { remainingFraction: 0.8, percent: 80 } },
      pools: []
    });
    assert.ok(pop.innerHTML.includes('data-plan="free"'));

    // Upgrade Free -> Google AI Ultra (20x) while running
    top.updateQuota({
      profile: { name: 'Pilot', email: 'pilot@example.com', planBadge: 'Ultra', planFullName: 'Google AI Ultra (20x)' },
      updatedAtMs: Date.now(),
      summaryRings: { window5h: { remainingFraction: 0.95, percent: 95 } },
      pools: []
    });
    assert.ok(pop.innerHTML.includes('data-plan="ultra20"'));
    assert.ok(pop.innerHTML.includes('Google AI Ultra'));
    assert.ok(pop.innerHTML.includes('20x'));

    // Switching to Usage tab also shows the updated Google AI Ultra (20x) badge instead of stale Free
    const usageTabBtn = pop.querySelector('[data-tab="usage"]');
    usageTabBtn.dispatchEvent({ type: 'click', target: usageTabBtn });
    assert.ok(pop.innerHTML.includes('data-plan="ultra20"'));
    assert.equal(pop.innerHTML.includes('data-plan="free"'), false);
  } finally {
    bar.dispose();
    top.dispose();
  }
});

test('subagent and /btw aux panes: inline footer placement, isolated conversationId, no subagents button in subagent dialog, and independent /btw subagents', async () => {
  const mainId = '11111111-1111-1111-1111-111111111111';
  const subId = '22222222-2222-2222-2222-222222222222';
  const decoyId = '33333333-3333-3333-3333-333333333333';
  const btwId = '44444444-4444-4444-4444-444444444444';
  const btwSubId = '55555555-5555-5555-5555-555555555555';

  const { win, doc } = createFakeDom(`https://127.0.0.1:43000/c/${mainId}`);
  // Replace default body layout with realistic Antigravity workspace: outer workspace wrapper
  // carrying mainId, main conversation-view pane, and aux pane with sibling transcript + composer.
  doc.body.children = [];

  const titlebar = doc.createElement('div');
  titlebar.setAttribute('data-testid', 'titlebar-more-actions');
  const titlebarWrap = doc.createElement('div');
  titlebarWrap.className = 'flex items-center';
  titlebarWrap.appendChild(titlebar);
  doc.body.appendChild(titlebarWrap);

  const workspace = doc.createElement('main');
  workspace.setAttribute('data-cascade-id', mainId);
  doc.body.appendChild(workspace);

  // Main pane
  const mainPane = doc.createElement('section');
  mainPane.setAttribute('data-testid', 'conversation-view');
  mainPane.setAttribute('data-cascade-id', mainId);
  const mainBox = doc.createElement('div');
  mainBox.setAttribute('data-testid', 'agent-input-box');
  mainBox.className = 'surface-composer-card';
  const mainFooter = doc.createElement('div');
  mainFooter.className = 'agy-composer-footer flex items-center justify-between';
  mainFooter._rect = { left: 20, top: 700, right: 620, bottom: 730, width: 600, height: 30 };
  const mainLeft = doc.createElement('div');
  mainLeft.className = 'flex flex-1 items-center gap-1';
  mainLeft._rect = { left: 20, top: 700, right: 540, bottom: 730, width: 520, height: 30 };
  const mainTrigger = doc.createElement('button');
  mainTrigger.setAttribute('data-testid', 'model-selector-trigger');
  mainTrigger.textContent = 'Gemini 4 Neon High';
  mainTrigger._rect = { left: 52, top: 702, right: 202, bottom: 728, width: 150, height: 26 };
  const mainRight = doc.createElement('div');
  mainRight.className = 'flex items-center gap-1';
  mainRight._rect = { left: 550, top: 702, right: 620, bottom: 728, width: 70, height: 26 };
  mainLeft.appendChild(mainTrigger);
  mainFooter.appendChild(mainLeft);
  mainFooter.appendChild(mainRight);
  mainBox.appendChild(mainFooter);
  mainPane.appendChild(mainBox);
  workspace.appendChild(mainPane);

  // Aux pane: Subagent tab (sibling transcript carries subId, decoy child inside transcript carries decoyId)
  const auxPane = doc.createElement('div');
  auxPane.setAttribute('data-aux-pane-open', 'true');
  const auxContent = doc.createElement('div');
  const subTranscript = doc.createElement('div');
  subTranscript.setAttribute('data-testid', 'subagent-tab-conversation');
  subTranscript.setAttribute('data-cascade-id', subId);
  const decoyNode = doc.createElement('div');
  decoyNode.setAttribute('data-testid', 'subagent-node');
  decoyNode.setAttribute('data-cascade-id', decoyId);
  subTranscript.appendChild(decoyNode);
  auxContent.appendChild(subTranscript);

  // Subagent composer card with flex-1 left cluster (+ and 🤖 research) and right cluster (mic + send)
  const subInputWrap = doc.createElement('div');
  const subBox = doc.createElement('div');
  subBox.setAttribute('data-testid', 'agent-input-box');
  subBox.className = 'surface-composer-card';
  const subFooter = doc.createElement('div');
  subFooter.className = 'agy-composer-footer flex items-center justify-between';
  subFooter._rect = { left: 660, top: 700, right: 1260, bottom: 730, width: 600, height: 30 };

  const subLeftOuter = doc.createElement('div');
  subLeftOuter.className = 'flex flex-1 items-center gap-1';
  subLeftOuter._rect = { left: 660, top: 700, right: 1180, bottom: 730, width: 520, height: 30 };
  const subPlusBtn = doc.createElement('button');
  subPlusBtn.textContent = '+';
  subPlusBtn._rect = { left: 664, top: 702, right: 692, bottom: 728, width: 28, height: 26 };
  const subLeftInner = doc.createElement('div');
  subLeftInner.className = 'flex flex-1 items-center gap-1';
  subLeftInner._rect = { left: 696, top: 700, right: 1180, bottom: 730, width: 484, height: 30 };
  const subIdentity = doc.createElement('div');
  subIdentity.className = 'flex items-center gap-1';
  subIdentity._rect = { left: 696, top: 702, right: 784, bottom: 728, width: 88, height: 26 };
  const subIcon = doc.createElement('svg');
  const subLabel = doc.createElement('span');
  subLabel.textContent = 'research';
  subIdentity.appendChild(subIcon);
  subIdentity.appendChild(subLabel);
  subLeftInner.appendChild(subIdentity);
  subLeftOuter.appendChild(subPlusBtn);
  subLeftOuter.appendChild(subLeftInner);

  const subRight = doc.createElement('div');
  subRight.className = 'flex items-center gap-1';
  subRight._rect = { left: 1190, top: 702, right: 1260, bottom: 728, width: 70, height: 26 };
  const subSendBtn = doc.createElement('button');
  subRight.appendChild(subSendBtn);

  subFooter.appendChild(subLeftOuter);
  subFooter.appendChild(subRight);
  subBox.appendChild(subFooter);
  subInputWrap.appendChild(subBox);
  auxContent.appendChild(subInputWrap);
  auxPane.appendChild(auxContent);
  workspace.appendChild(auxPane);

  const requestedConvIds = [];
  let btwHasOwnSubagent = false;
  const makeSessionData = (cid) => {
    if (cid === mainId) {
      return {
        totalTokens: 900000,
        totalCost: { costUsd: 4.5, priced: true, hasUnpriced: false },
        main: {
          turns: 10,
          steps: 80,
          totalTokens: 700000,
          inputTokens: 100000,
          outputTokens: 10000,
          cacheReadTokens: 590000,
          cacheHitRate: 0.85,
          avgTtftMs: 1200,
          outputSpeedTps: 11,
          latestSpeedTps: 11,
          modelTimeMs: 40000,
          currentContextTokens: 356000,
          waterline: { usedTokens: 356000, contextLimit: 512000, ratio: 0.696, percent: 69.6, level: 'orange' },
          compaction: { compacted: true, count: 10 },
          shortModel: 'Neon',
          primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
          cost: { costUsd: 3.5, priced: true }
        },
        subagentSummary: {
          totalCount: 3,
          runningCount: 1,
          hasRunning: true,
          badgeText: '1/3',
          subagentTokens: 200000,
          subagentCostUsd: 1.0,
          items: [
            { conversationId: subId, title: 'Guide Docs Auditor Part 2', status: 'Running', modelDisplayName: 'Gemini 4 Neon', currentContextTokens: 48000, waterline: { percent: 9 } }
          ]
        }
      };
    }
    if (cid === subId) {
      // Deliberately return non-empty subagentSummary from mock API to verify subagent card UI still hides it
      return {
        totalTokens: 60000,
        totalCost: { costUsd: 0.22, priced: true, hasUnpriced: false },
        main: {
          turns: 1,
          steps: 14,
          totalTokens: 48000,
          inputTokens: 8000,
          outputTokens: 2000,
          cacheReadTokens: 38000,
          cacheHitRate: 0.82,
          avgTtftMs: 900,
          outputSpeedTps: 118,
          latestSpeedTps: 118,
          modelTimeMs: 12000,
          currentContextTokens: 48000,
          waterline: { usedTokens: 48000, contextLimit: 512000, ratio: 0.094, percent: 9.4, level: 'green' },
          compaction: { compacted: false, count: 0 },
          shortModel: 'Carbon',
          primaryModel: { displayName: 'Gemini 4 Carbon', displayNameWithEffort: 'Gemini 4 Carbon (High)' },
          cost: { costUsd: 0.15, priced: true }
        },
        subagentSummary: {
          totalCount: 1,
          runningCount: 0,
          hasRunning: false,
          badgeText: '1',
          subagentTokens: 12000,
          subagentCostUsd: 0.07,
          items: [{ conversationId: decoyId, title: 'Leak', status: 'Done', modelDisplayName: 'Gemini 4 Carbon', currentContextTokens: 12000, waterline: { percent: 2 } }]
        }
      };
    }
    if (cid === btwId) {
      return {
        totalTokens: btwHasOwnSubagent ? 240000 : 180000,
        totalCost: { costUsd: btwHasOwnSubagent ? 0.95 : 0.72, priced: true, hasUnpriced: false },
        main: {
          turns: 2,
          steps: 6,
          totalTokens: 180000,
          inputTokens: 20000,
          outputTokens: 3000,
          cacheReadTokens: 157000,
          cacheHitRate: 0.89,
          avgTtftMs: 1100,
          outputSpeedTps: 92,
          latestSpeedTps: 92,
          modelTimeMs: 6000,
          currentContextTokens: 180000,
          waterline: { usedTokens: 180000, contextLimit: 512000, ratio: 0.352, percent: 35.2, level: 'green' },
          compaction: { compacted: false, count: 0 },
          shortModel: 'Neon',
          primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
          cost: { costUsd: 0.72, priced: true }
        },
        subagentSummary: btwHasOwnSubagent
          ? {
              totalCount: 1,
              runningCount: 1,
              hasRunning: true,
              badgeText: '1/1',
              subagentTokens: 60000,
              subagentCostUsd: 0.23,
              items: [{ conversationId: btwSubId, title: 'Btw Helper', status: 'Running', modelDisplayName: 'Gemini 4 Neon', currentContextTokens: 60000, waterline: { percent: 12 } }]
            }
          : { totalCount: 0, runningCount: 0, hasRunning: false, badgeText: '0', items: [] }
      };
    }
    return null;
  };

  const fakeApi = {
    getQuota: async () => ({ ok: true, data: { summaryRings: {}, pools: [], profile: {} } }),
    getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
    getSession: async ({ conversationId }) => {
      requestedConvIds.push(conversationId);
      const data = makeSessionData(conversationId);
      return data ? { ok: true, data } : { ok: false };
    },
    getContext: async () => ({ ok: false }),
    getUsage: async () => ({ ok: false })
  };

  const ctrl = mount.mountController({ win, doc, api: fakeApi });
  try {
    await new Promise((r) => setTimeout(r, 25));

    // 1. Subagent HUD mounts INLINE inside subLeftInner right after research badge (NOT dropped to fallback row!)
    assert.equal(ctrl.composers.size, 2);
    const subComp = Array.from(ctrl.composers.values()).find((c) => c !== ctrl.composer);
    assert.ok(subComp);
    assert.equal(subComp.host.parentElement, subLeftInner);
    assert.equal(subLeftInner.children[0], subIdentity);
    assert.equal(subLeftInner.children[1], subComp.host);
    assert.equal(subComp.shadow.querySelector('.agt-comp-row').getAttribute('data-fallback'), 'false');

    // 2. Subagent HUD fetches its OWN subId stats (Carbon, 9.4%, 118 t/s) — NOT parent's (Neon, 69.6%, 11 t/s)
    assert.ok(requestedConvIds.includes(mainId));
    assert.ok(requestedConvIds.includes(subId));
    assert.equal(requestedConvIds.includes(decoyId), false);
    assert.equal(subComp.shadow.querySelector('[data-slot="subagent-model"]').textContent, 'Carbon');
    assert.equal(subComp.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '9.4%');
    assert.equal(subComp.shadow.querySelector('[data-slot="session-val"]').textContent, '118 t/s');

    // 3. Subagent HUD NEVER shows the Subagents trigger button, ignores openCard('subagents'), and omits subagent rollup in Session card
    const subTriggerBtn = subComp.shadow.querySelector('[data-trigger="subagents"]');
    assert.equal(subTriggerBtn.hidden, true);
    assert.equal(subTriggerBtn.getAttribute('data-hidden'), 'true');
    subComp.openCard('subagents');
    assert.equal(subComp.getOpenCard(), null);
    subComp.openCard('session');
    const subSessionHtml = subComp.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(subSessionHtml.includes('48.0K'));
    assert.ok(subSessionHtml.includes('$0.15'));
    assert.equal(subSessionHtml.includes('1 sub'), false);
    assert.equal(subSessionHtml.includes('Subagents'), false);
    subComp.close();

    // 4. Main pane still shows its own stats and 1/3 subagents button
    assert.equal(ctrl.composer.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '69.6%');
    assert.equal(ctrl.composer.shadow.querySelector('[data-trigger="subagents"]').hidden, false);
    assert.equal(ctrl.composer.shadow.querySelector('[data-slot="sub-badge"]').textContent, '1/3');

    // 5. Missing subagent cascadeId fails closed (clears to empty, never falls back to parent mainId)
    subTranscript.removeAttribute('data-cascade-id');
    requestedConvIds.length = 0;
    ctrl.refreshNow();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(subComp.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '');
    assert.equal(subComp.shadow.querySelector('[data-slot="session-val"]').textContent, '');

    // 6. React fiber fallback resolves subagent ID when DOM attribute is absent
    subBox['__reactFiber$sub'] = {
      stateNode: subBox,
      memoizedProps: {},
      return: {
        stateNode: null,
        memoizedProps: { value: { cascadeContext: { cascadeId: subId } } },
        return: { stateNode: workspace, memoizedProps: { cascadeId: mainId }, return: null }
      }
    };
    ctrl.refreshNow();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(subComp.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '9.4%');
    assert.equal(subComp.shadow.querySelector('[data-slot="subagent-model"]').textContent, 'Carbon');

    // 7. Replace aux pane content with /btw side-question pane (has model-selector-trigger!)
    auxContent.children = [];
    const btwView = doc.createElement('div');
    btwView.setAttribute('data-testid', 'side-question-conversation');
    auxContent.appendChild(btwView);

    const btwBox = doc.createElement('div');
    btwBox.setAttribute('data-testid', 'agent-input-box');
    btwBox.className = 'surface-composer-card';
    const btwFooter = doc.createElement('div');
    btwFooter.className = 'agy-composer-footer flex items-center justify-between';
    btwFooter._rect = { left: 660, top: 700, right: 1260, bottom: 730, width: 600, height: 30 };
    const btwLeft = doc.createElement('div');
    btwLeft.className = 'flex flex-1 items-center gap-1';
    const btwTrigger = doc.createElement('button');
    btwTrigger.setAttribute('data-testid', 'model-selector-trigger');
    btwTrigger.textContent = 'Gemini 4 Neon High';
    btwTrigger._rect = { left: 696, top: 702, right: 846, bottom: 728, width: 150, height: 26 };
    btwTrigger['__reactFiber$btw'] = {
      stateNode: btwTrigger,
      memoizedProps: {},
      return: {
        stateNode: null,
        memoizedProps: { conversationId: '', parentCascadeId: mainId, isSideQuestion: true },
        return: { stateNode: workspace, memoizedProps: { cascadeId: mainId }, return: null }
      }
    };
    const btwRight = doc.createElement('div');
    btwRight.className = 'flex items-center gap-1';
    btwRight._rect = { left: 1190, top: 702, right: 1260, bottom: 728, width: 70, height: 26 };
    btwLeft.appendChild(btwTrigger);
    btwFooter.appendChild(btwLeft);
    btwFooter.appendChild(btwRight);
    btwBox.appendChild(btwFooter);
    auxContent.appendChild(btwBox);

    // 7a. Empty /btw before first message fails closed (never borrows mainId or main's 1/3 subagents)
    ctrl.refreshNow();
    await new Promise((r) => setTimeout(r, 25));
    const btwComp = Array.from(ctrl.composers.values()).find((c) => c !== ctrl.composer);
    assert.ok(btwComp);
    assert.equal(btwComp.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '');
    assert.equal(btwComp.shadow.querySelector('[data-trigger="subagents"]').hidden, true);

    // 7b. Once /btw has its own cascadeId, it renders btwId's stats and STILL hides main's subagents
    btwView.setAttribute('data-cascade-id', btwId);
    btwTrigger['__reactFiber$btw'].return.memoizedProps.conversationId = btwId;
    ctrl.refreshNow();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(btwComp.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '35.2%');
    assert.equal(btwComp.shadow.querySelector('[data-slot="session-val"]').textContent, '92 t/s');
    assert.equal(btwComp.shadow.querySelector('[data-trigger="subagents"]').hidden, true);
    // Main pane still shows main's 1/3 subagents unaffected
    assert.equal(ctrl.composer.shadow.querySelector('[data-slot="sub-badge"]').textContent, '1/3');

    // 7c. If /btw later spawns its OWN subagent, /btw shows ONLY its own subagent (1/1)
    btwHasOwnSubagent = true;
    ctrl.refreshNow();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(btwComp.shadow.querySelector('[data-trigger="subagents"]').hidden, false);
    assert.equal(btwComp.shadow.querySelector('[data-slot="sub-badge"]').textContent, '1/1');
  } finally {
    ctrl.dispose();
  }
});

test('icon & topbar gauge polish: subagent robot icon, quota 5h/weekly icons, enlarged topbar button with full-color antigravity logo', () => {
  const { win, doc } = createFakeDom();
  const bar = composerBar.createComposerBar({ doc, win });
  const top = topbarBar.createTopbarBar({ doc, win });
  try {
    // 1. Subagent trigger uses Antigravity-style robot icon (pill head, two eyes, base bar)
    const subIcon = bar.shadow.querySelector('[data-trigger="subagents"] [data-icon="subagent-bot"]');
    assert.ok(subIcon);
    assert.equal(subIcon.querySelectorAll('rect').length, 2);
    assert.equal(subIcon.querySelectorAll('circle').length, 2);

    // 2. 26px etched micro-pill topbar trigger with Ink-at-Rest monochrome/color Gemini cross-fade & paint containment
    assert.match(styles.TOPBAR_CSS, /\.agt-topbar-trigger\s*\{[^}]*height:\s*26px;[^}]*border-radius:\s*9999px;[^}]*contain:\s*paint;[^}]*overflow:\s*hidden;/s);
    assert.match(styles.TOPBAR_CSS, /\.agt-topbar-trigger:active\s*\{\s*transform:\s*scale\(0\.94\);/s);
    assert.match(styles.TOPBAR_CSS, /\.agt-topbar-trigger\[aria-expanded="true"\]\s*\{[^}]*border-color:/s);
    assert.match(styles.TOPBAR_CSS, /\.agt-dual-gauge\s*\{[^}]*overflow:\s*hidden;/s);
    assert.doesNotMatch(styles.TOPBAR_CSS, /\.agt-dual-gauge\s*\{[^}]*overflow:\s*visible;/s);
    assert.equal(top.host.style.height, '28px');
    const gaugeHtml = top.shadow.innerHTML;
    assert.ok(gaugeHtml.includes('width="20" height="20" viewBox="-2 -2 28 28"'));
    assert.ok(gaugeHtml.includes('data-symbol="gemini" width="10" height="10" viewBox="8 8 176 176"'));
    assert.ok(gaugeHtml.includes('class="agt-gem-mono"'));
    assert.ok(gaugeHtml.includes('class="agt-gem-color"'));
    assert.equal(gaugeHtml.includes('data:image/'), false);
    assert.equal(gaugeHtml.includes('data-logo="antigravity"'), false);

    // 3. Quota popup renders clock icon before 5h limit and calendar icon before Weekly limit
    top.updateQuota({
      profile: { name: 'Pilot', planBadge: 'Ultra' },
      updatedAtMs: Date.now(),
      summaryRings: {
        window5h: { remainingFraction: 0.9, percent: 90, poolKey: 'gemini_main' },
        window7d: { remainingFraction: 0.7, percent: 70, poolKey: 'gemini_main' }
      },
      pools: [
        {
          poolKey: 'gemini_main',
          title: 'Gemini Models',
          bucket5h: { windowKey: '5h', label: '5h limit', percent: 90, countdown: '4h 12m' },
          bucket7d: { windowKey: '7d', label: 'Weekly limit', percent: 70, countdown: '5d 4h' },
          buckets: []
        }
      ]
    });
    top.openPanel('quota');
    const qHtml = top.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(qHtml.includes('data-win-icon="5h"'));
    assert.ok(qHtml.includes('data-win-icon="7d"'));
    assert.ok(qHtml.indexOf('data-win-icon="5h"') < qHtml.indexOf('5h limit'));
    assert.ok(qHtml.indexOf('data-win-icon="7d"') < qHtml.indexOf('Weekly limit'));
  } finally {
    bar.dispose();
    top.dispose();
  }
});

test('visual polish: lifted logo offset, toggle accent sync across dark->light switch, lowercase period toggles, KPI tile grids, and optical text centering', () => {
  // 1. Pure-vector Gemini symbol inside dual-arc gauge & optical vertical text centering CSS
  const gaugeSvg = styles.buildDualArcGaugeSvg();
  assert.ok(gaugeSvg.includes('data-symbol="gemini"'));
  assert.ok(gaugeSvg.includes('clipPath id="agt-gem-clip"'));
  assert.equal(gaugeSvg.includes('data:image/'), false);
  assert.match(styles.SHARED_CSS, /text-box-trim:\s*trim-both;[\s\S]*text-box-edge:\s*cap alphabetic;/);
  assert.match(styles.COMPOSER_CSS, /\.agt-tri-row\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\);/s);
  assert.match(styles.TOPBAR_CSS, /\.agt-u-rhythm\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\);/s);
  assert.match(styles.TOPBAR_CSS, /\.agt-u-rhythm-col\s*\{[^}]*align-items:\s*center;[^}]*text-align:\s*center;/s);
  assert.match(styles.TOPBAR_CSS, /\.agt-u-rhythm-col\s*\+\s*\.agt-u-rhythm-col::before\s*\{[^}]*width:\s*1px;/s);
  assert.match(styles.COMPOSER_CSS, /\.agt-tok-col\s*\{[^}]*align-items:\s*center;[^}]*text-align:\s*center;/s);
  assert.match(styles.COMPOSER_CSS, /\.agt-tok-col\s*\+\s*\.agt-tok-col::before\s*\{[^}]*width:\s*1px;/s);
  assert.doesNotMatch(styles.TOPBAR_CSS, /\.agt-u-rhythm-col\s*\{[^}]*border-radius:/s);
  assert.doesNotMatch(styles.COMPOSER_CSS, /\.agt-tok-col\s*\{[^}]*border-radius:/s);
  assert.match(styles.SHARED_CSS, /:host\(\[data-theme="light"\]\)[\s\S]*--agt-seg-active-text:\s*var\(--agt-ice\);/);

  // 2. Switching dark purple -> light terracotta updates --agt-seg-active-bg without stale purple leak
  const { win, doc } = createFakeDom();
  const host = doc.createElement('div');
  const setProps = new Map();
  host.style.setProperty = (k, v) => setProps.set(k, v);
  host.style.removeProperty = (k) => setProps.delete(k);

  const darkPurple = { ...styles.getThemeColors('dark'), iceBlue: '#9b82f0' };
  const lightTerracotta = { ...styles.getThemeColors('light'), iceBlue: '#b84a14' };
  styles.applyPaletteCssVars(host, 'dark', darkPurple);
  assert.equal(setProps.get('--agt-seg-active-bg'), 'rgba(155, 130, 240, 0.22)');

  styles.applyPaletteCssVars(host, 'light', lightTerracotta);
  assert.equal(setProps.get('--agt-seg-active-bg'), 'rgba(184, 74, 20, 0.13)');

  // 3. Topbar Usage renders lowercase period toggles (7d/30d/all) and 2-tier KPI tiles
  const top = topbarBar.createTopbarBar({ doc, win, theme: 'light', palette: lightTerracotta });
  const comp = composerBar.createComposerBar({ doc, win, theme: 'light', palette: lightTerracotta });
  try {
    top.updateUsage({
      summary: { tokens: 1400000000, estUsd: 653.53, hasUnpriced: false, dailyAvgTokens: 198800000, avgPerChatTokens: 73200000, activeDailyTimeMs: 19440000 },
      heatmap: [],
      byModel: [],
      topSessions: []
    });
    top.openPanel('usage');
    const uHtml = top.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(uHtml.includes('data-period="7D" data-active="true">7 Days</button>'));
    assert.ok(uHtml.includes('data-period="30D" data-active="false">30 Days</button>'));
    assert.ok(uHtml.includes('data-period="ALL" data-active="false">All</button>'));
    assert.ok(uHtml.includes('agt-u-ledger'));
    assert.ok(uHtml.includes('agt-u-rhythm'));

    // 4. Composer Session performance tiles omit meaningless dots & More stats rows omit redundant same-text tooltips
    comp.updateSession({
      totalTokens: 94000000,
      totalCost: { costUsd: 51.69, priced: true, hasUnpriced: false },
      main: {
        turns: 29,
        steps: 314,
        totalTokens: 86500000,
        cacheReadTokens: 78000000,
        inputTokens: 7600000,
        outputTokens: 792900,
        cacheHitRate: 0.911,
        avgTtftMs: 10400,
        outputSpeedTps: 152,
        latestSpeedTps: 82,
        modelTimeMs: 7740000,
        waterline: { usedTokens: 120000, contextLimit: 512000, ratio: 0.23, percent: 23, level: 'green' },
        primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
        usedModels: [
          { modelKey: 'gemini-4-neon', displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)', shortModel: 'Neon', tokens: 65400000 },
          { modelKey: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen', displayNameWithEffort: 'Gemini 4 Hydrogen (High)', shortModel: 'Hydrogen', tokens: 30900000 }
        ],
        cost: { costUsd: 51.69, priced: true }
      },
      subagentSummary: { totalCount: 0, runningCount: 0, hasRunning: false, badgeText: '0', items: [] }
    });
    comp.openCard('session');
    const sHtml = comp.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(sHtml.includes('<div class="agt-tri-lbl"><span>Speed</span></div>'));
    assert.ok(sHtml.includes('<div class="agt-tri-lbl"><span>TTFT</span></div>'));
    assert.ok(sHtml.includes('<div class="agt-tri-lbl"><span>Active Time</span></div>'));
    assert.ok(sHtml.includes('<span>Cache</span>'));
    assert.ok(sHtml.includes('agt-sec-models'));
    for (const el of comp.shadow.querySelectorAll('.agt-kv-model-name, .agt-kv-val')) {
      assert.equal(el.getAttribute('data-tip'), null);
    }
  } finally {
    top.dispose();
    comp.dispose();
  }
});

test('context descender clipping fix & Antigravity live/settings UI font alignment', () => {
  // 1. Context label container does not vertically clip descenders and skips text-box-trim on overflow:hidden text
  assert.match(styles.COMPOSER_CSS, /\.agt-ctx-lbl\s*\{[^}]*display:\s*inline-flex;[^}]*\}/s);
  const ctxLblMatch = styles.COMPOSER_CSS.match(/\.agt-ctx-lbl\s*\{([^}]*)\}/);
  assert.ok(ctxLblMatch);
  assert.equal(ctxLblMatch[1].includes('overflow: hidden'), false);
  const trimBlockMatch = styles.SHARED_CSS.match(/@supports \(text-box-trim: trim-both\)\s*\{([^}]+)\}/);
  assert.ok(trimBlockMatch);
  assert.equal(trimBlockMatch[1].includes('.agt-ctx-lbl > span:last-child'), false);
  assert.match(
    styles.COMPOSER_CSS,
    /\.agt-ctx-lbl > span:last-child\s*\{[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;[^}]*\}/s
  );

  // 2. :host uses --agt-font-family with clean inherit fallback (never hijacked by Tailwind --font-sans)
  assert.match(styles.SHARED_CSS, /font-family:\s*var\(--agt-font-family,\s*inherit\);/);
  assert.match(styles.SHARED_CSS, /font-variation-settings:\s*inherit;/);

  // 3. Live rendered Antigravity UI font wins over Tailwind's generic :root --font-sans
  const { win, doc, modelTrigger } = createFakeDom();
  win.getComputedStyle = (el) => ({
    fontFamily:
      el === modelTrigger
        ? '"Google Sans Flex", "Google Sans", sans-serif'
        : el === doc.documentElement
          ? 'ui-sans-serif, system-ui, sans-serif'
          : '',
    getPropertyValue: (name) =>
      name === '--font-sans' ? 'ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji"' : ''
  });
  const stateDefault = styles.resolveHostThemeState(doc, win);
  assert.equal(stateDefault.palette.fontFamily, '"Google Sans Flex", "Google Sans", sans-serif');

  // 4. Custom font chosen in Antigravity Settings (even if :root keeps Tailwind --font-sans) propagates cleanly
  win.getComputedStyle = (el) => ({
    fontFamily: el === doc.body || el === modelTrigger ? '"LXGW WenKai", "Inter", sans-serif' : '',
    getPropertyValue: (name) =>
      name === '--font-sans' ? 'ui-sans-serif, system-ui, sans-serif' : ''
  });
  const stateCustom = styles.resolveHostThemeState(doc, win);
  assert.equal(stateCustom.palette.fontFamily, '"LXGW WenKai", "Inter", sans-serif');
  assert.notEqual(stateCustom.paletteKey, stateDefault.paletteKey);

  // 5. Generic preset chosen in Settings (e.g. system-ui) is honored over stale unused CSS vars
  win.getComputedStyle = (el) => ({
    fontFamily: el === modelTrigger ? 'system-ui, -apple-system, sans-serif' : '',
    getPropertyValue: (name) =>
      name === '--font-family' ? '"Unused Legacy Font", sans-serif' : ''
  });
  const stateGeneric = styles.resolveHostThemeState(doc, win);
  assert.equal(stateGeneric.palette.fontFamily, 'system-ui, -apple-system, sans-serif');
});

test('context popover suppresses redundant self-named child tips and separates system_prompt color from terracotta accent', async () => {
  const { win, doc } = createFakeDom();
  doc.documentElement = doc.createElement('html');
  doc.documentElement.setAttribute('data-theme', 'light');
  win.getComputedStyle = () => ({
    getPropertyValue: (name) =>
      name === '--primary'
        ? '#c25525'
        : name === '--background'
          ? '#faf9f5'
          : name === '--popover'
            ? '#ffffff'
            : ''
  });
  const warmState = styles.resolveHostThemeState(doc, win);
  assert.notEqual(
    warmState.palette.contextCategories.system_prompt,
    warmState.palette.contextCategories.messages_outputs
  );
  assert.equal(warmState.palette.contextCategories.system_prompt, styles.getThemeColors('light').iceBlue);

  const comp = composerBar.createComposerBar({ doc, win, theme: 'light', palette: warmState.palette });
  try {
    comp.updateContext({
      breakdownAvailable: true,
      breakdownSource: 'host',
      isEstimated: false,
      exactPromptTokens: 42000,
      remainingTokens: 470000,
      remainingPercent: 91.8,
      waterline: { usedTokens: 42000, contextLimit: 512000, ratio: 42000 / 512000, percent: 8, level: 'green' },
      categories: [
        { key: 'messages_outputs', label: 'Messages', tokens: 24000, windowPercent: 4.7 },
        { key: 'system_prompt', label: 'System Prompt', tokens: 5000, windowPercent: 1.0 },
        { key: 'builtin_tools', label: 'Built-in Tools', tokens: 7000, windowPercent: 1.4 },
        { key: 'skills', label: 'Skills', tokens: 3000, windowPercent: 0.6, children: [{ label: 'skills', tokens: 3000 }] },
        { key: 'rules', label: 'Rules', tokens: 2000, windowPercent: 0.4, children: [{ label: 'AGENTS.md', tokens: 2000 }] },
        { key: 'subagents', label: 'Subagents', tokens: 1000, windowPercent: 0.2 }
      ]
    });
    comp.openCard('context');
    const html = comp.shadow.querySelector('.agt-popover').innerHTML;
    assert.equal(html.includes('&amp;'), false);
    assert.ok(html.includes('<span>Messages</span>'));
    assert.ok(html.includes('<span>Skills</span>'));
    assert.ok(html.includes('<span>Rules</span>'));
    assert.ok(html.includes('<span>Subagents</span>'));
    assert.ok(html.includes('data-cat="rules" data-ctx-tip="rules"'));
    assert.equal(html.includes('data-cat="skills" data-ctx-tip='), false);
    const rulesRow = comp.shadow.querySelector('[data-ctx-tip="rules"]');
    comp.shadow.dispatchEvent({ type: 'pointerover', target: rulesRow });
    await new Promise((r) => setTimeout(r, 200));
    const tipHtml = comp.shadow.querySelector('.agt-tip').innerHTML;
    assert.ok(tipHtml.includes('AGENTS.md'));
    assert.ok(tipHtml.includes('2.0K'));
  } finally {
    comp.dispose();
  }
});

test('popup surfaces dynamically follow Antigravity theme tokens (model selector surface-glass & overview panel bg-card)', () => {
  // No broken non-existent --popover references remain in CSS (Antigravity uses --glass / --card / --glass-border / --border)
  assert.equal(styles.SHARED_CSS.includes('var(--popover'), false);
  assert.equal(styles.COMPOSER_CSS.includes('var(--popover'), false);
  assert.equal(styles.TOPBAR_CSS.includes('var(--popover'), false);

  // Composer popovers inherit Antigravity model-selector surface-glass tokens (--glass -> --card, --glass-border -> --border, --glass-highlight, --glass-shadow, --nux-radius-md)
  assert.match(styles.SHARED_CSS, /--agt-popover-bg:\s*var\(--glass,\s*var\(--card,\s*#131317\)\);/);
  assert.match(styles.SHARED_CSS, /--agt-popover-border:\s*var\(--glass-border,\s*var\(--border,/);
  assert.match(styles.SHARED_CSS, /--agt-popover-highlight:\s*var\(--glass-highlight,\s*transparent\);/);
  assert.match(styles.SHARED_CSS, /--agt-popover-shadow:\s*inset 0 1px 0 var\(--agt-popover-highlight\),\s*var\(--glass-shadow,/);
  assert.match(styles.SHARED_CSS, /--agt-popover-radius:\s*var\(--nux-radius-md,\s*10px\);/);
  assert.match(styles.SHARED_CSS, /:host\(\[data-theme="light"\]\)[\s\S]*--agt-popover-bg:\s*var\(--glass,\s*var\(--card,\s*#ffffff\)\);/);
  assert.match(styles.SHARED_CSS, /:host\(\[data-theme="light"\]\)[\s\S]*--agt-seg-active-bg:\s*color-mix\(in srgb,\s*var\(--agt-ice\)\s*13%,\s*var\(--card,\s*#ffffff\)\);/);
  assert.match(styles.SHARED_CSS, /\.agt-popover\s*\{[^}]*background:\s*var\(--agt-popover-bg\);[^}]*backdrop-filter:\s*blur\(20px\)\s*saturate\(1\.6\);[^}]*border:\s*1px solid var\(--agt-popover-border\);[^}]*border-radius:\s*var\(--agt-popover-radius\);[^}]*box-shadow:\s*var\(--agt-popover-shadow\);/s);
  assert.match(styles.SHARED_CSS, /@media\s*\(prefers-reduced-transparency:\s*reduce\)\s*\{[\s\S]*\.agt-popover[\s\S]*background:\s*var\(--agt-overview-bg\);[\s\S]*backdrop-filter:\s*none;/);

  // Topbar popover inherits Antigravity overview-panel bg-card tokens (--card, --border, --radius-xl, solid opaque without backdrop-filter)
  assert.match(styles.SHARED_CSS, /--agt-overview-bg:\s*var\(--card,\s*#131317\);/);
  assert.match(styles.SHARED_CSS, /:host\(\[data-theme="light"\]\)[\s\S]*--agt-overview-bg:\s*var\(--card,\s*#ffffff\);/);
  assert.match(styles.SHARED_CSS, /--agt-overview-border:\s*var\(--border,/);
  assert.match(styles.SHARED_CSS, /--agt-overview-radius:\s*var\(--radius-xl,\s*12px\);/);
  assert.match(styles.TOPBAR_CSS, /\.agt-popover\s*\{[^}]*background:\s*var\(--agt-overview-bg\);[^}]*backdrop-filter:\s*none;[^}]*border-color:\s*var\(--agt-overview-border\);[^}]*border-radius:\s*var\(--agt-overview-radius\);[^}]*box-shadow:\s*var\(--agt-overview-shadow\);/s);

  // resolveHostThemeState prioritizes --glass / --card when computing contrast surface
  const { win, doc } = createFakeDom();
  doc.documentElement = doc.createElement('html');
  doc.documentElement.setAttribute('data-theme', 'light');
  win.getComputedStyle = () => ({
    getPropertyValue: (name) =>
      name === '--primary'
        ? '#f5f0c4'
        : name === '--background'
          ? '#f9f5d7'
          : name === '--glass'
            ? '#fdfcf3'
            : name === '--card'
              ? '#fdfcf3'
              : ''
  });
  const state = styles.resolveHostThemeState(doc, win);
  assert.equal(state.theme, 'light');
  assert.notEqual(state.palette.iceBlue.toLowerCase(), '#f5f0c4');
});

test('composer-bar & mount: persistent Context trigger stays anchored to session waterline, updates on new turns, and clears contextState across cached conversation switches', async () => {
  const idA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const idB = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  const { win, doc } = createFakeDom(`https://127.0.0.1:43000/c/${idA}`);

  const sessionMap = {
    [idA]: {
      main: {
        conversationId: idA,
        turns: 2,
        steps: 10,
        inputTokens: 10000,
        outputTokens: 500,
        cacheReadTokens: 100000,
        totalTokens: 110500,
        currentContextTokens: 110000,
        waterline: { usedTokens: 110000, contextLimit: 512000, ratio: 110000 / 512000, percent: 21, level: 'green', isEstimated: false },
        primaryModel: { displayName: 'Gemini 4 Neon' },
        cost: { priced: true, costUsd: 0.1 }
      },
      totalTokens: 110500,
      totalCost: { priced: true, costUsd: 0.1, hasUnpriced: false },
      subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
    },
    [idB]: {
      main: {
        conversationId: idB,
        turns: 5,
        steps: 40,
        inputTokens: 20000,
        outputTokens: 1000,
        cacheReadTokens: 400000,
        totalTokens: 421000,
        currentContextTokens: 420000,
        waterline: { usedTokens: 420000, contextLimit: 512000, ratio: 420000 / 512000, percent: 82, level: 'red', isEstimated: false },
        primaryModel: { displayName: 'Gemini 4 Neon' },
        cost: { priced: true, costUsd: 0.5 }
      },
      totalTokens: 421000,
      totalCost: { priced: true, costUsd: 0.5, hasUnpriced: false },
      subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
    }
  };

  let curAUsed = 110000;
  const api = {
    getQuota: async () => ({ ok: true, data: { summaryRings: {}, pools: [] } }),
    getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
    getSession: async ({ conversationId }) => {
      if (conversationId === idA) {
        const s = sessionMap[idA];
        return {
          ok: true,
          data: {
            ...s,
            main: {
              ...s.main,
              currentContextTokens: curAUsed,
              waterline: {
                usedTokens: curAUsed,
                contextLimit: 512000,
                ratio: curAUsed / 512000,
                percent: Math.round((curAUsed / 512000) * 100),
                level: curAUsed / 512000 >= 0.5 ? 'orange' : 'green',
                isEstimated: false
              }
            }
          }
        };
      }
      return { ok: true, data: sessionMap[conversationId] };
    },
    getContext: async ({ conversationId }) => {
      const used = conversationId === idA ? curAUsed : 420000;
      return {
        ok: true,
        data: {
          breakdownAvailable: true,
          exactPromptTokens: used,
          waterline: {
            usedTokens: used,
            contextLimit: 512000,
            ratio: used / 512000,
            percent: Math.round((used / 512000) * 100),
            level: used / 512000 >= 0.8 ? 'red' : 'green',
            isEstimated: false
          },
          categories: [{ key: 'messages_outputs', label: 'Messages', tokens: used, percent: 100, windowPercent: Math.round((used / 512000) * 1000) / 10 }]
        }
      };
    }
  };

  const ctrl = mount.start({ win, doc, api });
  try {
    await new Promise((r) => setTimeout(r, 15));
    const ctxPct = () => ctrl.composer.shadow.querySelector('[data-slot="ctx-pct"]').textContent;

    // Warm sessionCache for idB, then return to idA and open Context
    win.history.pushState({}, '', `https://127.0.0.1:43000/c/${idB}`);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(ctxPct(), '82.0%');

    win.history.pushState({}, '', `https://127.0.0.1:43000/c/${idA}`);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(ctxPct(), '21.5%');

    // Open Context on idA, close it, then switch back to cached idB -> trigger must immediately show 82.0%, never leak idA's 21.5%!
    ctrl.composer.shadow.querySelector('[data-trigger="context"]').dispatchEvent({ type: 'click' });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(ctxPct(), '21.5%');
    ctrl.composer.close();

    win.history.pushState({}, '', `https://127.0.0.1:43000/c/${idB}`);
    await Promise.resolve();
    assert.equal(ctxPct(), '82.0%');
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(ctxPct(), '82.0%');

    // Return to idA, advance session context while popover is closed -> trigger must update immediately (not freeze on old contextState!)
    win.history.pushState({}, '', `https://127.0.0.1:43000/c/${idA}`);
    await new Promise((r) => setTimeout(r, 15));
    ctrl.composer.shadow.querySelector('[data-trigger="context"]').dispatchEvent({ type: 'click' });
    await new Promise((r) => setTimeout(r, 15));
    ctrl.composer.close();

    curAUsed = 307200; // 60.0%
    ctrl.composer.updateSession((await api.getSession({ conversationId: idA })).data);
    assert.equal(ctxPct(), '60.0%');
  } finally {
    ctrl.dispose();
  }
});

test('badge optical centering & two-column metric pill refinement (Context & Usage)', () => {
  // 1. Unified shared pill base in SHARED_CSS uses scaled 10px token (--agt-fs-10) and symmetric integer padding (3px 6px) with zero .5px subpixel drift
  assert.match(
    styles.SHARED_CSS,
    /\.agt-est-tag,[\s\S]*?\.agt-ctx-compact,[\s\S]*?\.agt-orch-compact,[\s\S]*?\.agt-sub-compact,[\s\S]*?\.agt-plan-mult,[\s\S]*?\.agt-ctx-pct,[\s\S]*?\.agt-kv-model-pct,[\s\S]*?\.agt-u-usd,[\s\S]*?\.agt-q-pct,[\s\S]*?\.agt-pu-cost,[\s\S]*?\.agt-pu-empty,[\s\S]*?\{[^}]*display:\s*inline-block;[^}]*font-size:\s*var\(--agt-fs-10\);[^}]*line-height:\s*1;[^}]*padding:\s*3px\s+6px;/s
  );
  // Compaction pills share full capsule border-radius: 999px across Context, Orchestrator, and Subagents
  assert.match(
    styles.SHARED_CSS,
    /\.agt-ctx-compact,\s*\.agt-orch-compact,\s*\.agt-sub-compact\s*\{[^}]*border-radius:\s*999px;/s
  );
  // Zero fractional .5px vertical padding/font-size values remain in popover CSS
  assert.equal(/(?:padding|font-size|height|gap):\s*[^;]*\.5px/.test(styles.COMPOSER_CSS + styles.TOPBAR_CSS + styles.SHARED_CSS), false);

  assert.match(styles.COMPOSER_CSS, /\.agt-kv-model-meta-grid\s*\{[^}]*grid-template-columns:\s*minmax\(46px,\s*auto\)\s+40px;/s);
  const trimMatch = styles.SHARED_CSS.match(/@supports \(text-box-trim: trim-both\)\s*\{([^}]+)\}/);
  assert.ok(trimMatch);
  for (const sel of [
    '.agt-ctx-compact',
    '.agt-sub-compact',
    '.agt-plan-mult',
    '.agt-ctx-pct',
    '.agt-kv-model-pct',
    '.agt-u-usd',
    '.agt-q-pct',
    '.agt-pu-cost',
    '.agt-pu-empty',
    '.agt-est-tag',
    '.agt-sub-cost',
    '.agt-ctx-tok',
    '.agt-kv-model-tok',
    '.agt-sub-head-tok',
    '.agt-sub-tok',
    '.agt-pu-tok',
    '.agt-u-tok'
  ]) {
    assert.ok(trimMatch[1].includes(sel), `expected ${sel} in text-box-trim block`);
  }

  // 2. Context breakdown renders clean 2-column (token + tonal % pill) without middle-dot separator, and hollow dashed pill for Remaining
  assert.match(styles.COMPOSER_CSS, /\.agt-ctx-meta\s*\{[^}]*grid-template-columns:\s*minmax\(46px,\s*auto\)\s+46px;/s);
  assert.match(styles.COMPOSER_CSS, /\.agt-ctx-pct\s*\{[^}]*width:\s*46px;[^}]*background:\s*var\(--agt-metric-pill-bg\);/s);
  assert.match(styles.COMPOSER_CSS, /\.agt-ctx-row\.agt-muted\s+\.agt-ctx-pct\s*\{[^}]*border:\s*1px dashed var\(--agt-est-border\);/s);
  assert.match(styles.TOPBAR_CSS, /\.agt-pool-usage\s*\{[^}]*grid-template-columns:\s*minmax\(48px,\s*auto\)\s+62px;/s);

  const { win, doc } = createFakeDom();
  const comp = composerBar.createComposerBar({ doc, win });
  const top = topbarBar.createTopbarBar({ doc, win });
  try {
    comp.openCard('context');
    comp.updateContext({
      breakdownAvailable: true,
      exactPromptTokens: 20000,
      remainingTokens: 492000,
      remainingPercent: 96.1,
      promptSplit: { cacheReadTokens: 18000, inputTokens: 2000, cacheHitRate: 0.9 },
      waterline: { usedTokens: 20000, contextLimit: 512000, ratio: 20000 / 512000, percent: 4, level: 'green' },
      categories: [{ key: 'messages_outputs', label: 'Messages', tokens: 20000, percent: 100, windowPercent: 3.9 }]
    });
    const ctxHtml = comp.shadow.querySelector('.agt-popover').innerHTML;
    assert.equal(ctxHtml.includes('agt-ctx-sep'), false);
    assert.ok(ctxHtml.includes('<span class="agt-ctx-pct">3.9%</span>'));
    assert.ok(ctxHtml.includes('<span class="agt-ctx-pct">96.1%</span>'));

    // 3. Usage panel renders true-share Models (share% + token + USD pill) and 2-line right-aligned Top Sessions rows
    top.openPanel('usage');
    top.updateUsage({
      today: { totalTokens: 1000000, costUsd: 0.52 },
      summary: { tokens: 10000000, estUsd: 5.2, cacheHitRate: 0.89, activeChats: 2, activeDays: 5, dailyAvgTokens: 2000000, avgPerChatTokens: 5000000, activeDailyTimeMs: 360000 },
      heatmap: [],
      byModel: [
        { displayName: 'Gemini 4 Neon', totalTokens: 8000000, shareRatio: 0.8, isPriced: true, costUsd: 5.2 },
        { displayName: 'Custom Model', totalTokens: 2000000, shareRatio: 0.2, isPriced: false, costUsd: null }
      ],
      topSessions: [
        { title: 'Long Session Title', primaryModel: { displayName: 'Gemini 4 Neon' }, totalTokens: 8000000, subagentCount: 2, isPriced: true, costUsd: 5.2, hasUnpriced: false }
      ]
    });
    const usageHtml = top.shadow.querySelector('.agt-popover').innerHTML;
    assert.equal(usageHtml.includes('agt-u-sep'), false);
    assert.ok(usageHtml.includes('Hit 89.0%'));
    assert.ok(usageHtml.includes('style="width:80%"'));
    assert.ok(usageHtml.includes('style="width:20%"'));
    assert.ok(usageHtml.includes('agt-top-main'));
    assert.ok(usageHtml.includes('agt-top-side'));
    assert.ok(usageHtml.includes('<span class="agt-u-usd">$5.20</span>'));
    assert.ok(usageHtml.includes('<span class="agt-u-usd" data-unpriced="true">Unpriced</span>'));

    // 4. Quota panel renders 2-column (reset phrase + % pill with semantic warn/risk tones) and 2-column pool usage (tokens + cost pill / hollow No usage pill)
    top.openPanel('quota');
    top.updateQuota({
      summaryRings: { window5h: { poolKey: 'gemini', percent: 95 } },
      pools: [
        {
          poolKey: 'gemini',
          title: 'Gemini Models',
          bucket5h: { key: '5h', label: '5h limit', percent: 95, countdown: '3h 50m' },
          bucket7d: { key: '7d', label: 'Weekly limit', percent: 22, countdown: '6d 16h' },
          weeklyCycle: { lastResetAtMs: Date.UTC(2026, 10, 26, 8, 8, 0) },
          cycleUsage: { totalTokens: 158400000, isPriced: true, costUsd: 66.15, hasUnpriced: false }
        },
        {
          poolKey: 'claude',
          title: 'Claude and GPT models',
          bucket5h: { key: '5h', label: '5h limit', percent: 100, countdown: '—' },
          bucket7d: { key: '7d', label: 'Weekly limit', percent: 10, countdown: '—' },
          weeklyCycle: { lastResetAtMs: null },
          cycleUsage: { totalTokens: 0, isPriced: true, costUsd: 0, hasUnpriced: false }
        }
      ]
    });
    const quotaHtml = top.shadow.querySelector('.agt-popover').innerHTML;
    assert.equal(quotaHtml.includes('agt-q-sep'), false);
    assert.ok(quotaHtml.includes('<span class="agt-q-pct">95%</span>'));
    assert.ok(quotaHtml.includes('<span class="agt-q-pct" data-tone="warn">22%</span>'));
    assert.ok(quotaHtml.includes('<span class="agt-q-pct" data-tone="risk">10%</span>'));
    assert.ok(quotaHtml.includes('<span class="agt-pu-tok">158.4M</span><span class="agt-pu-cost">~$66.15</span>'));
    assert.ok(quotaHtml.includes('<span class="agt-pu-empty" data-tip="Local usage since last reset">No usage</span>'));
  } finally {
    comp.dispose();
    top.dispose();
  }
});

test('modular architecture & unified UI consistency across popovers', () => {
  const vm = require('node:vm');
  const injectMain = require('../src/main/inject-main');

  // 1. All modular renderer files compile and register cleanly into __AgyPitotModules
  assert.deepEqual(injectMain.RENDERER_FILES, [
    'theme.js',
    'format.js',
    'css-shared.js',
    'css-composer.js',
    'css-topbar.js',
    'styles.js',
    'ui-kit.js',
    'host-contracts.js',
    'dom-anchors.js',
    'composer-cards.js',
    'composer-bar.js',
    'topbar-bar.js',
    'mount.js'
  ]);
  const bundle = injectMain.buildRendererBundle();
  const sandbox = { globalThis: {} };
  vm.createContext(sandbox);
  new vm.Script(bundle).runInContext(sandbox);
  for (const modName of [
    'theme',
    'format',
    'cssShared',
    'cssComposer',
    'cssTopbar',
    'styles',
    'uiKit',
    'hostContracts',
    'domAnchors',
    'composerCards',
    'composerBar',
    'topbarBar',
    'mount'
  ]) {
    assert.ok(sandbox.globalThis.__AgyPitotModules[modName], `expected module ${modName} in bundle`);
  }

  // 2. Shared CSS consistency: Bento cards, KV detail rows, 4px progress bars, fixed 18px badges, tonal subagent costs, Orchestrator pill
  assert.match(styles.SHARED_CSS, /\.agt-tri-cell,\s*\.agt-stat-cell\s*\{/s);
  assert.match(styles.SHARED_CSS, /\.agt-bar-track,\s*\.agt-sub-bar\s*\{[^}]*height:\s*4px;/s);
  assert.match(styles.SHARED_CSS, /\.agt-badge\s*\{[^}]*height:\s*18px;[^}]*padding:\s*0 6px;/s);
  assert.match(styles.SHARED_CSS, /\.agt-sub-cost[\s\S]*\.agt-sub-count:not\(\[data-active="true"\]\)/s);
  assert.match(styles.COMPOSER_CSS, /\.agt-kv-val\s*\{/s);
  assert.match(styles.COMPOSER_CSS, /\.agt-orch-meta\s*\{[^}]*grid-template-columns:\s*minmax\(48px,\s*auto\)\s+46px;/s);
  assert.equal(/(?:padding|font-size|height|gap):\s*[^;]*\.5px/.test(styles.COMPOSER_CSS + styles.TOPBAR_CSS + styles.SHARED_CSS + styles.SUBAGENT_BADGE_CSS), false);

  const { win, doc } = createFakeDom();
  const comp = composerBar.createComposerBar({ doc, win });
  const top = topbarBar.createTopbarBar({ doc, win });
  try {
    // 3. Subagent cost pills & Orchestrator rows match unified pill styling
    comp.updateSession({
      main: {
        turns: 2,
        steps: 6,
        totalTokens: 200000,
        inputTokens: 40000,
        cacheReadTokens: 150000,
        outputTokens: 10000,
        waterline: { usedTokens: 120000, contextLimit: 512000, ratio: 0.234, percent: 23, level: 'green' },
        compaction: { compacted: false, count: 0 },
        modelContexts: [
          {
            role: 'planner',
            label: 'Plan',
            model: { displayName: 'Gemini 4 Neon' },
            usedTokens: 120000,
            waterline: { usedTokens: 120000, contextLimit: 512000, ratio: 0.234, percent: 23.4, level: 'green' },
            compaction: { count: 0 }
          },
          {
            role: 'execution',
            label: 'Exec',
            model: { displayName: 'Gemini 4 Carbon' },
            usedTokens: 32000,
            waterline: { usedTokens: 32000, contextLimit: 512000, ratio: 0.0625, percent: 6.3, level: 'green' },
            compaction: { count: 0 }
          }
        ]
      },
      subagentSummary: {
        runningCount: 0,
        totalCount: 2,
        hasRunning: false,
        subagentTokens: 500000,
        subagentCostUsd: 1.25,
        items: [
          {
            conversationId: 'sub-1',
            title: 'Priced Worker',
            status: 'Done',
            modelDisplayName: 'Gemini 4 Neon',
            totalTokens: 300000,
            currentContextTokens: 20000,
            waterline: { usedTokens: 20000, contextLimit: 512000, ratio: 0.039, percent: 4, level: 'green' },
            cost: { priced: true, costUsd: 1.25 }
          },
          {
            conversationId: 'sub-2',
            title: 'Unpriced Worker',
            status: 'Done',
            modelDisplayName: 'Custom Model',
            totalTokens: 200000,
            currentContextTokens: 10000,
            waterline: { usedTokens: 10000, contextLimit: 512000, ratio: 0.02, percent: 2, level: 'green' },
            cost: { priced: false, costUsd: null }
          }
        ]
      }
    });
    comp.openCard('subagents');
    const subHtml = comp.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(subHtml.includes('<span class="agt-sub-cost agt-num">$1.25</span>'));
    assert.ok(subHtml.includes('<span class="agt-sub-cost agt-num" data-unpriced="true">Unpriced</span>'));

    comp.openCard('context');
    comp.updateContext({
      breakdownAvailable: true,
      exactPromptTokens: 120000,
      remainingTokens: 392000,
      remainingPercent: 76.6,
      waterline: { usedTokens: 120000, contextLimit: 512000, ratio: 0.234, percent: 23, level: 'green' },
      categories: [{ key: 'messages_outputs', label: 'Messages', tokens: 120000, percent: 100, windowPercent: 23.4 }]
    });
    const ctxHtml = comp.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(ctxHtml.includes('<span class="agt-orch-meta agt-num"><span class="agt-orch-tok">120K / 512K</span><span class="agt-ctx-pct">23.4%</span></span>'));

    // 4. Usage day filter pill uses clean .agt-badge + .agt-badge-close without inline styles
    top.openPanel('usage');
    top.updateUsage({
      today: { totalTokens: 1000 },
      summary: { tokens: 1000, estUsd: 0.01, dailyAvgTokens: 1000, avgPerChatTokens: 1000, activeDailyTimeMs: 60000 },
      heatmap: [{ dateKey: '2026-11-26', totalTokens: 1000, costUsd: 0.01, level: 2 }],
      byModel: [],
      topSessions: []
    });
    const dot = top.shadow.querySelector('.agt-heat-dot[data-date="2026-11-26"]');
    dot.dispatchEvent({ type: 'click', target: dot });
    const usageHtml = top.shadow.querySelector('.agt-popover').innerHTML;
    assert.ok(usageHtml.includes('<span class="agt-badge"><span>Nov 26</span><button type="button" class="agt-badge-close" data-action="clear-day">×</button></span>'));
    assert.equal((usageHtml.match(/data-action="clear-day"/g) || []).length, 1);
  } finally {
    comp.dispose();
    top.dispose();
  }
});

test('context popover renders meter segments and category rows in true physical prompt order ending with Messages -> Remaining', () => {
  const coreContext = require('../src/core/context');
  const { win, doc } = createFakeDom();
  const comp = composerBar.createComposerBar({ doc, win, theme: 'dark', palette: styles.getThemeColors('dark') });
  try {
    const breakdown = coreContext.computeContextBreakdown(
      {
        usage: { inputTokens: 3300, cacheReadTokens: 460400 },
        contextBreakdown: {
          items: [
            { label: 'Messages', tokens: 439500 },
            { label: 'Built-in Tools', tokens: 10200 },
            { label: 'Skills', tokens: 4100 },
            { label: 'System Prompt', tokens: 4100 },
            { label: 'Subagents', tokens: 3100 },
            { label: 'Plugins', tokens: 1700 },
            { label: 'Rules', tokens: 700 },
            { label: 'MCP Tools', tokens: 300 }
          ]
        }
      },
      { contextLimit: 512000 }
    );

    comp.openCard('context');
    comp.updateContext(breakdown);

    const pop = comp.shadow.querySelector('.agt-popover');
    const segCats = pop.querySelectorAll('.agt-ctx-seg').map((el) => el.getAttribute('data-cat'));
    assert.deepEqual(segCats, [
      'system_prompt',
      'mcp_tools',
      'subagents',
      'skills',
      'plugins',
      'rules',
      'builtin_tools',
      'messages_outputs'
    ]);

    const rowLabels = Array.from(
      pop.innerHTML.matchAll(/<span class="agt-ctx-lbl"><span class="agt-swatch[^"]*"[^>]*><\/span><span>([^<]+)<\/span><\/span>/g),
      (m) => m[1]
    );
    assert.deepEqual(rowLabels, [
      'System Prompt',
      'MCP Tools',
      'Subagents',
      'Skills',
      'Plugins',
      'Rules',
      'Built-in Tools',
      'Messages',
      'Remaining'
    ]);
  } finally {
    comp.dispose();
  }
});

test('context trend header shows N calls when unwindowed (<=64) and Last 64 / Total calls when truncated (>64)', () => {
  const coreSession = require('../src/core/session');
  const { win, doc } = createFakeDom();
  const comp = composerBar.createComposerBar({ doc, win, theme: 'dark', palette: styles.getThemeColors('dark') });
  try {
    const ctxPayload = {
      breakdownAvailable: true,
      exactPromptTokens: 30000,
      remainingTokens: 482000,
      remainingPercent: 94.1,
      waterline: { usedTokens: 30000, contextLimit: 512000, ratio: 30000 / 512000, percent: 6, level: 'green' },
      categories: [{ key: 'messages_outputs', label: 'Messages', tokens: 30000, percent: 100, windowPercent: 5.9 }]
    };
    const makeSessionWithCalls = (count) => {
      const main = coreSession.computeSessionStats({
        conversationId: 'same-conv',
        turns: 10,
        calls: Array.from({ length: count }, (_, idx) => ({
          modelDisplayName: 'Gemini 4 Neon (High)',
          inputTokens: 1000 + idx * 10,
          cacheReadTokens: 20000,
          outputTokens: 100
        }))
      });
      return coreSession.combineSessionWithSubagents(main, []);
    };

    comp.openCard('context');
    comp.updateContext(ctxPayload);

    // 1. < 64 calls -> "18 calls"
    comp.updateSession(makeSessionWithCalls(18));
    const pop = comp.shadow.querySelector('.agt-popover');
    assert.ok(pop.innerHTML.includes('<span class="agt-num">18 calls</span>'));

    // 2. Exactly 64 calls (not truncated) -> "64 calls"
    comp.updateSession(makeSessionWithCalls(64));
    assert.ok(pop.innerHTML.includes('<span class="agt-num">64 calls</span>'));

    // 3. Truncated (> 64 calls) -> "Last 64 / 494 calls", and live update -> "Last 64 / 495 calls"
    comp.updateSession(makeSessionWithCalls(494));
    assert.ok(pop.innerHTML.includes('<span class="agt-num">Last 64 / 494 calls</span>'));
    comp.updateSession(makeSessionWithCalls(495));
    assert.ok(pop.innerHTML.includes('<span class="agt-num">Last 64 / 495 calls</span>'));
  } finally {
    comp.dispose();
  }
});

test('Bento metric labels never clip descenders via text-box-trim and Subagents expanded card aligns with Session popup without duplicate compaction row', () => {
  // 1. Guard against text-box-trim + overflow:hidden clipping descenders (e.g. Avg TTFT -> Ava TTFT)
  const trimMatch = styles.SHARED_CSS.match(/@supports\s*\(text-box-trim:\s*trim-both\)\s*\{([\s\S]*?)\n\s*\}/);
  assert.ok(trimMatch, 'expected @supports (text-box-trim: trim-both) block');
  assert.equal(trimMatch[1].includes('.agt-tri-lbl'), false);
  assert.equal(trimMatch[1].includes('.agt-tri-val'), false);
  assert.equal(trimMatch[1].includes('.agt-stat-val'), false);
  assert.doesNotMatch(styles.SHARED_CSS, /\.agt-tri-lbl,\s*\.agt-stat-lbl\s*\{[^}]*overflow:\s*hidden;/s);
  assert.equal(styles.COMPOSER_CSS.includes('agt-sub-tok-grid'), false);

  // 2. Subagent expansion aligns 1:1 with Session popup (Tokens & Cache stacked bar + centered 3-col Cache/Input/Output with Thinking sub-line + 3-card Speed/TTFT/Active Time) and omits duplicate Compacted row
  const { win, doc } = createFakeDom();
  const comp = composerBar.createComposerBar({ doc, win, theme: 'light', palette: styles.getThemeColors('light') });
  try {
    comp.updateSession({
      main: {
        conversationId: 'main-sub-redesign',
        turns: 5,
        steps: 20,
        totalTokens: 1000000,
        waterline: { usedTokens: 100000, contextLimit: 512000, ratio: 100000 / 512000, percent: 20, level: 'green' },
        cost: { priced: true, costUsd: 1.5 }
      },
      totalTokens: 1648000,
      totalCost: { priced: true, costUsd: 2.17, hasUnpriced: false },
      subagentSummary: {
        runningCount: 0,
        totalCount: 1,
        hasRunning: false,
        badgeText: '1',
        subagentTokens: 648000,
        subagentCostUsd: 0.67,
        items: [
          {
            conversationId: 'sub-think-4col',
            title: 'agy-context Analyzer',
            status: 'Done',
            modelDisplayName: 'Gemini 4 Neon',
            modelDisplayNameWithEffort: 'Gemini 4 Neon (xhigh)',
            shortModel: 'Neon',
            turns: 1,
            steps: 10,
            inputTokens: 111000,
            outputTokens: 16900,
            cacheReadTokens: 520000,
            thinkingOutputTokens: 4200,
            totalTokens: 648000,
            currentContextTokens: 106000,
            cacheHitRate: 0.82,
            lastTurnCacheHitRate: 0.904,
            outputSpeedTps: 112,
            latestSpeedTps: 124,
            p50TtftMs: 5400,
            avgTtftMs: 5800,
            modelTimeMs: 190000,
            toolTimeMs: 6100,
            compaction: { compacted: true, count: 1, lastBeforeTokens: 501000, lastAfterTokens: 23600 },
            waterline: { usedTokens: 106000, contextLimit: 512000, ratio: 106000 / 512000, percent: 21, level: 'green' },
            cost: { priced: true, costUsd: 0.67 }
          }
        ]
      }
    });

    comp.openCard('subagents');
    const pop = comp.shadow.querySelector('.agt-popover');
    assert.ok(pop.innerHTML.includes('agt-sub-head-meta'));
    assert.ok(pop.innerHTML.includes('<span class="agt-sub-tok">648K</span>'));
    assert.ok(pop.innerHTML.includes('<span class="agt-sub-cost agt-num">$0.67</span>'));
    assert.ok(pop.querySelector('.agt-sub-compact').getAttribute('data-tip').includes('501.0K → 23.6K'));

    const btn = pop.querySelector('[data-subagent-id="sub-think-4col"]');
    btn.dispatchEvent({ type: 'click', target: btn });

    assert.ok(pop.innerHTML.includes('data-expanded="true"'));
    assert.ok(pop.querySelector('.agt-sub-details'));
    const detailsHtml = pop.innerHTML.split('class="agt-sub-details"')[1] || '';
    assert.ok(detailsHtml.includes('Tokens &amp; Cache'));
    assert.ok(detailsHtml.includes('Hit 82.0%'));
    assert.ok(detailsHtml.includes('agt-stack-bar'));
    assert.ok(detailsHtml.includes('agt-tok-mix'));
    assert.ok(detailsHtml.includes('520.0K'));
    assert.ok(detailsHtml.includes('Last 90.4%'));
    assert.ok(detailsHtml.includes('111.0K'));
    assert.ok(detailsHtml.includes('16.9K'));
    assert.ok(detailsHtml.includes('Thinking 4.2K'));
    assert.ok(detailsHtml.includes('agt-tri-row'));
    assert.ok(detailsHtml.includes('124 t/s'));
    assert.ok(detailsHtml.includes('Avg 112 t/s'));
    assert.ok(detailsHtml.includes('5.4s'));
    assert.ok(detailsHtml.includes('Avg 5.8s'));
    assert.ok(detailsHtml.includes('Tools 6.1s'));
    assert.ok(detailsHtml.includes('Model: 3m 10s · Tools (merged): 6.1s'));
    assert.equal(detailsHtml.includes('Compacted'), false);
    assert.equal(detailsHtml.includes('501K → 23.6K'), false);
  } finally {
    comp.dispose();
  }
});

test('topbar mounts at leading edge of persistent right action shell, survives empty home state, and expands both arcs on hover', async () => {
  const { win, doc } = createFakeDom();
  doc.body.children = [];

  // Build realistic Antigravity shell header: static left global nav cluster (`A ◧ ← → 🔍`) + right side panel with decoy sidebar-toggle
  const staticShell = doc.createElement('div');
  const leftClusterRow = doc.createElement('div');
  leftClusterRow.className = 'flex items-center pl-2';
  const appIcon = doc.createElement('button');
  appIcon.setAttribute('data-testid', 'app-icon-new-conversation-button');
  const navCluster = doc.createElement('div');
  navCluster.className = 'flex items-center gap-1';
  const toggleSidebarBtn = doc.createElement('button');
  toggleSidebarBtn.setAttribute('data-testid', 'sidebar-toggle');
  const navArrows = doc.createElement('div');
  navArrows.className = 'flex items-center gap-1';
  const backBtn = doc.createElement('button');
  backBtn.setAttribute('aria-label', 'Go Back');
  const fwdBtn = doc.createElement('button');
  fwdBtn.setAttribute('aria-label', 'Go Forward');
  navArrows.appendChild(backBtn);
  navArrows.appendChild(fwdBtn);
  const searchBtn = doc.createElement('button');
  searchBtn.setAttribute('data-testid', 'sidebar-search-button');
  navCluster.appendChild(toggleSidebarBtn);
  navCluster.appendChild(navArrows);
  navCluster.appendChild(searchBtn);
  leftClusterRow.appendChild(appIcon);
  leftClusterRow.appendChild(navCluster);
  staticShell.appendChild(leftClusterRow);

  // Right side panel decoy `[data-side-panel-focus-scope]` + hidden 0x0 decoy + persistent right titlebar shell
  const auxSideScope = doc.createElement('div');
  auxSideScope.setAttribute('data-side-panel-focus-scope', 'true');
  const decoyToggle = doc.createElement('button');
  decoyToggle.setAttribute('data-testid', 'sidebar-toggle');
  const decoyMore = doc.createElement('button');
  decoyMore.setAttribute('data-testid', 'titlebar-more-actions');
  auxSideScope.appendChild(decoyToggle);
  auxSideScope.appendChild(decoyMore);

  const hiddenZeroDecoy = doc.createElement('div');
  const zeroBtn = doc.createElement('button');
  zeroBtn.setAttribute('data-testid', 'titlebar-more-actions');
  zeroBtn._rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  hiddenZeroDecoy.appendChild(zeroBtn);

  const titlebarHeader = doc.createElement('header');
  titlebarHeader.className = 'host-topbar @container/titlebar flex items-center justify-between';
  titlebarHeader.appendChild(staticShell);

  const rightShell = doc.createElement('div');
  rightShell.className = 'agy-topbar-right-shell flex items-center';
  const paneToolbar = doc.createElement('div');
  paneToolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  paneToolbar.className = 'flex items-center';
  const moreBtn = doc.createElement('button');
  moreBtn.setAttribute('data-testid', 'titlebar-more-actions');
  paneToolbar.appendChild(moreBtn);

  const staticRightCluster = doc.createElement('div');
  staticRightCluster.className = 'flex items-center';
  const auxBtn = doc.createElement('button');
  auxBtn.setAttribute('data-testid', 'toggle-aux-sidebar');
  staticRightCluster.appendChild(auxBtn);

  rightShell.appendChild(paneToolbar);
  rightShell.appendChild(staticRightCluster);
  titlebarHeader.appendChild(rightShell);

  doc.body.appendChild(auxSideScope);
  doc.body.appendChild(hiddenZeroDecoy);
  doc.body.appendChild(titlebarHeader);

  const ctrl = mount.mountController({
    win,
    doc,
    api: {
      getQuota: async () => ({
        ok: true,
        data: {
          profile: { name: 'Pilot', planBadge: 'Ultra' },
          updatedAtMs: Date.now(),
          summaryRings: {
            window5h: { remainingFraction: 0.9, percent: 90 },
            window7d: { remainingFraction: 0.2, percent: 20 }
          },
          pools: []
        }
      }),
      getToday: async () => ({ ok: true, data: { totalTokens: 1000 } }),
      getUsage: async () => ({ ok: false }),
      getSession: async () => ({ ok: false })
    }
  });

  try {
    await new Promise((r) => setTimeout(r, 15));

    // 1. Primary placement: mounts inside persistent rightShell right before paneToolbar (`[◎ 20%] ⋮ ◨`), skipping decoys & 0x0 nodes
    assert.equal(ctrl.topbar.host.parentElement, rightShell);
    assert.equal(ctrl.topbar.host.nextSibling, paneToolbar);
    assert.equal(ctrl.topbar.shadow.querySelector('.agt-topbar-group').getAttribute('data-placement'), 'right');
    assert.equal(ctrl.topbar.shadow.querySelector('[data-slot="tb-pct"]').textContent, '20%');
    assert.equal(ctrl.topbar.shadow.querySelector('[data-trigger="telemetry"]').getAttribute('data-alert'), 'warn');

    // 2. Pure vector path/stroke-width hover expansion & Ink-at-Rest tone attributes
    assert.doesNotMatch(styles.TOPBAR_CSS, /\.agt-topbar-group\[[^\]]*\]::(?:before|after)/);
    assert.match(styles.TOPBAR_CSS, /\.agt-arc-seg\[data-arc="5h"\]\[data-hovered="true"\]\s*>\s*path\s*\{[^}]*A 11 11 0 0 1/s);
    assert.doesNotMatch(styles.TOPBAR_CSS, /\.agt-arc-seg[^{]*\{[^}]*transform:/s);
    assert.equal(ctrl.topbar.shadow.querySelector('.agt-dual-gauge [data-symbol="gemini"]'), null);
    assert.ok(ctrl.topbar.shadow.querySelector('.agt-gauge-stage [data-symbol="gemini"]'));
    assert.equal(ctrl.topbar.shadow.querySelector('[data-arc="5h"]').getAttribute('data-tone'), 'calm');
    assert.equal(ctrl.topbar.shadow.querySelector('[data-arc="7d"]').getAttribute('data-tone'), 'warn');

    // 3. Right-aligned downward popover positioning
    win.innerWidth = 1200;
    const trig = ctrl.topbar.shadow.querySelector('[data-trigger="telemetry"]');
    trig._rect = { left: 900, top: 7, right: 958, bottom: 33, width: 58, height: 26 };
    ctrl.topbar.openPanel('quota');
    const pop = ctrl.topbar.shadow.querySelector('.agt-popover');
    assert.equal(pop.style.left, '570px');
    assert.equal(pop.style.top, '39px');
    ctrl.topbar.close();

    // 4. Unified hover expands BOTH 5h & 7d arcs in-place without replacing SVG DOM node
    const svgBefore = ctrl.topbar.shadow.querySelector('.agt-dual-gauge');
    trig.dispatchEvent({ type: 'pointerover', target: trig, clientX: 920, clientY: 16 });
    assert.equal(ctrl.topbar.shadow.querySelector('.agt-dual-gauge'), svgBefore);
    assert.equal(svgBefore.querySelector('[data-arc="5h"]').getAttribute('data-hovered'), 'true');
    assert.equal(svgBefore.querySelector('[data-arc="7d"]').getAttribute('data-hovered'), 'true');
    assert.equal(ctrl.topbar.shadow.querySelector('.agt-tb-tip').textContent, '5h 90% · Weekly 20%');

    // 5. Empty-home resilience & left-nav structural fallback
    paneToolbar.hidden = true;
    ctrl.refreshNow();
    assert.equal(ctrl.topbar.host.parentElement, rightShell);
    assert.equal(ctrl.topbar.host.nextSibling, staticRightCluster);
    assert.equal(ctrl.topbar.shadow.querySelector('.agt-topbar-group').getAttribute('data-placement'), 'right');

    rightShell.hidden = true;
    ctrl.refreshNow();
    ctrl.refreshNow(); // idempotent across repeated syncs
    assert.equal(ctrl.topbar.host.parentElement, titlebarHeader);
    assert.equal(ctrl.topbar.host.nextSibling, null);
    assert.equal(ctrl.topbar.shadow.querySelector('.agt-topbar-group').getAttribute('data-placement'), 'right');

    // When @container/titlebar itself is absent and only left nav exists, Tier 3 falls back to navCluster tail
    doc.body.removeChild(titlebarHeader);
    doc.body.appendChild(staticShell);
    ctrl.refreshNow();
    assert.equal(ctrl.topbar.host.parentElement, navCluster);
    assert.equal(searchBtn.nextSibling, ctrl.topbar.host);
    assert.equal(ctrl.topbar.shadow.querySelector('.agt-topbar-group').getAttribute('data-placement'), 'left');
  } finally {
    ctrl.dispose();
  }
});

test('context popover renders on-demand two-column rich hover cards into single .agt-tip while keeping Remaining/Cache rows tooltip-free', async () => {
  const { win, doc } = createFakeDom();
  const comp = composerBar.createComposerBar({ doc, win, theme: 'dark' });
  doc.body.appendChild(comp.host);

  try {
    comp.updateContext({
      isEstimated: false,
      breakdownSource: 'host',
      breakdownAvailable: true,
      exactPromptTokens: 10000,
      remainingTokens: 502000,
      remainingPercent: 98.0,
      promptSplit: { cacheReadTokens: 9000, inputTokens: 1000, cacheHitRate: 0.9 },
      waterline: { usedTokens: 10000, contextLimit: 512000, ratio: 10000 / 512000, percent: 2, level: 'green' },
      categories: [
        {
          key: 'system_prompt',
          label: 'System Prompt',
          tokens: 3800,
          percent: 38.0,
          windowPercent: 0.7,
          detail: {
            countLabel: '9 sections',
            isEstimated: false,
            items: [
              { label: 'artifacts', tokens: 1329 },
              { label: 'slash_commands', tokens: 613 },
              { label: 'identity', tokens: 99 }
            ],
            moreCount: 6,
            moreLabel: '+6 more',
            moreTokens: 1759
          }
        },
        {
          key: 'skills',
          label: 'Skills',
          tokens: 3845,
          percent: 38.5,
          windowPercent: 0.8,
          detail: {
            countLabel: '25 loaded',
            isEstimated: true,
            items: [
              { label: 'docx', tokens: 410 },
              { label: 'planning-with-files-zh', tokens: 380 },
              { label: 'antigravity-guide', tokens: 290 },
              { label: 'agy-customizations', tokens: 240 },
              { label: 'plugin', tokens: 220 },
              { label: 'swarm_pane', tokens: 195 }
            ],
            moreCount: 19,
            moreLabel: '+19 more (incl. guide)',
            moreTokens: 2110
          }
        },
        {
          key: 'memories',
          label: 'Memories',
          tokens: 2355,
          percent: 23.5,
          windowPercent: 0.5
        }
      ]
    });

    comp.openCard('context');
    const pop = comp.shadow.querySelector('.agt-popover');
    const tip = comp.shadow.querySelector('.agt-tip');
    pop._rect = { left: 120, top: 200, right: 428, bottom: 460, width: 308, height: 260 };

    // Zero hidden detail DOM nodes pre-rendered inside .agt-ctx-row
    assert.equal(pop.querySelector('.agt-tip-row'), null);

    // Remaining, Cached Prompt, New Input, and unstructured Memories have no tooltip attributes
    const memRow = pop.querySelector('[data-cat="memories"]');
    assert.equal(memRow.getAttribute('data-ctx-tip'), null);
    assert.equal(memRow.getAttribute('data-tip'), null);
    for (const row of pop.querySelectorAll('.agt-ctx-sublist .agt-ctx-row')) {
      assert.equal(row.getAttribute('data-ctx-tip'), null);
      assert.equal(row.getAttribute('data-tip'), null);
    }

    // Hovering Skills opens compact 2-column card beside popover with est., ≈410, and +19 more (incl. guide)
    const skillsRow = pop.querySelector('[data-ctx-tip="skills"]');
    assert.ok(skillsRow);
    skillsRow._rect = { left: 132, top: 268, right: 416, bottom: 288, width: 284, height: 20 };
    comp.shadow.dispatchEvent({ type: 'pointerover', target: skillsRow });
    await new Promise((r) => setTimeout(r, 200));

    assert.equal(tip.hidden, false);
    assert.equal(tip.getAttribute('data-open'), 'true');
    assert.equal(tip.getAttribute('data-rich'), 'true');
    assert.equal(tip.style.left, '436px'); // 428 + 8px side placement
    assert.ok(tip.innerHTML.includes('Skills'));
    assert.ok(tip.innerHTML.includes('· 25 loaded'));
    assert.ok(tip.innerHTML.includes('<span class="agt-tip-est">est.</span>'));
    assert.ok(tip.innerHTML.includes('≈410'));
    assert.ok(tip.innerHTML.includes('+19 more (incl. guide)'));
    assert.ok(tip.innerHTML.includes('≈2.1K'));

    // Warm handoff to System Prompt switches immediately to exact numbers (<1K integer 613/99, >=1K 1.3K, no est.)
    const sysRow = pop.querySelector('[data-ctx-tip="system_prompt"]');
    sysRow._rect = { left: 132, top: 244, right: 416, bottom: 264, width: 284, height: 20 };
    comp.shadow.dispatchEvent({ type: 'pointerout', target: skillsRow, relatedTarget: sysRow });
    comp.shadow.dispatchEvent({ type: 'pointerover', target: sysRow });

    assert.equal(tip.hidden, false);
    assert.ok(tip.innerHTML.includes('· 9 sections'));
    assert.equal(tip.innerHTML.includes('est.'), false);
    assert.ok(tip.innerHTML.includes('>1.3K<'));
    assert.ok(tip.innerHTML.includes('>613<'));
    assert.ok(tip.innerHTML.includes('>99<'));
    assert.ok(tip.innerHTML.includes('+6 more'));

    // Pointerout clears innerHTML and hides tooltip
    comp.shadow.dispatchEvent({ type: 'pointerout', target: sysRow, relatedTarget: pop });
    assert.equal(tip.hidden, true);
    assert.equal(tip.innerHTML, '');

    // Composer trigger buttons use full capsule pill border-radius matching Antigravity composer controls
    assert.match(styles.COMPOSER_CSS, /\.agt-trigger\s*\{[^}]*border-radius:\s*999px;/s);

    // Host typography alignment: dynamic --font-weight-* ramp (normal on .agt-trigger), inherited smoothing & ligatures, and --app-font-scale sizing
    assert.match(styles.SHARED_CSS, /--agt-fw-normal:\s*var\(--font-weight-normal,\s*400\);/);
    assert.match(styles.SHARED_CSS, /--agt-fw-medium:\s*var\(--font-weight-medium,\s*500\);/);
    assert.match(styles.SHARED_CSS, /--agt-fw-semibold:\s*var\(--font-weight-semibold,\s*600\);/);
    assert.match(styles.SHARED_CSS, /--agt-fw-bold:\s*var\(--font-weight-bold,\s*700\);/);
    assert.match(styles.SHARED_CSS, /--agt-font-scale:\s*var\(--app-font-scale,\s*1\);/);
    assert.match(styles.SHARED_CSS, /--agt-fs-11:\s*var\(--text-xs,\s*calc\(11px\s*\*\s*var\(--agt-font-scale\)\)\);/);
    assert.match(styles.SHARED_CSS, /--agt-fs-12:\s*var\(--text-sm,\s*calc\(12px\s*\*\s*var\(--agt-font-scale\)\)\);/);
    assert.match(styles.SHARED_CSS, /font-variant-ligatures:\s*inherit;/);
    assert.match(styles.SHARED_CSS, /-webkit-font-smoothing:\s*inherit;/);
    assert.equal(styles.SHARED_CSS.includes('-webkit-font-smoothing: antialiased'), false);
    assert.match(styles.COMPOSER_CSS, /\.agt-trigger\s*\{[^}]*font-size:\s*var\(--agt-fs-12\);[^}]*font-weight:\s*var\(--agt-fw-normal\);/s);
    const allCss = styles.SHARED_CSS + styles.COMPOSER_CSS + styles.TOPBAR_CSS + styles.SUBAGENT_BADGE_CSS;
    assert.equal(/font-weight:\s*[4567]00\b/.test(allCss), false);
    assert.equal(/font-size:\s*\d+px\b/.test(allCss), false);
  } finally {
    comp.dispose();
  }
});

test('side-question (/btw) v2 lifecycle: side-question-tab-* DOM ownership, icon-only empty triggers (never 0.0% / 0.0K), and automatic ~1s metric population without manual click', async () => {
  const mainId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const btwId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const { win, doc } = createFakeDom(`https://127.0.0.1:43000/c/${mainId}`);
  doc.body.children = [];

  const titlebar = doc.createElement('div');
  titlebar.setAttribute('data-testid', 'titlebar-more-actions');
  const titlebarWrap = doc.createElement('div');
  titlebarWrap.className = 'flex items-center';
  titlebarWrap.appendChild(titlebar);
  doc.body.appendChild(titlebarWrap);

  const workspace = doc.createElement('main');
  doc.body.appendChild(workspace);

  // Main conversation pane
  const mainPane = doc.createElement('section');
  mainPane.setAttribute('data-testid', 'conversation-view');
  mainPane.setAttribute('data-cascade-id', mainId);
  const mainBox = doc.createElement('div');
  mainBox.setAttribute('data-testid', 'agent-input-box');
  mainBox.className = 'surface-composer-card';
  const mainFooter = doc.createElement('div');
  mainFooter.className = 'agy-composer-footer flex items-center justify-between';
  mainFooter._rect = { left: 20, top: 700, right: 620, bottom: 730, width: 600, height: 30 };
  const mainLeft = doc.createElement('div');
  mainLeft.className = 'flex flex-1 items-center gap-1';
  mainLeft._rect = { left: 20, top: 700, right: 540, bottom: 730, width: 520, height: 30 };
  const mainTrigger = doc.createElement('button');
  mainTrigger.setAttribute('data-testid', 'model-selector-trigger');
  mainTrigger.setAttribute('data-context-window', '1M');
  mainTrigger.textContent = 'Gemini 4 Neon High';
  mainTrigger._rect = { left: 52, top: 702, right: 202, bottom: 728, width: 150, height: 26 };
  const mainInput = doc.createElement('div');
  mainBox.appendChild(mainInput);
  const mainRight = doc.createElement('div');
  mainRight.className = 'flex items-center gap-1';
  mainRight._rect = { left: 550, top: 702, right: 620, bottom: 728, width: 70, height: 26 };
  mainLeft.appendChild(mainTrigger);
  mainFooter.appendChild(mainLeft);
  mainFooter.appendChild(mainRight);
  mainBox.appendChild(mainFooter);
  mainPane.appendChild(mainBox);
  workspace.appendChild(mainPane);

  // Aux side panel wrapper matching Antigravity 2.0 Wvd + sideQuestionView
  const auxWrap = doc.createElement('div');
  auxWrap.setAttribute('data-aux-pane-open', 'false');
  auxWrap.setAttribute('data-side-panel-open', 'false');
  workspace.appendChild(auxWrap);

  let btwReady = false;
  const sessionCallsByConv = new Map();
  const fakeApi = {
    getQuota: async () => ({ ok: true, data: { summaryRings: {}, pools: [], profile: {} } }),
    getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
    getSession: async ({ conversationId }) => {
      sessionCallsByConv.set(conversationId, (sessionCallsByConv.get(conversationId) || 0) + 1);
      if (conversationId === mainId) {
        return {
          ok: true,
          data: {
            totalTokens: 320000,
            totalCost: { costUsd: 1.4, priced: true, hasUnpriced: false },
            main: {
              conversationId: mainId,
              turns: 4,
              steps: 12,
              isRunning: false,
              totalTokens: 320000,
              outputSpeedTps: 84,
              latestSpeedTps: 84,
              currentContextTokens: 210000,
              waterline: { usedTokens: 210000, contextLimit: 1000000, ratio: 0.21, percent: 21.0, level: 'green' },
              compaction: { compacted: false, count: 0 },
              primaryModel: { displayName: 'Gemini 4 Neon' },
              cost: { costUsd: 1.4, priced: true }
            },
            subagentSummary: { totalCount: 0, runningCount: 0, hasRunning: false, items: [] }
          }
        };
      }
      if (conversationId === btwId) {
        if (!btwReady) {
          // Initial /btw snapshot right after submission before first LLM call finishes: 0 tokens + known 1M contextLimit
          return {
            ok: true,
            data: {
              totalTokens: 0,
              totalCost: { costUsd: 0, priced: true, hasUnpriced: false },
              main: {
                conversationId: btwId,
                turns: 5,
                steps: 0,
                isRunning: false,
                totalTokens: 0,
                outputSpeedTps: null,
                latestSpeedTps: null,
                currentContextTokens: 0,
                waterline: { usedTokens: 0, contextLimit: 1000000, ratio: 0, percent: 0, level: 'green' },
                compaction: { compacted: false, count: 0 },
                primaryModel: { displayName: 'Gemini 4 Neon' },
                cost: { costUsd: 0, priced: true }
              },
              subagentSummary: { totalCount: 0, runningCount: 0, hasRunning: false, items: [] }
            }
          };
        }
        return {
          ok: true,
          data: {
            totalTokens: 218500,
            totalCost: { costUsd: 0.48, priced: true, hasUnpriced: false },
            main: {
              conversationId: btwId,
              turns: 5,
              steps: 1,
              isRunning: false,
              totalTokens: 218500,
              outputSpeedTps: 106,
              latestSpeedTps: 106,
              currentContextTokens: 215000,
              waterline: { usedTokens: 215000, contextLimit: 1000000, ratio: 0.215, percent: 21.5, level: 'green' },
              compaction: { compacted: false, count: 0 },
              primaryModel: { displayName: 'Gemini 4 Neon' },
              cost: { costUsd: 0.48, priced: true }
            },
            subagentSummary: { totalCount: 0, runningCount: 0, hasRunning: false, items: [] }
          }
        };
      }
      return { ok: false };
    },
    getContext: async () => ({ ok: false }),
    getUsage: async () => ({ ok: false })
  };

  const ctrl = mount.mountController({ win, doc, api: fakeApi });
  try {
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(ctrl.composer.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '21.0%');
    assert.equal(ctrl.composer.shadow.querySelector('[data-slot="session-val"]').textContent, '84 t/s');

    // 1. Open draft /btw tab (side-question-tab-content + sideQuestion__draft__<mainId> + l5 fallback cascadeId = mainId)
    auxWrap.setAttribute('data-aux-pane-open', 'true');
    auxWrap.setAttribute('data-side-panel-open', 'true');
    auxWrap.setAttribute('data-pane-unfocused', '');
    const tabContent = doc.createElement('div');
    tabContent.setAttribute('data-testid', 'side-question-tab-content');
    tabContent.setAttribute('data-quotable-fallback-cascade-id', mainId);
    const innerCol = doc.createElement('div');
    const sqConv = doc.createElement('div');
    sqConv.setAttribute('data-testid', 'side-question-tab-conversation');
    const sqEmpty = doc.createElement('div');
    sqEmpty.setAttribute('data-testid', 'side-question-tab-empty');
    sqConv.appendChild(sqEmpty);
    const sqComposerWrap = doc.createElement('div');
    sqComposerWrap.setAttribute('data-testid', 'side-question-tab-composer');
    sqComposerWrap.setAttribute('data-side-panel-composer', '');
    const btwBox = doc.createElement('div');
    btwBox.setAttribute('data-testid', 'agent-input-box');
    btwBox.className = 'surface-composer-card';
    const btwFooter = doc.createElement('div');
    btwFooter.className = 'agy-composer-footer flex items-center justify-between';
    btwFooter._rect = { left: 660, top: 700, right: 1260, bottom: 730, width: 600, height: 30 };
    const btwLeft = doc.createElement('div');
    btwLeft.className = 'flex flex-1 items-center gap-1';
    const btwTrigger = doc.createElement('button');
    btwTrigger.setAttribute('data-testid', 'model-selector-trigger');
    btwTrigger.setAttribute('data-context-window', '1M');
    btwTrigger.textContent = 'Gemini 4 Neon High';
    btwTrigger._rect = { left: 696, top: 702, right: 846, bottom: 728, width: 150, height: 26 };
    // Simulate real Ydd + l5 fiber where Ydd has sideQuestion__draft__<mainId> & isSideQuestion:false, while l5 above has cascadeId:mainId
    btwTrigger['__reactFiber$v2'] = {
      stateNode: btwTrigger,
      memoizedProps: {},
      return: {
        stateNode: null,
        memoizedProps: { conversationId: `sideQuestion__draft__${mainId}`, fallbackConversationId: mainId, isSideQuestion: false },
        return: {
          stateNode: null,
          memoizedProps: { value: { cascadeContext: { cascadeId: mainId } } },
          return: { stateNode: tabContent, memoizedProps: {}, return: null }
        }
      }
    };
    const btwRight = doc.createElement('div');
    btwRight.className = 'flex items-center gap-1';
    btwRight._rect = { left: 1190, top: 702, right: 1260, bottom: 728, width: 70, height: 26 };
    btwLeft.appendChild(btwTrigger);
    btwFooter.appendChild(btwLeft);
    btwFooter.appendChild(btwRight);
    btwBox.appendChild(btwFooter);
    sqComposerWrap.appendChild(btwBox);
    innerCol.appendChild(sqConv);
    innerCol.appendChild(sqComposerWrap);
    tabContent.appendChild(innerCol);
    auxWrap.appendChild(tabContent);

    // User submits "/btw ..." via Enter in main composer (no URL change!)
    doc.dispatchEvent({ type: 'keydown', key: 'Enter', shiftKey: false, altKey: false, isComposing: false, target: mainInput });
    await new Promise((r) => setTimeout(r, 25));

    const btwComp = Array.from(ctrl.composers.values()).find((c) => c !== ctrl.composer);
    assert.ok(btwComp, 'mounts HUD bar inside side-question-tab-composer immediately on Enter');
    assert.equal(btwComp.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '');
    assert.equal(btwComp.shadow.querySelector('[data-slot="session-val"]').textContent, '');

    // 2. Host creates btwId ~200ms later (picked up by post-prompt burst without any URL change or user click);
    // first getSession returns 0 tokens + 1M contextLimit while /btw LLM call is in flight -> MUST stay empty icon-only (NEVER "0.0%" or "0.0K"!)
    sqConv.children = [];
    sqConv.setAttribute('data-cascade-id', btwId);
    await new Promise((r) => setTimeout(r, 550));
    assert.ok((sessionCallsByConv.get(btwId) || 0) >= 1, 'post-prompt burst resolves btwId from side-question-tab-conversation');
    assert.equal(btwComp.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '');
    assert.equal(btwComp.shadow.querySelector('[data-slot="session-val"]').textContent, '');
    assert.equal(btwComp.shadow.querySelector('[data-trigger="context"]').getAttribute('data-empty'), 'true');
    assert.equal(btwComp.shadow.querySelector('[data-trigger="session"]').getAttribute('data-empty'), 'true');
    // Main composer remains completely unaffected
    assert.equal(ctrl.composer.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '21.0%');
    assert.equal(ctrl.composer.shadow.querySelector('[data-slot="session-val"]').textContent, '84 t/s');

    // 3. /btw LLM call completes; even though aux pane is unfocused and user clicks NOTHING, fast retry populates real metrics automatically (~1s)
    btwReady = true;
    await new Promise((r) => setTimeout(r, 1150));
    assert.equal(btwComp.shadow.querySelector('[data-slot="ctx-pct"]').textContent, '21.5%');
    assert.equal(btwComp.shadow.querySelector('[data-slot="session-val"]').textContent, '106 t/s');
    assert.equal(btwComp.shadow.querySelector('[data-trigger="context"]').getAttribute('data-empty'), 'false');
    assert.equal(btwComp.shadow.querySelector('[data-trigger="session"]').getAttribute('data-empty'), 'false');
  } finally {
    ctrl.dispose();
  }
});

test('hardening: themeObserver excludes noisy style attribute and uiKit.setHtml routes through Trusted Types policy when present', () => {
  const { win, doc } = createFakeDom();
  const observedConfigs = [];
  class RecordingObserver {
    constructor(cb) {
      this.cb = cb;
    }
    observe(target, opts) {
      observedConfigs.push({ target, opts });
    }
    disconnect() {}
  }
  win.MutationObserver = RecordingObserver;

  const ctrl = mount.mountController({
    win,
    doc,
    api: {
      getQuota: async () => ({ ok: false }),
      getTodayUsage: async () => ({ ok: false }),
      getSession: async () => ({ ok: false }),
      getContext: async () => ({ ok: false }),
      getUsage: async () => ({ ok: false })
    }
  });
  try {
    const attrFilters = observedConfigs
      .map((c) => c.opts?.attributeFilter)
      .filter(Array.isArray);
    assert.ok(attrFilters.length >= 1, 'themeObserver observes host root element(s)');
    for (const filter of attrFilters) {
      assert.equal(filter.includes('style'), false, 'must not observe high-frequency inline style mutations');
      assert.equal(filter.includes('class'), true);
      assert.equal(filter.includes('data-agy-font'), true);
    }
  } finally {
    ctrl.dispose();
  }

  // Trusted Types sink verification
  const prevTT = globalThis.trustedTypes;
  let policyCalls = 0;
  try {
    globalThis.trustedTypes = {
      createPolicy(name, rules) {
        assert.equal(name, 'agy-pitot#html');
        return {
          createHTML(s) {
            policyCalls++;
            return { __trusted: rules.createHTML(s), toString: () => s };
          }
        };
      }
    };
    delete require.cache[require.resolve('../src/renderer/ui-kit')];
    const freshUiKit = require('../src/renderer/ui-kit');
    const dummy = { innerHTML: '' };
    freshUiKit.setHtml(dummy, '<span>ok</span>');
    assert.equal(policyCalls, 1);
    assert.equal(String(dummy.innerHTML), '<span>ok</span>');
  } finally {
    if (prevTT === undefined) delete globalThis.trustedTypes;
    else globalThis.trustedTypes = prevTT;
    delete require.cache[require.resolve('../src/renderer/ui-kit')];
  }
});

test('tooltips: overflowing single-line tooltips auto-promote to wrapped multiline card and stay clamped within popover bounds', async () => {
  const uiKit = require('../src/renderer/ui-kit');
  const { win, doc } = createFakeDom();
  const bar = composerBar.createComposerBar({ doc, win });

  try {
    bar.updateSession({
      totalTokens: 120000,
      totalCost: { priced: true, costUsd: 0.25 },
      main: {
        turns: 2,
        steps: 5,
        inputTokens: 20000,
        outputTokens: 2000,
        cacheReadTokens: 98000,
        totalTokens: 120000,
        cacheHitRate: 0.83,
        outputSpeedTps: 115,
        latestSpeedTps: 120,
        peakSpeedTps: 140,
        e2eSpeedTps: 98,
        lastCallTimestampMs: Date.now() - 30000,
        waterline: { usedTokens: 118000, contextLimit: 512000, ratio: 0.23, percent: 23, level: 'green' },
        primaryModel: { displayName: 'Gemini 4 Neon' },
        cost: { priced: true, costUsd: 0.25 }
      },
      subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
    });

    bar.openCard('session');
    const pop = bar.shadow.querySelector('.agt-popover');
    pop._rect = { left: 400, top: 360, right: 696, bottom: 700, width: 296, height: 340 };
    const cacheSlot = pop.querySelector('[data-slot="cache-win"]');
    assert.ok(cacheSlot);
    cacheSlot._rect = { left: 625, top: 470, right: 683, bottom: 486, width: 58, height: 16 };

    // 1a. Cache Window uses concise single-line capsule (data-multiline="false") clamped inside Session popover
    bar.shadow.dispatchEvent({ type: 'pointerover', target: cacheSlot });
    await new Promise((r) => setTimeout(r, 210));
    const tip = bar.shadow.querySelector('.agt-tip');
    assert.equal(tip.getAttribute('data-open'), 'true');
    assert.equal(tip.getAttribute('data-multiline'), 'false');
    assert.equal(tip.textContent, '5m local cache window (est., not TTL)');

    // 1b. Genuinely overflowing tooltip inside 296px Session popover still auto-promotes to multiline & clamps bounds
    cacheSlot.setAttribute('data-tip', '5m local cache window since last call (est., not server TTL)');
    bar.shadow.dispatchEvent({ type: 'pointerout', target: cacheSlot });
    bar.shadow.dispatchEvent({ type: 'pointerover', target: cacheSlot });
    assert.equal(tip.getAttribute('data-open'), 'true');
    assert.equal(tip.getAttribute('data-multiline'), 'true');
    assert.equal(tip.style.maxWidth, '268px');
    const tipLeft = parseInt(tip.style.left, 10);
    assert.ok(tipLeft >= 408 && tipLeft + 268 <= 688, `expected tooltip clamped inside Session card, got left=${tipLeft}`);

    // 2. Real pixel scrollWidth > clientWidth overflow also upgrades short-char wide-glyph strings to multiline AFTER showPopover()
    let popoverShownBeforeMeasure = false;
    const customTip = doc.createElement('div');
    doc.body.appendChild(customTip);
    customTip.showPopover = () => {
      popoverShownBeforeMeasure = true;
      customTip.clientWidth = 200;
      customTip.scrollWidth = 245;
    };
    const anchor = doc.createElement('span');
    anchor._rect = { left: 300, top: 200, right: 360, bottom: 220, width: 60, height: 20 };
    uiKit.showAnchoredTooltip(customTip, anchor, 'Wide glyph label', win, { maxEstWidth: 200 });
    assert.equal(popoverShownBeforeMeasure, true);
    assert.equal(customTip.getAttribute('data-multiline'), 'true');

    uiKit.hideTooltipEl(customTip);
    assert.equal(customTip.getAttribute('data-multiline'), 'false');
    assert.equal(customTip.style.maxWidth, '');
  } finally {
    bar.dispose();
  }
});

test('topbar: popover position stays pixel-invariant across :active scale(0.94) click open, settle, and tab clicks', () => {
  const { win, doc } = createFakeDom();
  win.innerWidth = 1280;
  let activeTransform = 'matrix(0.94, 0, 0, 0.94, 0, 0)';
  const origGetComputedStyle = win.getComputedStyle;
  win.getComputedStyle = (el) => {
    const base = origGetComputedStyle ? origGetComputedStyle(el) : {};
    if (el?.getAttribute?.('data-trigger') === 'telemetry') {
      return { ...base, transform: activeTransform };
    }
    return base;
  };

  const bar = topbarBar.createTopbarBar({ doc, win });
  doc.body.appendChild(bar.host);

  try {
    const groupEl = bar.shadow.querySelector('.agt-topbar-group');
    const trig = bar.shadow.querySelector('[data-trigger="telemetry"]');
    const pop = bar.shadow.querySelector('.agt-popover');

    // Unscaled rest geometry: trigger [1115.59, 7, 1174, 33] (58.41 x 26) inside 28px group [1115.59, 6, 1174, 34]
    groupEl._rect = { left: 1115.59, top: 6, right: 1174, bottom: 34, width: 58.41, height: 28 };
    trig.offsetWidth = 58;
    trig.offsetHeight = 26;

    // 1. At moment of click release, :active scale(0.94) shrinks trigger bounding box inward around center (1144.795, 20)
    trig._rect = { left: 1117.34, top: 7.78, right: 1172.25, bottom: 32.22, width: 54.91, height: 24.44 };
    trig.dispatchEvent({ type: 'click' });
    assert.equal(bar.getOpenPanel(), 'quota');
    assert.equal(pop.style.left, '786px');
    assert.equal(pop.style.top, '39px');

    // 2. After 100ms :active transition settles back to transform: none, liveness/quota reposition & Usage tab click keep 0px delta
    activeTransform = 'none';
    trig._rect = { left: 1115.59, top: 7, right: 1174, bottom: 33, width: 58.41, height: 26 };
    bar.reposition();
    assert.equal(pop.style.left, '786px');
    assert.equal(pop.style.top, '39px');

    bar.shadow.querySelector('[data-tab="usage"]').dispatchEvent({ type: 'click' });
    assert.equal(bar.getOpenPanel(), 'usage');
    assert.equal(pop.style.left, '786px');
    assert.equal(pop.style.top, '39px');

    // 3. Standalone getUnscaledRect also recovers unscaled bounds via CSS matrix or offsetWidth/offsetHeight fallback
    activeTransform = 'scale(0.94)';
    trig._rect = { left: 1117.34, top: 7.78, right: 1172.25, bottom: 32.22, width: 54.91, height: 24.44 };
    const unscaledViaCss = uiKit.getUnscaledRect(trig, win);
    assert.equal(Math.round(unscaledViaCss.right), 1174);
    assert.equal(Math.round(unscaledViaCss.bottom), 33);

    const unscaledViaOffset = uiKit.getUnscaledRect(trig, null);
    assert.equal(Math.round(unscaledViaOffset.right - 388), 786);
    assert.equal(Math.round(unscaledViaOffset.bottom + 6), 39);
  } finally {
    bar.dispose();
  }
});

test('topbar: trigger tooltip locks to native 28px titlebar button slot, stays side="bottom" even when top > 48px, and uses compact-tooltip metrics', () => {
  const { win, doc } = createFakeDom();
  win.innerWidth = 1280;
  win.innerHeight = 820;
  win.devicePixelRatio = 2;

  const row = doc.createElement('div');
  const nativeOverviewBtn = doc.createElement('button');
  // Simulate Linux titlebar below a tall header (y = 54..82 for 28px native h-7 button; 26px pill is y = 55..81)
  nativeOverviewBtn._rect = { left: 1182, top: 54, right: 1210, bottom: 82, width: 28, height: 28 };
  doc.body.appendChild(row);

  const bar = topbarBar.createTopbarBar({ doc, win });
  row.appendChild(bar.host);
  row.appendChild(nativeOverviewBtn);

  try {
    const groupEl = bar.shadow.querySelector('.agt-topbar-group');
    const trig = bar.shadow.querySelector('[data-trigger="telemetry"]');
    const tip = bar.shadow.querySelector('.agt-tb-tip');

    groupEl._rect = { left: 1116, top: 54, right: 1174, bottom: 82, width: 58, height: 28 };
    trig._rect = { left: 1116, top: 55, right: 1174, bottom: 81, width: 58, height: 26 };
    tip._rect = { left: 0, top: 0, right: 138, bottom: 27, width: 138, height: 27 };

    bar.updateQuota({
      summaryRings: {
        window5h: { percent: 97, remainingFraction: 0.97 },
        window7d: { percent: 96, remainingFraction: 0.96 }
      }
    });

    trig.dispatchEvent({ type: 'pointerenter', target: trig });
    assert.equal(tip.getAttribute('data-open'), 'true');
    assert.equal(tip.getAttribute('data-native-tb'), 'true');
    // Exact match to native button bottom (82) + sideOffset (6) = 88px (NOT 81 + 6 = 87px, and never flipped above despite top=55 > 48!)
    assert.equal(tip.style.top, '88px');
    assert.equal(tip.style.bottom, 'auto');

    // Inside open popover, inner [data-tip] clears data-native-tb so popover tooltips retain normal rules
    bar.openPanel('quota');
    const refreshBtn = bar.shadow.querySelector('[data-action="refresh-quota"]');
    refreshBtn._rect = { left: 1130, top: 140, right: 1152, bottom: 162, width: 22, height: 22 };
    bar.shadow.querySelector('.agt-popover').dispatchEvent({ type: 'pointerover', target: refreshBtn });
    assert.equal(tip.getAttribute('data-native-tb'), null);

    assert.match(styles.TOPBAR_CSS, /\.agt-tb-tip\[data-native-tb="true"\]\s*\{[^}]*padding:\s*4px\s+8px;[^}]*line-height:\s*1\.4;/s);
  } finally {
    bar.dispose();
  }
});

test('session & subagent 3-column token strip: consistent hover tooltips and em-dash empty sub-note placeholders', () => {
  const { win, doc } = createFakeDom();
  const comp = composerBar.createComposerBar({ doc, win });

  try {
    // 1. Session with Last hit + Thinking, but 0 surges / 0 cold starts / 0 cache writes -> Input renders "—" + uncached tooltip, Cache has tooltip
    comp.updateSession({
      totalTokens: 769900,
      totalCost: { priced: true, costUsd: 0.71, hasUnpriced: false },
      main: {
        turns: 1,
        steps: 8,
        totalTokens: 769900,
        cacheReadTokens: 591900,
        inputTokens: 170300,
        outputTokens: 7600,
        thinkingOutputTokens: 3700,
        cacheWriteTokens: 0,
        cacheHitRate: 591900 / (591900 + 170300),
        lastTurnCacheHitRate: 0.976,
        cacheMissSurges: 0,
        switchColdStarts: 0,
        outputSpeedTps: 60,
        latestSpeedTps: 51,
        avgTtftMs: 6200,
        p50TtftMs: 6000,
        modelTimeMs: 109000,
        toolTimeMs: 8000,
        waterline: { usedTokens: 762200, contextLimit: 1000000, ratio: 0.7622, percent: 76, level: 'orange' },
        primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (high)' },
        cost: { priced: true, costUsd: 0.71 }
      },
      subagentSummary: {
        runningCount: 0,
        totalCount: 1,
        hasRunning: false,
        badgeText: '1',
        subagentTokens: 120000,
        subagentCostUsd: 0.08,
        subagentHasUnpriced: false,
        items: [
          {
            conversationId: 'sub-no-subnotes',
            title: 'Zero Subnote Verifier',
            status: 'Done',
            modelDisplayName: 'Gemini 4 Flash',
            modelDisplayNameWithEffort: 'Gemini 4 Flash (low)',
            turns: 1,
            steps: 3,
            totalTokens: 120000,
            currentContextTokens: 118000,
            cacheReadTokens: 0,
            inputTokens: 118000,
            outputTokens: 2000,
            thinkingOutputTokens: 0,
            cacheWriteTokens: 0,
            cacheHitRate: null,
            lastTurnCacheHitRate: null,
            cacheMissSurges: 0,
            switchColdStarts: 0,
            waterline: { usedTokens: 118000, contextLimit: 512000, ratio: 118000 / 512000, percent: 23, level: 'green' },
            cost: { priced: true, costUsd: 0.08 }
          }
        ]
      }
    });

    comp.openCard('session');
    const pop = comp.shadow.querySelector('.agt-popover');
    const cols = pop.querySelectorAll('.agt-tok-col');
    assert.equal(cols.length, 3);

    // All 3 token columns & all 3 bottom performance tiles carry non-empty single-line capsule data-tip attributes
    assert.match(cols[0].getAttribute('data-tip'), /Cache hit: 77\.7% · Last: 97\.6%/);
    assert.match(cols[1].getAttribute('data-tip'), /Uncached: 170\.3K \(22\.3%\) · No surges/);
    assert.match(cols[2].getAttribute('data-tip'), /Thinking output: 3\.7K \(49%\)/);

    const triCells = pop.querySelectorAll('.agt-tri-cell');
    assert.equal(triCells.length, 3);
    const tipEl = comp.shadow.querySelector('.agt-tip');
    for (const metricEl of [...cols, ...triCells]) {
      const tipText = metricEl.getAttribute('data-tip');
      assert.ok(tipText && !tipText.includes('\n'));
      uiKit.showAnchoredTooltip(tipEl, metricEl, tipText, win, {
        maxEstWidth: 268,
        containerEl: pop
      });
      assert.equal(tipEl.getAttribute('data-multiline'), 'false');
    }
    uiKit.hideTooltipEl(tipEl);

    const subs = pop.querySelectorAll('.agt-tok-sub');
    assert.equal(subs.length, 3);
    assert.equal(subs[0].getAttribute('data-empty'), null);
    assert.equal(subs[1].getAttribute('data-empty'), 'true');
    assert.equal(subs[2].getAttribute('data-empty'), null);
    const subTexts = Array.from(pop.innerHTML.matchAll(/<div class="agt-tok-sub[^>]*>([^<]*)<\/div>/g), (m) => m[1]);
    assert.deepEqual(subTexts, ['Last 97.6%', '—', 'Thinking 3.7K']);

    // 2. Subagent inline expansion with all 3 secondary metrics absent -> all 3 render "—" + single-line capsule data-tip
    comp.openCard('subagents');
    const subBtn = pop.querySelector('[data-subagent-id="sub-no-subnotes"]');
    subBtn.dispatchEvent({ type: 'click', target: subBtn });

    const subCols = pop.querySelectorAll('.agt-sub-details .agt-tok-col');
    assert.equal(subCols.length, 3);
    assert.equal(subCols[0].getAttribute('data-tip'), 'Cached: 0.0K · No cache hits');
    assert.equal(subCols[1].getAttribute('data-tip'), 'Uncached: 118.0K (100.0%) · No surges');
    assert.equal(subCols[2].getAttribute('data-tip'), 'Output: 2.0K · No thinking');
    const subTriCells = pop.querySelectorAll('.agt-sub-details .agt-tri-cell');
    for (const metricEl of [...subCols, ...subTriCells]) {
      const tipText = metricEl.getAttribute('data-tip');
      assert.ok(tipText && !tipText.includes('\n'));
      uiKit.showAnchoredTooltip(tipEl, metricEl, tipText, win, {
        maxEstWidth: 320,
        containerEl: pop
      });
      assert.equal(tipEl.getAttribute('data-multiline'), 'false');
    }
    uiKit.hideTooltipEl(tipEl);

    const subNotes = pop.querySelectorAll('.agt-sub-details .agt-tok-sub');
    assert.equal(subNotes.length, 3);
    for (const note of subNotes) {
      assert.equal(note.getAttribute('data-empty'), 'true');
    }
    const subNoteTexts = Array.from(
      pop.innerHTML.matchAll(/<div class="agt-tok-sub[^>]*>([^<]*)<\/div>/g),
      (m) => m[1]
    );
    assert.deepEqual(subNoteTexts, ['—', '—', '—']);
  } finally {
    comp.dispose();
  }
});

test('dom-anchors: extractModelHint supports v2.36.0 data-model-label and locked aria-label formats', () => {
  const domAnchors = require('../src/renderer/dom-anchors');
  const mkTrigger = ({ dataModelLabel = '', ariaLabel = '', text = '' } = {}) => ({
    getAttribute: (name) => {
      if (name === 'data-model-label') return dataModelLabel || null;
      if (name === 'aria-label') return ariaLabel || null;
      return null;
    },
    textContent: text
  });
  assert.equal(
    domAnchors.extractModelHint(
      mkTrigger({
        dataModelLabel: 'Gemini 4 Neon High · 1M',
        ariaLabel: 'Select model, current: Gemini 4 Neon High · 1M'
      })
    ),
    'Gemini 4 Neon High'
  );
  assert.equal(
    domAnchors.extractModelHint(
      mkTrigger({
        ariaLabel: 'Model: Orchestrator Gemini 4 Carbon Medium · 1M. Ctrl+M'
      })
    ),
    'Orchestrator Gemini 4 Carbon Medium'
  );
  assert.equal(
    domAnchors.extractModelHint(
      mkTrigger({
        ariaLabel: 'Select model, current: Claude Sonnet 5.5 High. Quota notice'
      })
    ),
    'Claude Sonnet 5.5 High'
  );
});

test('composer-cards: Subagents popup promotes Running subagents to the top in stable relative order', () => {
  const { win, doc } = createFakeDom();
  const bar = composerBar.createComposerBar({ doc, win });
  try {
    bar.updateSession({
      main: {
        turns: 3,
        steps: 8,
        totalTokens: 120000,
        waterline: { usedTokens: 90000, contextLimit: 1000000, ratio: 0.09, percent: 9, level: 'green' },
        primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
        cost: { priced: true, costUsd: 0.3 }
      },
      totalTokens: 320000,
      totalCost: { priced: true, costUsd: 0.8, hasUnpriced: false },
      subagentSummary: {
        runningCount: 2,
        totalCount: 4,
        hasRunning: true,
        badgeText: '2/4',
        subagentTokens: 200000,
        subagentCostUsd: 0.5,
        items: [
          { conversationId: 'sub-done-1', title: 'Done Researcher', status: 'Done', modelDisplayName: 'Gemini 4 Flash', totalTokens: 50000, currentContextTokens: 40000, waterline: { usedTokens: 40000, contextLimit: 500000, ratio: 0.08, percent: 8, level: 'green' }, cost: { priced: true, costUsd: 0.1 } },
          { conversationId: 'sub-run-1', title: 'Active Builder', status: 'Running', modelDisplayName: 'Gemini 4 Neon', totalTokens: 60000, currentContextTokens: 50000, waterline: { usedTokens: 50000, contextLimit: 1000000, ratio: 0.05, percent: 5, level: 'green' }, cost: { priced: true, costUsd: 0.2 } },
          { conversationId: 'sub-err-1', title: 'Errored Probe', status: 'Error', modelDisplayName: 'Gemini 4 Flash', totalTokens: 30000, currentContextTokens: 25000, waterline: { usedTokens: 25000, contextLimit: 500000, ratio: 0.05, percent: 5, level: 'green' }, cost: { priced: true, costUsd: 0.05 } },
          { conversationId: 'sub-run-2', title: 'Active Verifier', status: 'Running', modelDisplayName: 'Gemini 4 Carbon', totalTokens: 60000, currentContextTokens: 48000, waterline: { usedTokens: 48000, contextLimit: 1000000, ratio: 0.048, percent: 5, level: 'green' }, cost: { priced: true, costUsd: 0.15 } }
        ]
      }
    });

    bar.openCard('subagents');
    const pop = bar.shadow.querySelector('.agt-popover');
    const idsInDomOrder = Array.from(
      pop.innerHTML.matchAll(/data-subagent-id="([^"]+)"/g),
      (m) => m[1]
    );
    assert.deepEqual(idsInDomOrder, ['sub-run-1', 'sub-run-2', 'sub-done-1', 'sub-err-1']);
  } finally {
    bar.dispose();
  }
});

test('v2.38.0 host takeover: native Context and quota indicator switch gates HUD and suppresses host duplicate', async () => {
  const { win, doc, rightCluster } = createFakeDom();
  let storageItems = {};
  const storageListeners = new Set();
  win.nativeStorage = {
    getItems: async () => ({ ...storageItems }),
    onChanged: (cb) => {
      storageListeners.add(cb);
      return () => storageListeners.delete(cb);
    }
  };

  // Host built-in indicator button inside rightCluster & Settings switch row
  const nativeBtn = doc.createElement('button');
  nativeBtn.setAttribute('data-testid', 'context-usage-indicator');
  rightCluster.appendChild(nativeBtn);

  const settingsRow = doc.createElement('div');
  settingsRow.id = 'contextUsageIndicatorEnabled';
  const settingsSwitch = doc.createElement('button');
  settingsSwitch.setAttribute('role', 'switch');
  settingsSwitch.setAttribute('aria-checked', 'false');
  settingsRow.appendChild(settingsSwitch);
  doc.body.appendChild(settingsRow);

  let quotaCalls = 0;
  let sessionCalls = 0;
  const ctrl = mount.mountController({
    win,
    doc,
    api: {
      ping: async () => ({ ok: true, hostVersion: '2.38.0', contextUsageIndicatorEnabled: null }),
      getQuota: async () => {
        quotaCalls++;
        return { ok: true, data: { pools: [], summaryRings: {} } };
      },
      getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
      getSession: async () => {
        sessionCalls++;
        return { ok: true, data: { main: { turns: 1, steps: 1, totalTokens: 1000, waterline: { usedTokens: 1000, contextLimit: 100000, ratio: 0.01, percent: 1, level: 'green' } }, totalTokens: 1000, subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, items: [] } } };
      }
    }
  });

  try {
    await new Promise((r) => setTimeout(r, 15));

    // 1. Override stylesheet hides native [data-testid="context-usage-indicator"], while Settings row stays intact
    const overrideStyle = doc.querySelector('#agy-pitot-host-overrides');
    assert.ok(overrideStyle);
    assert.ok(overrideStyle.textContent.includes('[data-testid="context-usage-indicator"]'));
    assert.equal(overrideStyle.textContent.includes('#contextUsageIndicatorEnabled'), false);

    // 2. While switch is OFF, HUD stays dormant (0 mounted composers/topbar) and isAlive() remains true
    assert.equal(ctrl.getState().enabled, false);
    assert.equal(ctrl.getState().paneCount, 0);
    assert.equal(ctrl.topbar.host.isConnected, false);
    assert.equal(ctrl.isAlive(), true);
    assert.equal(quotaCalls, 0);
    assert.equal(sessionCalls, 0);

    // 3. Toggling the built-in switch ON lets agy-pitot take over immediately
    storageItems = { contextUsageIndicatorEnabled: 'true' };
    settingsSwitch.setAttribute('aria-checked', 'true');
    for (const cb of storageListeners) cb({ contextUsageIndicatorEnabled: 'true' });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(ctrl.getState().enabled, true);
    assert.equal(ctrl.getState().paneCount, 1);
    assert.equal(ctrl.topbar.host.isConnected, true);
    assert.ok(quotaCalls >= 1);
    assert.ok(sessionCalls >= 1);

    // Open a popover, then toggle switch OFF -> closes popover, unmounts HUD cleanly, keeps isAlive() === true
    ctrl.composer.openCard('session');
    assert.equal(ctrl.getState().composerOpen, 'session');

    storageItems = { contextUsageIndicatorEnabled: 'false' };
    settingsSwitch.setAttribute('aria-checked', 'false');
    for (const cb of storageListeners) cb({ contextUsageIndicatorEnabled: 'false' });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(ctrl.getState().enabled, false);
    assert.equal(ctrl.getState().paneCount, 0);
    assert.equal(ctrl.getState().composerOpen, null);
    assert.equal(ctrl.topbar.host.isConnected, false);
    assert.equal(ctrl.isAlive(), true);
  } finally {
    ctrl.dispose();
  }
  assert.equal(doc.querySelector('#agy-pitot-host-overrides'), null);
  assert.equal(storageListeners.size, 0);
});

test('v2.38.0 split-pane titlebar: prefers global outer right cluster and skips unfocused [data-reveal-on-hover] toolbars', () => {
  const { win, doc } = createFakeDom();
  while (doc.body.firstChild) doc.body.removeChild(doc.body.firstChild);

  const splitWrap = doc.createElement('div');
  splitWrap.setAttribute('data-split-panes', 'true');

  const pane1 = doc.createElement('div');
  pane1.setAttribute('data-pane-id', 'pane-left');
  const tb1 = doc.createElement('div');
  tb1.setAttribute('data-testid', 'pane-titlebar-toolbar');
  tb1.setAttribute('data-reveal-on-hover', '');
  const more1 = doc.createElement('button');
  more1.setAttribute('data-testid', 'titlebar-more-actions');
  tb1.appendChild(more1);
  pane1.appendChild(tb1);

  const outerRight = doc.createElement('div');
  outerRight.className = 'flex items-center gap-1';
  const auxBtn = doc.createElement('button');
  auxBtn.setAttribute('data-testid', 'toggle-aux-sidebar');
  outerRight.appendChild(auxBtn);

  splitWrap.appendChild(pane1);
  splitWrap.appendChild(outerRight);
  doc.body.appendChild(splitWrap);

  const anchor = mount.findTopbarAnchor(doc, win);
  assert.equal(anchor.container, outerRight);
  assert.equal(anchor.beforeNode, auxBtn);
});

test('v2.38.0 subagent timeline badge: clears hover stop button overlay without overlapping model label', async () => {
  const { win, doc } = createFakeDom();

  // 1. Running PanelItemRow (g5) with .agy-hover-row + absolute .agy-hover-actions [data-testid="subagent-stop"]
  const runningRow = doc.createElement('div');
  runningRow.className = 'flex w-full items-center gap-2.5 group agy-hover-row relative px-2.5 py-2 min-w-0 flex-1';
  runningRow.setAttribute('data-testid', 'subagent-node');
  runningRow.setAttribute('data-cascade-id', 'aaaaaaaa-1111-4111-8111-111111111111');
  const runIcon = doc.createElement('span');
  runIcon.className = 'inline-flex size-5 shrink-0';
  const runLabel = doc.createElement('span');
  runLabel.className = 'agy-hover-label min-w-0 truncate flex-1';
  runLabel.textContent = 'Swarm Worker (reviewer)';
  const hoverActions = doc.createElement('div');
  hoverActions.className = 'can-hover:opacity-0 group-hover:opacity-100 agy-hover-actions absolute top-0 bottom-0 right-0 flex items-center gap-0.5 pr-2.5 pl-4 z-10';
  const stopBtn = doc.createElement('button');
  stopBtn.setAttribute('data-testid', 'subagent-stop');
  stopBtn.setAttribute('aria-label', 'Stop subagent');
  hoverActions.appendChild(stopBtn);
  runningRow.appendChild(runIcon);
  runningRow.appendChild(runLabel);
  runningRow.appendChild(hoverActions);
  doc.body.appendChild(runningRow);

  // 2. Completed PanelItemRow (g5) without hoverActions
  const idleRow = doc.createElement('button');
  idleRow.className = 'flex w-full items-center gap-2.5 group relative px-2.5 py-2 min-w-0 flex-1';
  idleRow.setAttribute('data-testid', 'subagent-node');
  idleRow.setAttribute('data-cascade-id', 'bbbbbbbb-2222-4222-8222-222222222222');
  const idleLabel = doc.createElement('span');
  idleLabel.className = 'agy-hover-label min-w-0 truncate flex-1';
  idleLabel.textContent = 'Swarm Worker (simplifier)';
  idleRow.appendChild(idleLabel);
  doc.body.appendChild(idleRow);

  // 3. Inline ml-auto trailing row (touch/mobile g5 variant)
  const inlineTrailRow = doc.createElement('div');
  inlineTrailRow.className = 'flex w-full items-center gap-1.5 group relative px-2';
  inlineTrailRow.setAttribute('data-testid', 'subagent-node');
  inlineTrailRow.setAttribute('data-cascade-id', 'cccccccc-3333-4333-8333-333333333333');
  const inlineLabel = doc.createElement('span');
  inlineLabel.className = 'agy-hover-label min-w-0 truncate flex-1';
  const inlineTrail = doc.createElement('div');
  inlineTrail.className = 'ml-auto shrink-0 flex items-center gap-1';
  const inlineStop = doc.createElement('button');
  inlineStop.setAttribute('data-testid', 'subagent-stop');
  inlineTrail.appendChild(inlineStop);
  inlineTrailRow.appendChild(inlineLabel);
  inlineTrailRow.appendChild(inlineTrail);
  doc.body.appendChild(inlineTrailRow);

  // 4. Legacy flex-col subagent-node (Zcd variant: header flex row + subtitle row)
  const legacyColRow = doc.createElement('div');
  legacyColRow.className = 'flex flex-col rounded-lg group relative px-2 py-1.5 w-full';
  legacyColRow.setAttribute('data-testid', 'subagent-node');
  legacyColRow.setAttribute('data-cascade-id', 'dddddddd-4444-4444-8444-444444444444');
  const legacyHeader = doc.createElement('div');
  legacyHeader.className = 'flex items-center justify-between w-full h-5 pr-1';
  const legacyLeft = doc.createElement('div');
  legacyLeft.className = 'flex items-center gap-1 min-w-0';
  const legacyRight = doc.createElement('div');
  legacyRight.className = 'flex items-center gap-1';
  legacyHeader.appendChild(legacyLeft);
  legacyHeader.appendChild(legacyRight);
  const legacySub = doc.createElement('div');
  legacySub.textContent = 'Working...';
  legacyColRow.appendChild(legacyHeader);
  legacyColRow.appendChild(legacySub);
  doc.body.appendChild(legacyColRow);

  const ctrl = mount.mountController({
    win,
    doc,
    api: {
      ping: async () => ({ ok: true, hostVersion: '2.38.0' }),
      getQuota: async () => ({ ok: true, data: { pools: [], summaryRings: {} } }),
      getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
      getSession: async () => ({
        ok: true,
        data: {
          main: {
            turns: 2,
            steps: 6,
            totalTokens: 100000,
            waterline: { usedTokens: 100000, contextLimit: 500000, ratio: 0.2, percent: 20, level: 'green' }
          },
          totalTokens: 500000,
          subagentSummary: {
            runningCount: 1,
            totalCount: 4,
            hasRunning: true,
            items: [
              { conversationId: 'aaaaaaaa-1111-4111-8111-111111111111', title: 'Swarm Worker (reviewer)', status: 'Running', shortModel: 'Neon', currentContextTokens: 245000, waterline: { usedTokens: 245000, contextLimit: 500000, ratio: 0.49, percent: 49, level: 'green' } },
              { conversationId: 'bbbbbbbb-2222-4222-8222-222222222222', title: 'Swarm Worker (simplifier)', status: 'Done', shortModel: 'Carbon', currentContextTokens: 215000, waterline: { usedTokens: 215000, contextLimit: 500000, ratio: 0.43, percent: 43, level: 'green' } },
              { conversationId: 'cccccccc-3333-4333-8333-333333333333', title: 'Mobile Worker', status: 'Running', shortModel: 'Flash', currentContextTokens: 50000, waterline: { usedTokens: 50000, contextLimit: 500000, ratio: 0.1, percent: 10, level: 'green' } },
              { conversationId: 'dddddddd-4444-4444-8444-444444444444', title: 'Legacy Worker', status: 'Running', shortModel: 'Neon', currentContextTokens: 150000, waterline: { usedTokens: 150000, contextLimit: 500000, ratio: 0.3, percent: 30, level: 'green' } }
            ]
          }
        }
      })
    }
  });

  try {
    await new Promise((r) => setTimeout(r, 20));

    // Host override stylesheet reserves hover clearance and disables redundant host label fade mask (0 :has)
    const overrideCss = doc.querySelector('#agy-pitot-host-overrides')?.textContent || '';
    assert.equal(overrideCss.includes(':has('), false);
    assert.ok(overrideCss.includes('[data-agy-pitot-tl-row="1"]:is(:hover,:focus-visible,:focus-within)>[data-agy-pitot-tl-badge="true"]'));
    assert.ok(overrideCss.includes('.agy-hover-actions~[data-agy-pitot-tl-badge="true"]'));
    assert.ok(overrideCss.includes('mask-image:none!important'));

    // 1. Running PanelItemRow: marked with action count "1", badge appended after .agy-hover-actions
    assert.equal(runningRow.getAttribute('data-agy-pitot-tl-row'), '1');
    const runBadge = runningRow.querySelector('[data-agy-pitot-tl-badge="true"]');
    assert.ok(runBadge);
    assert.equal(runningRow.lastElementChild, runBadge);
    assert.ok(runningRow.children.indexOf(hoverActions) < runningRow.children.indexOf(runBadge));
    assert.equal(runBadge.shadowRoot.querySelector('[data-slot="tl-model"]').textContent, 'Neon');

    // 2. Completed PanelItemRow: marked "0" so hover does not shift badge unnecessarily
    assert.equal(idleRow.getAttribute('data-agy-pitot-tl-row'), '0');
    const idleBadge = idleRow.querySelector('[data-agy-pitot-tl-badge="true"]');
    assert.ok(idleBadge);
    assert.equal(idleRow.lastElementChild, idleBadge);

    // 3. Inline ml-auto trailing row: badge inserted before trailing stop container in flex flow
    const inlineBadge = inlineTrailRow.querySelector('[data-agy-pitot-tl-badge="true"]');
    assert.ok(inlineBadge);
    assert.ok(inlineTrailRow.children.indexOf(inlineBadge) < inlineTrailRow.children.indexOf(inlineTrail));

    // 4. Legacy flex-col row: badge mounted inside header flex row before right action cluster (not stacked below)
    const legacyBadge = legacyHeader.querySelector('[data-agy-pitot-tl-badge="true"]');
    assert.ok(legacyBadge);
    assert.equal(legacyBadge.parentElement, legacyHeader);
    assert.ok(legacyHeader.children.indexOf(legacyBadge) < legacyHeader.children.indexOf(legacyRight));
    assert.equal(legacyBadge.style.marginRight, '4px');
  } finally {
    ctrl.dispose();
  }
  assert.equal(runningRow.hasAttribute('data-agy-pitot-tl-row'), false);
  assert.equal(idleRow.hasAttribute('data-agy-pitot-tl-row'), false);
});

test('v2.38.0 topbar native Gemini icon: keeps 5h/7d dual-arc gauge, syncs uri/darkUri by theme, and falls back on error', async () => {
  const { win, doc, modelTrigger } = createFakeDom();

  // Attach native v2.38.0 model-selector-icon inside composer's model-selector-trigger
  modelTrigger.setAttribute('data-model-label', 'Gemini 4 Neon Extra');
  const domIcon = doc.createElement('img');
  domIcon.setAttribute('data-icon', '');
  domIcon.setAttribute('data-testid', 'model-selector-icon');
  domIcon.setAttribute('src', 'data:image/svg+xml;base64,RE9NX0dFTUlOSQ==');
  modelTrigger.appendChild(domIcon);

  let resolveQuota;
  const quotaPromise = new Promise((r) => {
    resolveQuota = r;
  });

  const ctrl = mount.mountController({
    win,
    doc,
    api: {
      ping: async () => ({ ok: true, hostVersion: '2.38.0' }),
      getQuota: () => quotaPromise,
      getToday: async () => ({ ok: true, data: { totalTokens: 0 } }),
      getSession: async () => ({ ok: false })
    }
  });

  try {
    await new Promise((r) => setTimeout(r, 15));

    // 1. Resting state uses pure solid currentColor silhouette (zero grayscale shading), cross-fading to .agt-gem-native-color on hover
    assert.equal(styles.TOPBAR_CSS.includes('grayscale('), false);
    assert.ok(styles.TOPBAR_CSS.includes('.agt-gem-native-mono { background-color: currentColor;'));

    const stage0 = ctrl.topbar.shadow.querySelector('.agt-gauge-stage');
    assert.ok(stage0);
    assert.equal(stage0.getAttribute('data-has-native'), 'true');
    assert.equal(stage0.getAttribute('data-native-ready'), 'true');
    assert.ok(stage0.querySelector('[data-arc="5h"]'));
    assert.ok(stage0.querySelector('[data-arc="7d"]'));
    const monoMask0 = stage0.querySelector('.agt-gem-native-mono');
    assert.ok(monoMask0);
    assert.equal(monoMask0.tagName, 'SPAN');
    assert.ok((monoMask0.getAttribute('style') || '').includes('mask-image:url('));
    assert.equal(
      stage0.querySelector('.agt-gem-native-color')?.getAttribute('src'),
      'data:image/svg+xml;base64,RE9NX0dFTUlOSQ=='
    );

    // 2. Non-Gemini model trigger icon (e.g. Claude) is never mistaken for Gemini
    modelTrigger.setAttribute('data-model-label', 'Claude Sonnet 4.6');
    domIcon.setAttribute('src', 'data:image/svg+xml;base64,Q0xBVURFX0lDT04=');
    ctrl.refreshNow();
    assert.equal(
      ctrl.topbar.shadow.querySelector('.agt-gem-native-color')?.getAttribute('src'),
      'data:image/svg+xml;base64,RE9NX0dFTUlOSQ=='
    );

    // 3. Quota RPC delivers authoritative geminiIcon { uri, darkUri } -> Dark uses darkUri, Light uses uri
    resolveQuota({
      ok: true,
      data: {
        pools: [],
        geminiIcon: {
          uri: 'https://www.gstatic.com/antigravity/icons/gemini-light.svg',
          darkUri: 'https://www.gstatic.com/antigravity/icons/gemini-dark.svg'
        },
        summaryRings: {
          window5h: { remainingFraction: 0.82, percent: 82, poolTitle: 'Gemini Models' },
          window7d: { remainingFraction: 0.64, percent: 64, poolTitle: 'Gemini Models' }
        }
      }
    });
    await new Promise((r) => setTimeout(r, 15));

    const darkMonoSvg = ctrl.topbar.shadow.querySelector('.agt-gem-native-mono');
    assert.equal(darkMonoSvg?.tagName, 'SVG');
    assert.ok(darkMonoSvg?.querySelector('feFlood[flood-color="currentColor"]'));
    const darkImg = ctrl.topbar.shadow.querySelector('.agt-gem-native-color');
    assert.equal(darkImg?.getAttribute('src'), 'https://www.gstatic.com/antigravity/icons/gemini-dark.svg');
    // Remote HTTPS icon waits for load event before hiding fallback SVG
    assert.equal(ctrl.topbar.shadow.querySelector('.agt-gauge-stage')?.getAttribute('data-native-ready'), null);
    darkImg.dispatchEvent({ type: 'load' });
    assert.equal(ctrl.topbar.shadow.querySelector('.agt-gauge-stage')?.getAttribute('data-native-ready'), 'true');

    // Switch host theme to light -> prefers light uri
    doc.body.className = 'light';
    ctrl.topbar.setTheme('light');
    const lightImg = ctrl.topbar.shadow.querySelector('.agt-gem-native-color');
    assert.equal(lightImg?.getAttribute('src'), 'https://www.gstatic.com/antigravity/icons/gemini-light.svg');

    // 4. Error fallback: if light uri errors, falls back to darkUri -> if all remote + DOM candidates error, falls back to vector SVG
    lightImg.dispatchEvent({ type: 'error' });
    const fb1 = ctrl.topbar.shadow.querySelector('.agt-gem-native-color');
    assert.equal(fb1?.getAttribute('src'), 'https://www.gstatic.com/antigravity/icons/gemini-dark.svg');
    fb1.dispatchEvent({ type: 'error' });
    const fb2 = ctrl.topbar.shadow.querySelector('.agt-gem-native-color');
    assert.equal(fb2?.getAttribute('src'), 'data:image/svg+xml;base64,RE9NX0dFTUlOSQ==');
    fb2.dispatchEvent({ type: 'error' });
    assert.equal(ctrl.topbar.shadow.querySelector('.agt-gem-native-color'), null);
    assert.ok(ctrl.topbar.shadow.querySelector('svg[data-symbol="gemini"]'));
  } finally {
    ctrl.dispose();
  }
});

test('v2.40.0 drift: single-row window-controls-reserve titlebar anchors & Mode Preset model-selector labels', () => {
  const domAnchors = require('../src/renderer/dom-anchors');

  // 1. Mode Preset data-model-label formats (`<Mode> · <Model> [Effort] [· ]1M` and `Mode: <Mode>`)
  const mkTrigger = (dataModelLabel = '', ariaLabel = '') => ({
    getAttribute: (name) => (name === 'data-model-label' ? dataModelLabel || null : name === 'aria-label' ? ariaLabel || null : null),
    textContent: ''
  });
  assert.equal(
    domAnchors.extractModelHint(mkTrigger('Planning · Gemini 4 Neon (High) · 1M')),
    'Gemini 4 Neon (High)'
  );
  assert.equal(
    domAnchors.extractModelHint(mkTrigger('Fast · Gemini 4 Carbon 1M')),
    'Gemini 4 Carbon'
  );
  assert.equal(
    domAnchors.extractModelHint(mkTrigger('Mode: Fast · 1M')),
    null
  );
  assert.equal(
    domAnchors.extractModelHint(mkTrigger('', 'Select model, current: Deep · Claude Opus 5.5 (High) · 200K')),
    'Claude Opus 5.5 (High)'
  );

  // 2. Empty Home Screen: 0-height pane-titlebar-toolbar + 0x0 no-drag row inside visible @container/titlebar
  // must mount inside no-drag row (respecting padding-right reserve) rather than appending under window controls
  const { win, doc } = createFakeDom();
  while (doc.body.firstChild) doc.body.removeChild(doc.body.firstChild);

  const titlebar = doc.createElement('div');
  titlebar.className = 'flex w-full items-center justify-between @container/titlebar';
  titlebar._rect = { left: 0, top: 0, right: 1200, bottom: 40, width: 1200, height: 40 };

  const emptyTitle = doc.createElement('div');
  emptyTitle._rect = { left: 0, top: 20, right: 0, bottom: 20, width: 0, height: 0 };
  const paneToolbar = doc.createElement('div');
  paneToolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  paneToolbar.className = 'agy-layout-vars flex items-center justify-end shrink-0';
  paneToolbar.style.paddingRight = '108px';
  paneToolbar._rect = { left: 1092, top: 20, right: 1200, bottom: 20, width: 108, height: 0 };
  const innerNoDrag = doc.createElement('div');
  innerNoDrag.className = 'flex items-center gap-1';
  innerNoDrag._rect = { left: 1092, top: 20, right: 1092, bottom: 20, width: 0, height: 0 };
  paneToolbar.appendChild(innerNoDrag);
  titlebar.appendChild(emptyTitle);
  titlebar.appendChild(paneToolbar);

  const outerRightOverlay = doc.createElement('div');
  outerRightOverlay.className = 'absolute right-0 z-50 flex items-center shrink-0';
  outerRightOverlay._rect = { left: 1096, top: 0, right: 1200, bottom: 40, width: 104, height: 40 };
  const outerInnerCluster = doc.createElement('div');
  outerInnerCluster.className = 'relative flex items-center gap-1 bg-[var(--shell-canvas)]';
  outerInnerCluster._rect = { left: 1096, top: 20, right: 1096, bottom: 20, width: 0, height: 0 };
  const reserve = doc.createElement('div');
  reserve.setAttribute('data-testid', 'window-controls-reserve');
  reserve.setAttribute('aria-hidden', 'true');
  reserve._rect = { left: 1096, top: 0, right: 1200, bottom: 40, width: 104, height: 40 };
  outerRightOverlay.appendChild(outerInnerCluster);
  outerRightOverlay.appendChild(reserve);

  doc.body.appendChild(titlebar);
  doc.body.appendChild(outerRightOverlay);

  const homeAnchor = domAnchors.findTopbarAnchor(doc, win);
  assert.equal(homeAnchor.container, innerNoDrag);
  assert.equal(homeAnchor.beforeNode, null);
  assert.equal(homeAnchor.placement, 'right');

  // 3. Split-panes with window-controls-reserve + right-cluster-fade: stays inside outerInnerCluster, NOT outerRightOverlay
  const splitWrap = doc.createElement('div');
  splitWrap.setAttribute('data-split-panes', 'true');
  doc.body.appendChild(splitWrap);
  const fade = doc.createElement('div');
  fade.setAttribute('data-testid', 'right-cluster-fade');
  fade.setAttribute('aria-hidden', 'true');
  const auxBtn = doc.createElement('button');
  auxBtn.setAttribute('data-testid', 'toggle-aux-sidebar');
  auxBtn._rect = { left: 1064, top: 6, right: 1092, bottom: 34, width: 28, height: 28 };
  outerInnerCluster.appendChild(fade);
  outerInnerCluster.appendChild(auxBtn);
  outerInnerCluster._rect = { left: 1064, top: 6, right: 1092, bottom: 34, width: 28, height: 28 };

  const splitAnchor = domAnchors.findTopbarAnchor(doc, win);
  assert.equal(splitAnchor.container, outerInnerCluster);
  assert.equal(splitAnchor.beforeNode, auxBtn);
  assert.equal(splitAnchor.placement, 'right');

  // 4. Headerless CustomView (no @container/titlebar, 0 action buttons, window-controls-reserve present):
  // mounts inside outerInnerCluster to the left of window-controls-reserve
  doc.body.removeChild(splitWrap);
  doc.body.removeChild(titlebar);
  outerInnerCluster.removeChild(auxBtn);
  outerInnerCluster.removeChild(fade);
  outerInnerCluster._rect = { left: 1096, top: 20, right: 1096, bottom: 20, width: 0, height: 0 };

  const headerlessAnchor = domAnchors.findTopbarAnchor(doc, win);
  assert.equal(headerlessAnchor.container, outerInnerCluster);
  assert.equal(headerlessAnchor.beforeNode, null);
  assert.equal(headerlessAnchor.placement, 'right');
});
