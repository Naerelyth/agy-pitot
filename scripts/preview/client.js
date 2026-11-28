'use strict';

/**
 * Browser-side interactive controller for the agy-pitot 1:1 Antigravity local preview workbench.
 */
(function () {
  const dataApi = window.__AgyPitotPreviewData;
  const CONV_IDS = dataApi.CONV_IDS;

  let currentScenario = 'normal';
  let currentPlan = 'ultra20';
  let topbarMode = 'linux';
  let isAuxMaximized = false;

  const mockApi = {
    async getQuota() {
      return { ok: true, data: dataApi.buildQuotaSnapshot(currentPlan) };
    },
    async getTodayUsage() {
      const q = dataApi.PLAN_PRESETS[currentPlan] || dataApi.PLAN_PRESETS.ultra20;
      return { ok: true, data: { totalTokens: q.todayTokens } };
    },
    async getToday() {
      const q = dataApi.PLAN_PRESETS[currentPlan] || dataApi.PLAN_PRESETS.ultra20;
      return { ok: true, data: { totalTokens: q.todayTokens } };
    },
    async getSession({ conversationId }) {
      const id = conversationId || CONV_IDS.MAIN;
      return { ok: true, data: dataApi.buildSessionSnapshot(id, currentScenario) };
    },
    async getContext({ conversationId }) {
      const id = conversationId || CONV_IDS.MAIN;
      return { ok: true, data: dataApi.buildContextBreakdown(id, currentScenario) };
    },
    async getUsage({ period = '7D', selectedDateKey = null } = {}) {
      const res = dataApi.buildUsageReport(currentPlan, { period, selectedDateKey });
      return { ok: true, profile: res.profile, data: res.data };
    }
  };

  window.history.replaceState(null, '', '/c/' + CONV_IDS.MAIN);
  const ctrl = window.__AgyPitotModules.mount.mountController({
    win: window,
    doc: document,
    api: mockApi
  });

  const leftRegion = document.querySelector('.agy-topbar-left-region');
  const leftNavWrap = document.getElementById('host-left-nav-wrap');
  const openIdeBtn = document.querySelector('[data-testid="open-editor-single"]');
  const overviewBtn = document.querySelector('[data-testid="toggle-overview-panel"]');
  const terminalBtn = document.querySelector('[data-testid="toggle-bottom-terminal-panel"]');
  const maxPaneBtn = document.querySelector('[data-testid="toggle-maximize-pane"]');
  const auxToggleBtn = document.querySelector('[data-testid="toggle-aux-sidebar"]');
  const sidebarToggleBtn = document.querySelector('[data-testid="sidebar-toggle"]');

  function syncTopbarDom() {
    const mainPane = document.getElementById('main-pane');
    const btwPane = document.getElementById('btw-pane');
    const subPane = document.getElementById('subagent-pane');

    if (topbarMode === 'right') {
      leftNavWrap.remove();
    } else if (!leftNavWrap.isConnected && leftRegion) {
      leftRegion.insertBefore(leftNavWrap, leftRegion.firstElementChild);
    }

    if (openIdeBtn) {
      openIdeBtn.hidden = !(topbarMode === 'macos' || topbarMode === 'full');
    }
    if (terminalBtn) {
      terminalBtn.hidden = topbarMode !== 'full';
    }

    const auxOpen = !btwPane.hidden || !subPane.hidden;
    if (!auxOpen) isAuxMaximized = false;

    mainPane.hidden = auxOpen && isAuxMaximized;
    btwPane.toggleAttribute('data-maximized', auxOpen && isAuxMaximized);
    subPane.toggleAttribute('data-maximized', auxOpen && isAuxMaximized);

    if (auxToggleBtn) {
      auxToggleBtn.setAttribute('aria-expanded', String(auxOpen));
      auxToggleBtn.toggleAttribute('data-active', auxOpen);
    }
    if (maxPaneBtn) {
      maxPaneBtn.hidden = !auxOpen;
      maxPaneBtn.setAttribute('aria-expanded', String(isAuxMaximized));
      maxPaneBtn.toggleAttribute('data-active', isAuxMaximized);
      maxPaneBtn.setAttribute('aria-label', isAuxMaximized ? 'Restore Pane' : 'Maximize Pane');
      maxPaneBtn.setAttribute('data-host-tip', isAuxMaximized ? 'Restore Pane' : 'Maximize Pane');
    }
  }

  function syncScenarioDom() {
    const btwPane = document.getElementById('btw-pane');
    const subPane = document.getElementById('subagent-pane');
    const modelNameEl = document.getElementById('main-model-name');
    const modelEffortEl = document.getElementById('main-model-effort');
    const modelBtn = document.getElementById('main-model-trigger');
    const userMsgEl = document.getElementById('main-user-msg');
    const agentMsgEl = document.getElementById('main-agent-msg');

    const showBtw = currentScenario === 'btw' || currentScenario === 'all-panes';
    const showSub = currentScenario === 'subagent' || currentScenario === 'all-panes';
    btwPane.hidden = !showBtw;
    subPane.hidden = !showSub;
    isAuxMaximized = false;
    syncTopbarDom();

    if (currentScenario === 'orchestrator') {
      modelNameEl.textContent = 'Orchestrator';
      modelEffortEl.textContent = '· Neon + Carbon';
      modelBtn.setAttribute('aria-label', 'Select model, current: Orchestrator · Gemini 4 Neon (XHigh)');
      userMsgEl.textContent = 'Coordinate multi-model Plan (Neon) + Exec (Carbon) implementation.';
      agentMsgEl.textContent = 'Planner & Execution contexts tracked independently. Open Context to inspect dual role bars & Plan trend.';
    } else if (currentScenario === 'post-compact') {
      modelNameEl.textContent = 'Gemini 4 Neon';
      modelEffortEl.textContent = '(XHigh)';
      modelBtn.setAttribute('aria-label', 'Select model, current: Gemini 4 Neon (XHigh)');
      userMsgEl.textContent = 'Continue right after context compaction checkpoint.';
      agentMsgEl.textContent = 'Checkpoint completed (486.0K -> 31.4K). Context shows ≈31.4K heuristic estimate until next model call.';
    } else if (currentScenario === 'critical') {
      modelNameEl.textContent = 'Gemini 4 Neon';
      modelEffortEl.textContent = '(XHigh)';
      modelBtn.setAttribute('aria-label', 'Select model, current: Gemini 4 Neon (XHigh)');
      userMsgEl.textContent = 'Run full-repo audit with live browser verification subagent.';
      agentMsgEl.textContent = 'Context at 91.4% (red warning ring) with 1/3 subagents actively running.';
    } else {
      modelNameEl.textContent = 'Gemini 4 Neon';
      modelEffortEl.textContent = '(XHigh)';
      modelBtn.setAttribute('aria-label', 'Select model, current: Gemini 4 Neon (XHigh)');
      userMsgEl.textContent = 'Inspect context breakdown, subagent lineage, and quota dual-arc telemetry.';
      agentMsgEl.textContent = 'All 8 prompt categories, prompt cache split, and subagent timelines are live. Click any HUD pill below or hover rows inside Context & Session popovers.';
    }

    // Clear cached context breakdowns across composers so scenario switches update open/next Context cards cleanly
    if (ctrl.composers) {
      for (const comp of ctrl.composers.values()) {
        comp.updateContext?.(null, { loading: false, error: null, reset: true });
      }
    }
    ctrl.composer?.updateContext?.(null, { loading: false, error: null, reset: true });
    ctrl.refreshNow();
    if (ctrl.composer?.getOpenCard?.() === 'context') {
      void mockApi.getContext({ conversationId: CONV_IDS.MAIN }).then((res) => {
        if (res?.ok) ctrl.composer.updateContext(res.data, { reset: true });
      });
    }
  }

  async function refreshPlanTelemetry() {
    const [qRes, tRes] = await Promise.all([mockApi.getQuota(), mockApi.getTodayUsage()]);
    if (qRes?.ok) ctrl.topbar?.updateQuota(qRes.data);
    if (tRes?.ok) ctrl.topbar?.updateToday(tRes.data);
    const st = ctrl.topbar?.getState?.();
    if (ctrl.topbar?.getOpenPanel?.() === 'usage' || st?.activeTab === 'usage') {
      const uRes = await mockApi.getUsage({
        period: st?.period || '7D',
        selectedDateKey: st?.selectedDateKey || null
      });
      if (uRes?.ok) ctrl.topbar?.updateUsage(uRes.data, { profile: uRes.profile });
    } else {
      const uRes = await mockApi.getUsage({ period: st?.period || '7D', selectedDateKey: null });
      if (uRes?.ok) ctrl.topbar?.updateUsage(null, { profile: uRes.profile });
    }
  }

  // Interactive controls
  document.getElementById('ctl-scenario').addEventListener('change', (e) => {
    currentScenario = e.target.value;
    syncScenarioDom();
  });

  document.getElementById('ctl-plan').addEventListener('change', (e) => {
    currentPlan = e.target.value;
    void refreshPlanTelemetry();
  });

  document.getElementById('ctl-theme').addEventListener('change', (e) => {
    const val = e.target.value;
    const isLight = val.startsWith('light');
    const accent = val === 'dark-violet' ? 'violet' : val === 'light-terracotta' ? 'terracotta' : 'default';
    document.documentElement.setAttribute('data-theme', isLight ? 'light' : 'dark');
    document.documentElement.setAttribute('data-accent', accent);
    document.body.classList.toggle('dark', !isLight);
    document.body.classList.toggle('light', isLight);
  });

  document.getElementById('ctl-font').addEventListener('change', (e) => {
    document.body.setAttribute('data-agy-font', e.target.value);
  });

  document.getElementById('ctl-scale').addEventListener('change', (e) => {
    document.documentElement.style.setProperty('--app-font-scale', e.target.value);
    document.body.setAttribute('data-preview-scale', e.target.value);
    window.dispatchEvent(new Event('resize'));
  });

  document.getElementById('ctl-topbar-pos').addEventListener('change', (e) => {
    topbarMode = e.target.value;
    syncTopbarDom();
    ctrl.refreshNow();
  });

  document.getElementById('ctl-width').addEventListener('input', (e) => {
    const px = Number(e.target.value);
    document.getElementById('main-pane').style.width = px + 'px';
    document.getElementById('ctl-width-lbl').textContent = px + 'px';
    window.dispatchEvent(new Event('resize'));
  });

  // Clicking subagent callout row toggles Subagent Dialog pane just like Antigravity
  document.getElementById('main-subagent-callout').addEventListener('click', () => {
    const subPane = document.getElementById('subagent-pane');
    subPane.hidden = !subPane.hidden;
    syncTopbarDom();
    ctrl.refreshNow();
  });

  document.querySelector('[data-action="close-btw"]').addEventListener('click', () => {
    document.getElementById('btw-pane').hidden = true;
    syncTopbarDom();
    ctrl.refreshNow();
  });

  document.querySelector('[data-action="close-subagent"]').addEventListener('click', () => {
    document.getElementById('subagent-pane').hidden = true;
    syncTopbarDom();
    ctrl.refreshNow();
  });

  // Interactive host topbar toggles matching Antigravity HeaderButtonIcon states
  auxToggleBtn?.addEventListener('click', () => {
    const btwPane = document.getElementById('btw-pane');
    const subPane = document.getElementById('subagent-pane');
    const auxOpen = !btwPane.hidden || !subPane.hidden;
    if (auxOpen) {
      btwPane.hidden = true;
      subPane.hidden = true;
    } else if (currentScenario === 'btw') {
      btwPane.hidden = false;
    } else {
      subPane.hidden = false;
    }
    syncTopbarDom();
    ctrl.refreshNow();
  });

  maxPaneBtn?.addEventListener('click', () => {
    isAuxMaximized = !isAuxMaximized;
    syncTopbarDom();
    ctrl.refreshNow();
    window.dispatchEvent(new Event('resize'));
  });

  sidebarToggleBtn?.addEventListener('click', () => {
    const next = sidebarToggleBtn.getAttribute('aria-expanded') !== 'true';
    sidebarToggleBtn.setAttribute('aria-expanded', String(next));
  });

  for (const toggleBtn of [overviewBtn, terminalBtn]) {
    toggleBtn?.addEventListener('click', () => {
      const next = toggleBtn.getAttribute('aria-pressed') !== 'true';
      toggleBtn.setAttribute('aria-pressed', String(next));
      toggleBtn.toggleAttribute('data-active', next);
    });
  }

  syncTopbarDom();

  // 1:1 Native Antigravity Capsule Tooltip simulation on [data-host-tip] buttons
  const hostTipEl = document.getElementById('agy-host-tip');
  let hostTipTimer = null;

  function hideHostTip() {
    if (hostTipTimer) {
      clearTimeout(hostTipTimer);
      hostTipTimer = null;
    }
    hostTipEl.hidden = true;
    hostTipEl.textContent = '';
  }

  function showHostTip(owner) {
    const raw = owner.getAttribute('data-host-tip');
    if (!raw) return;
    const parts = raw.split('|');
    hostTipEl.textContent = '';
    const mainSpan = document.createElement('span');
    mainSpan.textContent = parts[0];
    hostTipEl.appendChild(mainSpan);
    if (parts[1]) {
      const kbdSpan = document.createElement('span');
      kbdSpan.className = 'agy-host-tooltip-kbd';
      kbdSpan.textContent = parts[1];
      hostTipEl.appendChild(kbdSpan);
    }
    hostTipEl.hidden = false;
    const rect = owner.getBoundingClientRect();
    const tipRect = hostTipEl.getBoundingClientRect();
    const vw = window.innerWidth || 1200;
    const vh = window.innerHeight || 800;
    const left = Math.max(8, Math.min(vw - tipRect.width - 8, rect.left + (rect.width - tipRect.width) / 2));
    hostTipEl.style.left = Math.round(left) + 'px';
    if (rect.top > 48) {
      hostTipEl.style.top = 'auto';
      hostTipEl.style.bottom = Math.round(Math.max(6, vh - rect.top + 6)) + 'px';
    } else {
      hostTipEl.style.bottom = 'auto';
      hostTipEl.style.top = Math.round(Math.max(6, rect.bottom + 6)) + 'px';
    }
  }

  document.addEventListener('pointerover', (e) => {
    const owner = e.target?.closest?.('[data-host-tip]');
    if (!owner || owner.disabled) return;
    if (hostTipTimer) clearTimeout(hostTipTimer);
    hostTipTimer = setTimeout(() => showHostTip(owner), 180);
  });

  document.addEventListener('pointerout', (e) => {
    const owner = e.target?.closest?.('[data-host-tip]');
    if (!owner) return;
    if (!e.relatedTarget || !owner.contains(e.relatedTarget)) hideHostTip();
  });

  document.addEventListener('pointerdown', hideHostTip);
})();
