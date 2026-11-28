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

  const mainTrack = document.getElementById('host-topbar-main-track');
  const auxTrack = document.getElementById('host-topbar-aux-track');
  const hoistedTabsEl = document.getElementById('host-hoisted-tabs');
  const rightShell = document.querySelector('.agy-topbar-right-shell');
  const paneToolbar = document.querySelector('[data-testid="pane-titlebar-toolbar"]');
  const staticRightCluster = document.getElementById('host-static-right-cluster');
  const openIdeBtn = document.querySelector('[data-testid="open-editor-single"]');
  const overviewBtn = document.querySelector('[data-testid="toggle-overview-panel"]');
  const terminalBtn = document.querySelector('[data-testid="toggle-bottom-terminal-panel"]');
  const maxPaneBtn = document.querySelector('[data-testid="toggle-maximize-pane"]');
  const auxToggleBtn = document.querySelector('[data-testid="toggle-aux-sidebar"]');
  const sidebarToggleBtn = document.querySelector('[data-testid="sidebar-toggle"]');
  const overviewFloat = document.getElementById('host-overview-float');
  const bottomTerminal = document.getElementById('host-bottom-terminal');

  function makeTabIconSvg(kind) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute(
      'd',
      kind === 'btw'
        ? 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'
        : 'M12 8V4H8M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z'
    );
    svg.appendChild(path);
    return svg;
  }

  function makePlusIconSvg() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p1.setAttribute('d', 'M12 5v14M5 12h14');
    svg.appendChild(p1);
    return svg;
  }

  function renderHoistedAuxTabs(showBtw, showSub) {
    if (!hoistedTabsEl) return;
    hoistedTabsEl.replaceChildren();
    const openSpecs = [];
    if (showBtw) openSpecs.push({ key: 'btw', label: 'Sliding-window TTL vs token bucket', closeAction: 'close-btw' });
    if (showSub) openSpecs.push({ key: 'sub', label: 'Gateway Architecture Verifier', closeAction: 'close-subagent' });
    hoistedTabsEl.hidden = openSpecs.length === 0;
    for (let i = 0; i < openSpecs.length; i++) {
      const spec = openSpecs[i];
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'agy-aux-tab';
      tab.setAttribute('data-active', String(i === 0));
      tab.setAttribute('data-tab-id', spec.key);
      tab.appendChild(makeTabIconSvg(spec.key));
      const lbl = document.createElement('span');
      lbl.className = 'agy-aux-tab-lbl';
      lbl.textContent = spec.label;
      tab.appendChild(lbl);
      const closeSpan = document.createElement('span');
      closeSpan.className = 'agy-aux-tab-close';
      closeSpan.setAttribute('data-hoisted-close', spec.key);
      closeSpan.textContent = '\u00d7';
      tab.appendChild(closeSpan);
      hoistedTabsEl.appendChild(tab);
    }
    if (openSpecs.length > 0) {
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'agy-aux-new-tab-btn';
      addBtn.setAttribute('data-testid', 'side-panel-new-tab-button');
      addBtn.setAttribute('aria-label', 'New tab');
      addBtn.setAttribute('data-host-tip', 'New Tab');
      addBtn.appendChild(makePlusIconSvg());
      hoistedTabsEl.appendChild(addBtn);
    }
  }

  function scrollTranscriptsToLatest() {
    for (const el of document.querySelectorAll('.agy-transcript')) {
      if (el.scrollHeight > el.clientHeight) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }

  function syncTopbarDom() {
    const sheetEl = document.getElementById('host-sheet');
    const mainPane = document.getElementById('main-pane');
    const ovPane = document.getElementById('overview-pane');
    const btwPane = document.getElementById('btw-pane');
    const subPane = document.getElementById('subagent-pane');

    const titleMenubar = document.getElementById('host-title-menubar');
    if (titleMenubar) titleMenubar.hidden = topbarMode === 'macos';
    if (rightShell) rightShell.hidden = topbarMode === 'left';
    if (staticRightCluster) staticRightCluster.hidden = topbarMode === 'left';
    if (paneToolbar) paneToolbar.hidden = topbarMode === 'empty' || topbarMode === 'left';
    if (openIdeBtn) openIdeBtn.hidden = !(topbarMode === 'macos' || topbarMode === 'full');
    if (terminalBtn) terminalBtn.hidden = topbarMode !== 'full';

    const showOv = Boolean(ovPane && !ovPane.hidden);
    const showBtw = !btwPane.hidden;
    const showSub = !subPane.hidden;
    const visibleAuxPanes = [ovPane, btwPane, subPane].filter((p) => p && !p.hidden);
    const auxCount = visibleAuxPanes.length;
    const auxOpen = auxCount > 0;
    if (!auxOpen) isAuxMaximized = false;

    for (let i = 0; i < visibleAuxPanes.length; i++) {
      visibleAuxPanes[i].toggleAttribute('data-join-right', i < visibleAuxPanes.length - 1);
    }

    const sidebarClosed = document.body.getAttribute('data-sidebar-collapsed') === 'true';
    if (sheetEl) {
      sheetEl.toggleAttribute('data-side-panel-docked', auxOpen && !isAuxMaximized);
      sheetEl.toggleAttribute('data-side-panel-maximized', auxOpen && isAuxMaximized);
      sheetEl.toggleAttribute('data-sidebar-closed', sidebarClosed);
    }

    mainPane.hidden = auxOpen && isAuxMaximized;
    if (mainTrack) mainTrack.hidden = auxOpen && isAuxMaximized;
    ovPane?.toggleAttribute('data-maximized', auxOpen && isAuxMaximized);
    btwPane.toggleAttribute('data-maximized', auxOpen && isAuxMaximized);
    subPane.toggleAttribute('data-maximized', auxOpen && isAuxMaximized);

    const activeTabId = showBtw ? 'btw' : showSub ? 'subagent' : 'newTab__empty';
    if (auxTrack) {
      auxTrack.setAttribute('data-has-aux', String(auxOpen));
      auxTrack.setAttribute('data-aux-count', String(auxCount));
      auxTrack.setAttribute('data-active-tab-id', activeTabId);
      auxTrack.toggleAttribute('data-aux-maximized', auxOpen && isAuxMaximized);
    }
    renderHoistedAuxTabs(showBtw, showSub);

    if (overviewBtn) {
      overviewBtn.setAttribute('aria-pressed', String(showOv));
      overviewBtn.toggleAttribute('data-active', showOv);
    }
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

  function applyMainPaneWidth(sliderVal) {
    const mainPane = document.getElementById('main-pane');
    const lbl = document.getElementById('ctl-width-lbl');
    const px = Number(sliderVal);
    if (!mainPane || !lbl) return;
    if (px >= 955) {
      mainPane.style.width = '';
      mainPane.removeAttribute('data-fixed-width');
      lbl.textContent = 'Auto';
    } else {
      mainPane.style.width = px + 'px';
      mainPane.setAttribute('data-fixed-width', 'true');
      lbl.textContent = px + 'px';
    }
  }

  function applyModelTriggerLabel(modelName, effortText) {
    const modelNameEl = document.getElementById('main-model-name');
    const modelEffortEl = document.getElementById('main-model-effort');
    const modelBtn = document.getElementById('main-model-trigger');
    if (!modelNameEl || !modelEffortEl || !modelBtn) return;
    modelNameEl.textContent = modelName;
    modelEffortEl.textContent = effortText ? ' ' + effortText : '';
    const full = effortText ? `${modelName} ${effortText}` : modelName;
    modelBtn.setAttribute('data-model-label', full);
    modelBtn.setAttribute('aria-label', `Select model, current: ${full}`);
  }

  function syncLowQuotaModelBadge() {
    const warnEl = document.getElementById('main-model-low-quota');
    if (!warnEl) return;
    const tier = dataApi.PLAN_PRESETS[currentPlan] || dataApi.PLAN_PRESETS.ultra20;
    warnEl.hidden = !(tier.ring5h && tier.ring5h.percent < 20);
  }

  function syncScenarioDom() {
    const ovPane = document.getElementById('overview-pane');
    const btwPane = document.getElementById('btw-pane');
    const subPane = document.getElementById('subagent-pane');
    const stopBtn = document.getElementById('main-stop-btn');
    const userMsgEl = document.getElementById('main-user-msg');
    const agentMsgEl = document.getElementById('main-agent-msg');
    const workerSubEl = document.getElementById('main-worker-sub');

    const showOv = currentScenario === 'overview';
    const showBtw = currentScenario === 'btw' || currentScenario === 'all-panes';
    const showSub = currentScenario === 'subagent' || currentScenario === 'all-panes';
    if (ovPane) ovPane.hidden = !showOv;
    btwPane.hidden = !showBtw;
    subPane.hidden = !showSub;
    if (stopBtn) stopBtn.hidden = currentScenario !== 'critical';
    isAuxMaximized = false;

    if (currentScenario === 'all-panes') {
      document.body.setAttribute('data-sidebar-collapsed', 'true');
      sidebarToggleBtn?.setAttribute('aria-expanded', 'false');
    }

    syncTopbarDom();
  requestAnimationFrame(scrollTranscriptsToLatest);
    syncLowQuotaModelBadge();

    if (currentScenario === 'orchestrator') {
      applyModelTriggerLabel('Orchestrator', 'Gemini 4 Neon Extra');
      userMsgEl.textContent = 'Coordinate multi-model Plan (Neon) + Exec (Carbon) gateway refactor.';
      agentMsgEl.textContent = 'Planner & Execution contexts tracked independently. Open Context to inspect dual role bars & Plan trend:';
      if (workerSubEl) workerSubEl.textContent = 'Swarm verifier · Checked 18 modules · Completed';
    } else if (currentScenario === 'post-compact') {
      applyModelTriggerLabel('Gemini 4 Neon', 'Extra');
      userMsgEl.textContent = 'Continue cache integration tests right after context compaction checkpoint.';
      agentMsgEl.textContent = 'Checkpoint completed (486.0K -> 31.4K). Context shows ≈31.4K heuristic estimate until next model call:';
      if (workerSubEl) workerSubEl.textContent = 'Checked 18 modules across src/auth/ and src/gateway/ · Completed';
    } else if (currentScenario === 'critical') {
      applyModelTriggerLabel('Gemini 4 Neon', 'Extra');
      userMsgEl.textContent = 'Run full-workspace route audit with live browser E2E subagent.';
      agentMsgEl.textContent = 'Context at 91.4% (red warning ring) with 1/3 subagents actively running:';
      if (workerSubEl) workerSubEl.textContent = 'Working · Auditing live gateway routes & headers…';
    } else {
      applyModelTriggerLabel('Gemini 4 Neon', 'Extra');
      userMsgEl.textContent = 'Refactor the auth token cache layer and verify rate-limiter retry behavior across gateway routes.';
      agentMsgEl.textContent = 'Token refresh coalescing and sliding-window rate limits are updated across the gateway pipeline:';
      if (workerSubEl) workerSubEl.textContent = 'Checked 18 modules across src/auth/ and src/gateway/ · Completed';
    }

    if (ctrl.composers) {
      for (const comp of ctrl.composers.values()) {
        comp.updateContext?.(null, { loading: false, error: null, reset: true });
      }
    }
    ctrl.composer?.updateContext?.(null, { loading: false, error: null, reset: true });
    ctrl.refreshNow();
    window.dispatchEvent(new Event('resize'));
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

  // Bottom Workbench Toolbar Controls
  document.getElementById('ctl-scenario').addEventListener('change', (e) => {
    currentScenario = e.target.value;
    syncScenarioDom();
  });

  document.getElementById('ctl-plan').addEventListener('change', (e) => {
    currentPlan = e.target.value;
    syncLowQuotaModelBadge();
    void refreshPlanTelemetry();
  });

  document.getElementById('ctl-theme').addEventListener('change', (e) => {
    const val = e.target.value;
    const isLight = val.startsWith('light');
    const accent =
      val === 'dark-onyx'
        ? 'onyx'
        : val === 'dark-violet'
          ? 'violet'
          : val === 'light-terracotta'
            ? 'terracotta'
            : 'default';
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
  requestAnimationFrame(scrollTranscriptsToLatest);
    ctrl.refreshNow();
  });

  document.getElementById('ctl-width').addEventListener('input', (e) => {
    applyMainPaneWidth(e.target.value);
    window.dispatchEvent(new Event('resize'));
  });

  // Thought disclosure, collapsible subagent tree, & changed-files review drawer
  const thoughtToggle = document.getElementById('main-thought-toggle');
  const thoughtBlock = document.getElementById('main-thought-block');
  const thoughtBody = document.getElementById('main-thought-body');
  thoughtToggle?.addEventListener('click', () => {
    const next = thoughtToggle.getAttribute('aria-expanded') !== 'true';
    thoughtToggle.setAttribute('aria-expanded', String(next));
    thoughtBlock?.setAttribute('data-expanded', String(next));
    if (thoughtBody) thoughtBody.hidden = !next;
  });

  const subTreeToggle = document.getElementById('main-subagent-tree-toggle');
  const subTreeEl = document.getElementById('main-subagent-tree');
  subTreeToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    const next = subTreeToggle.getAttribute('aria-expanded') !== 'true';
    subTreeToggle.setAttribute('aria-expanded', String(next));
    subTreeToggle.setAttribute('aria-label', next ? 'Collapse subagents' : 'Expand subagents');
    if (subTreeEl) subTreeEl.hidden = !next;
  });

  const stepStreamToggle = document.getElementById('main-step-stream-toggle');
  const stepStreamEl = document.getElementById('main-step-stream');
  const stepStreamBody = document.getElementById('main-step-stream-body');
  stepStreamToggle?.addEventListener('click', () => {
    const next = stepStreamToggle.getAttribute('aria-expanded') !== 'true';
    stepStreamToggle.setAttribute('aria-expanded', String(next));
    stepStreamEl?.setAttribute('data-expanded', String(next));
    if (stepStreamBody) stepStreamBody.hidden = !next;
  });

  const diffCard = document.getElementById('main-diff-card');
  const diffToggle = document.getElementById('main-diff-toggle');
  const diffDrawer = document.getElementById('main-diff-drawer');
  diffToggle?.addEventListener('click', () => {
    const next = diffCard?.getAttribute('data-expanded') !== 'true';
    diffCard?.setAttribute('data-expanded', String(next));
    if (diffDrawer) diffDrawer.hidden = !next;
  });

  function openOrToggleSubagentPane() {
    const ovPane = document.getElementById('overview-pane');
    const subPane = document.getElementById('subagent-pane');
    if (ovPane) ovPane.hidden = true;
    subPane.hidden = false;
    syncTopbarDom();
    requestAnimationFrame(scrollTranscriptsToLatest);
    ctrl.refreshNow();
    window.dispatchEvent(new Event('resize'));
  }

  document.getElementById('main-worker-card')?.addEventListener('click', openOrToggleSubagentPane);
  document.getElementById('main-subagent-callout')?.addEventListener('click', openOrToggleSubagentPane);

  // Overview Side Panel interactive cards, search filter, & item links
  const ovPaneEl = document.getElementById('overview-pane');
  const ovSearchInput = document.getElementById('ov-search-input');
  ovPaneEl?.addEventListener('click', (e) => {
    const subRow = e.target.closest('[data-ov-open-sub]');
    if (subRow) {
      openOrToggleSubagentPane();
      return;
    }
    const btwRow = e.target.closest('[data-ov-btw-title]');
    if (btwRow) {
      const title = btwRow.getAttribute('data-ov-btw-title');
      const nameEl = document.querySelector('[data-testid="side-question-tab-header-name"]');
      if (nameEl && title) nameEl.textContent = title;
      ovPaneEl.hidden = true;
      document.getElementById('btw-pane').hidden = false;
      syncTopbarDom();
      requestAnimationFrame(scrollTranscriptsToLatest);
      ctrl.refreshNow();
      window.dispatchEvent(new Event('resize'));
      return;
    }
    const actBtn = e.target.closest('[data-ov-action]');
    if (!actBtn) return;
    const act = actBtn.getAttribute('data-ov-action');
    if (act === 'btw') {
      ovPaneEl.hidden = true;
      document.getElementById('btw-pane').hidden = false;
      syncTopbarDom();
      ctrl.refreshNow();
      window.dispatchEvent(new Event('resize'));
    } else if (act === 'terminal') {
      if (bottomTerminal) bottomTerminal.hidden = !bottomTerminal.hidden;
    } else if (act === 'review') {
      diffCard?.setAttribute('data-expanded', 'true');
      if (diffDrawer) diffDrawer.hidden = false;
      diffCard?.scrollIntoView({ block: 'nearest' });
    }
  });

  ovSearchInput?.addEventListener('input', () => {
    const q = ovSearchInput.value.trim().toLowerCase();
    for (const row of ovPaneEl.querySelectorAll('.agy-ov-card-btn, .agy-ov-item-row, .agy-subagent-node')) {
      row.style.display = !q || row.textContent.toLowerCase().includes(q) ? '' : 'none';
    }
  });

  document.querySelector('[data-action="close-btw"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    document.getElementById('btw-pane').hidden = true;
    syncTopbarDom();
  requestAnimationFrame(scrollTranscriptsToLatest);
    ctrl.refreshNow();
    window.dispatchEvent(new Event('resize'));
  });

  hoistedTabsEl?.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-hoisted-close]');
    if (!closeBtn) return;
    e.stopPropagation();
    const key = closeBtn.getAttribute('data-hoisted-close');
    if (key === 'btw') document.getElementById('btw-pane').hidden = true;
    if (key === 'sub') document.getElementById('subagent-pane').hidden = true;
    syncTopbarDom();
  requestAnimationFrame(scrollTranscriptsToLatest);
    ctrl.refreshNow();
    window.dispatchEvent(new Event('resize'));
  });

  const subSidebarBtn = document.getElementById('subagent-sidebar-toggle');
  const subSidebarEl = document.getElementById('subagent-inner-sidebar');
  subSidebarBtn?.addEventListener('click', () => {
    const nextOpen = subSidebarEl.hidden;
    subSidebarEl.hidden = !nextOpen;
    subSidebarBtn.setAttribute('aria-pressed', String(nextOpen));
    window.dispatchEvent(new Event('resize'));
  });

  // Stateful Composer Input -> Voice Waveform vs Right-Arrow Send Button
  for (const editor of document.querySelectorAll('.agy-composer-editor')) {
    const card = editor.closest('.surface-composer-card');
    const sendBtn = card?.querySelector('.agy-send-btn');
    if (!sendBtn) continue;
    editor.addEventListener('input', () => {
      const hasText = editor.textContent.trim().length > 0;
      sendBtn.setAttribute('data-has-text', String(hasText));
      sendBtn.setAttribute('data-host-tip', hasText ? 'Send message|Enter' : 'Record Audio');
    });
  }

  // Interactive Model & Turbo Permissions Menus
  const modelMenu = document.getElementById('agy-model-menu');
  const mainModelBtn = document.getElementById('main-model-trigger');
  const permMenu = document.getElementById('agy-perm-menu');
  const mainPermBtn = document.getElementById('main-perm-trigger');
  const mainPermLbl = document.getElementById('main-perm-label');
  let selectedNeonEffort = 'Extra';

  function closeMenus() {
    if (modelMenu && !modelMenu.hidden) {
      modelMenu.hidden = true;
      mainModelBtn?.setAttribute('aria-expanded', 'false');
    }
    if (permMenu && !permMenu.hidden) {
      permMenu.hidden = true;
      mainPermBtn?.setAttribute('aria-expanded', 'false');
    }
  }

  mainModelBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = modelMenu.hidden;
    closeMenus();
    if (!willOpen) return;
    modelMenu.hidden = false;
    mainModelBtn.setAttribute('aria-expanded', 'true');
    const r = mainModelBtn.getBoundingClientRect();
    const mRect = modelMenu.getBoundingClientRect();
    modelMenu.style.left = Math.max(8, Math.round(r.left)) + 'px';
    modelMenu.style.top = Math.max(8, Math.round(r.top - mRect.height - 6)) + 'px';
  });

  mainPermBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = permMenu.hidden;
    closeMenus();
    if (!willOpen) return;
    permMenu.hidden = false;
    mainPermBtn.setAttribute('aria-expanded', 'true');
    const r = mainPermBtn.getBoundingClientRect();
    const mRect = permMenu.getBoundingClientRect();
    permMenu.style.left = Math.max(8, Math.round(r.right - mRect.width)) + 'px';
    permMenu.style.top = Math.max(8, Math.round(r.top - mRect.height - 6)) + 'px';
  });

  modelMenu?.addEventListener('click', (e) => {
    e.stopPropagation();
    const effortBtn = e.target.closest('[data-effort-btn]');
    if (effortBtn) {
      selectedNeonEffort = effortBtn.getAttribute('data-effort-btn');
      for (const b of modelMenu.querySelectorAll('[data-effort-btn]')) {
        b.setAttribute('data-active', String(b === effortBtn));
      }
      applyModelTriggerLabel('Gemini 4 Neon', selectedNeonEffort);
      ctrl.refreshNow();
      window.dispatchEvent(new Event('resize'));
      return;
    }
    const item = e.target.closest('[data-model-pick]');
    if (item) {
      const mName = item.getAttribute('data-model-pick');
      const mEffort = mName === 'Gemini 4 Neon' ? selectedNeonEffort : item.getAttribute('data-effort-pick');
      for (const it of modelMenu.querySelectorAll('[data-model-pick]')) {
        it.setAttribute('data-active', String(it === item));
      }
      applyModelTriggerLabel(mName, mEffort);
      closeMenus();
      ctrl.refreshNow();
      window.dispatchEvent(new Event('resize'));
    }
  });

  permMenu?.addEventListener('click', (e) => {
    e.stopPropagation();
    const item = e.target.closest('[data-perm-pick]');
    if (!item) return;
    const label = item.getAttribute('data-perm-pick');
    for (const it of permMenu.querySelectorAll('[data-perm-pick]')) {
      it.setAttribute('data-active', String(it === item));
    }
    if (mainPermLbl) mainPermLbl.textContent = label;
    closeMenus();
  });

  document.addEventListener('click', (e) => {
    if (
      !e.target.closest('#agy-model-menu') &&
      !e.target.closest('#main-model-trigger') &&
      !e.target.closest('#agy-perm-menu') &&
      !e.target.closest('#main-perm-trigger')
    ) {
      closeMenus();
    }
  });

  // Host Topbar & Sidebar Toggles
  auxToggleBtn?.addEventListener('click', () => {
    const ovPane = document.getElementById('overview-pane');
    const btwPane = document.getElementById('btw-pane');
    const subPane = document.getElementById('subagent-pane');
    const auxOpen = (ovPane && !ovPane.hidden) || !btwPane.hidden || !subPane.hidden;
    if (auxOpen) {
      if (ovPane) ovPane.hidden = true;
      btwPane.hidden = true;
      subPane.hidden = true;
    } else if (currentScenario === 'btw') {
      btwPane.hidden = false;
    } else if (currentScenario === 'subagent') {
      subPane.hidden = false;
    } else if (ovPane) {
      ovPane.hidden = false;
    }
    syncTopbarDom();
    requestAnimationFrame(scrollTranscriptsToLatest);
    ctrl.refreshNow();
    window.dispatchEvent(new Event('resize'));
  });

  maxPaneBtn?.addEventListener('click', () => {
    isAuxMaximized = !isAuxMaximized;
    syncTopbarDom();
    requestAnimationFrame(scrollTranscriptsToLatest);
    ctrl.refreshNow();
    window.dispatchEvent(new Event('resize'));
  });

  sidebarToggleBtn?.addEventListener('click', () => {
    const nextExpanded = sidebarToggleBtn.getAttribute('aria-expanded') !== 'true';
    sidebarToggleBtn.setAttribute('aria-expanded', String(nextExpanded));
    document.body.setAttribute('data-sidebar-collapsed', String(!nextExpanded));
    syncTopbarDom();
    window.dispatchEvent(new Event('resize'));
  });

  overviewBtn?.addEventListener('click', () => {
    const ovPane = document.getElementById('overview-pane');
    const btwPane = document.getElementById('btw-pane');
    const subPane = document.getElementById('subagent-pane');
    if (!ovPane) return;
    const willOpen = ovPane.hidden;
    ovPane.hidden = !willOpen;
    if (willOpen) {
      btwPane.hidden = true;
      subPane.hidden = true;
    }
    syncTopbarDom();
    requestAnimationFrame(scrollTranscriptsToLatest);
    ctrl.refreshNow();
    window.dispatchEvent(new Event('resize'));
  });

  terminalBtn?.addEventListener('click', () => {
    const next = terminalBtn.getAttribute('aria-pressed') !== 'true';
    terminalBtn.setAttribute('aria-pressed', String(next));
    terminalBtn.toggleAttribute('data-active', next);
    if (bottomTerminal) bottomTerminal.hidden = !next;
  });

  syncTopbarDom();
  requestAnimationFrame(scrollTranscriptsToLatest);

  // Native Antigravity Capsule Tooltip simulation on [data-host-tip] buttons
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
    const dpr = window.devicePixelRatio || 1;
    const roundDpr = (v) => Math.round(v * dpr) / dpr;
    const inTitlebar = Boolean(owner.closest('[class*="@container/titlebar"]'));
    const isBottomEnd =
      owner.id === 'host-open-ide' ||
      owner.id === 'host-terminal-toggle' ||
      owner.id === 'host-maximize-pane' ||
      owner.id === 'host-aux-toggle';
    const pad = inTitlebar ? 6 : 8;
    const desiredLeft = isBottomEnd ? rect.right - tipRect.width : rect.left + (rect.width - tipRect.width) / 2;
    const left = Math.max(pad, Math.min(vw - tipRect.width - pad, desiredLeft));
    hostTipEl.style.left = roundDpr(left) + 'px';
    if (!inTitlebar && rect.top > 48) {
      hostTipEl.style.top = 'auto';
      hostTipEl.style.bottom = roundDpr(Math.max(6, vh - rect.top + 6)) + 'px';
    } else {
      hostTipEl.style.bottom = 'auto';
      hostTipEl.style.top = roundDpr(Math.max(6, rect.bottom + 6)) + 'px';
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
