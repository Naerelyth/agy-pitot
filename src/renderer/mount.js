(function (root, factory) {
  const mod =
    typeof module === 'object' && module.exports
      ? {
          styles: require('./styles'),
          uiKit: require('./ui-kit'),
          composerBar: require('./composer-bar'),
          topbarBar: require('./topbar-bar'),
          domAnchors: require('./dom-anchors')
        }
      : {
          styles: root.__AgyPitotModules.styles,
          uiKit: root.__AgyPitotModules.uiKit,
          composerBar: root.__AgyPitotModules.composerBar,
          topbarBar: root.__AgyPitotModules.topbarBar,
          domAnchors: root.__AgyPitotModules.domAnchors
        };
  const api = factory(mod.styles, mod.uiKit, mod.composerBar, mod.topbarBar, mod.domAnchors);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.mount = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (styles, uiKit, composerBar, topbarBar, domAnchors) {
  'use strict';

  /**
   * Dual-zone DOM mounter for Antigravity 2.0.
   *
   * MIT Attribution: Split-pane URL UUID extraction and titlebar/model-selector
   * anchor conventions reference `antigravity-context-viewer`
   * (Copyright (c) 2026 Antigravity Context Viewer Contributors, MIT License).
   */

  const {
    UUID_RE,
    parseConversationIdsFromUrl,
    parseActiveConversationFromUrl,
    parseContextWindowHint,
    createHostIndicatorGate,
    computeComposerLayout,
    findComposerAnchors,
    resolvePaneConversationId,
    findTopbarAnchor
  } = domAnchors;

  const QUOTA_REFRESH_MS = 4 * 60 * 1000;
  const SESSION_ACTIVE_REFRESH_MS = 2500;
  const SESSION_IDLE_REFRESH_MS = 10 * 1000;
  const SESSION_UNFOCUSED_REFRESH_MS = 20 * 1000;
  const SESSION_TICK_MS = 2500;
  const LIVENESS_CHECK_MS = 2500;
  const STEP_QUOTA_COOLDOWN_MS = 30 * 1000;
  const SESSION_CACHE_MAX = 16;

  function mountController({ win = typeof window !== 'undefined' ? window : null, doc = document, api } = {}) {
    if (win?.__AgyPitot && typeof win.__AgyPitot.dispose === 'function') {
      try {
        win.__AgyPitot.dispose();
      } catch {}
    }

    let disposed = false;
    const paneEntries = new Map();
    const dormantComposer = {
      host: { style: { display: 'none' }, parentElement: null, nextSibling: null },
      getOpenCard: () => null,
      close: () => {},
      reposition: () => {},
      dispose: () => {}
    };

    const initialAnchors = findComposerAnchors(doc, win);
    const initialFocused = initialAnchors.find((a) => a.isFocused) || initialAnchors[0] || null;
    let activePaneKey = initialFocused?.key || null;
    let activeConversationId = initialFocused
      ? resolvePaneConversationId(
          initialFocused,
          win?.location?.href || '',
          Math.max(0, initialAnchors.indexOf(initialFocused)),
          initialAnchors.length
        )
      : parseActiveConversationFromUrl(win?.location?.href || '');
    let activeModelHint = null;
    let lastCheckedHref = win?.location?.href || '';
    let interactionSyncTimer = null;
    let interactionMicrotaskQueued = false;
    const burstTimers = new Set();
    let lastPromptActivityAtMs = 0;
    let resizeRafId = null;
    let resizeFallbackTimer = null;
    const sessionCache = new Map();
    const prefetchInFlight = new Set();
    const timelineBadges = new Map();
    const lastObservedStepsByConv = new Map();
    const lastObservedRunningByConv = new Map();
    let lastStepQuotaRefreshAtMs = 0;
    let lastFocusQuotaRefreshAtMs = 0;
    let isComposing = false;
    let isScrolling = false;
    let scrollTimer = null;
    let themeDeferredTimer = null;
    let themeState = styles.resolveHostThemeState(doc, win);
    let currentTheme = themeState.theme;
    let currentPalette = themeState.palette;
    let currentPaletteKey = themeState.paletteKey;

    let topbar = null;
    const indicatorGate = createHostIndicatorGate({
      win,
      doc,
      api,
      onChange: (nextEnabled) => {
        if (disposed) return;
        if (!nextEnabled) {
          teardownHudDom();
          return;
        }
        syncAll(null, { forceRefreshAll: true });
        void refreshQuota(false);
        void refreshToday();
      }
    });

    function teardownHudDom() {
      closeAllComposers(null);
      topbar?.close();
      for (const el of observedFooters) {
        try { footerResizeObserver?.unobserve?.(el); } catch {}
      }
      observedFooters.clear();
      for (const badge of timelineBadges.values()) badge.dispose();
      timelineBadges.clear();
      for (const entry of paneEntries.values()) {
        entry.disposed = true;
        clearEntryZeroRetry(entry);
        entry.composer.dispose();
      }
      paneEntries.clear();
      activePaneKey = null;
      topbar?.host?.remove?.();
    }

    function syncTimelineBadges() {
      if (disposed || typeof doc.querySelectorAll !== 'function') return;
      const itemsById = new Map();
      for (const entry of paneEntries.values()) {
        for (const it of entry.lastSessionData?.subagentSummary?.items || []) {
          if (it?.conversationId) itemsById.set(it.conversationId, it);
        }
      }
      for (const data of sessionCache.values()) {
        for (const it of data?.subagentSummary?.items || []) {
          if (it?.conversationId && !itemsById.has(it.conversationId)) {
            itemsById.set(it.conversationId, it);
          }
        }
      }

      if (itemsById.size === 0) {
        if (timelineBadges.size > 0) {
          for (const badge of timelineBadges.values()) badge.dispose();
          timelineBadges.clear();
        }
        return;
      }

      const nodes = Array.from(doc.querySelectorAll('[data-testid="subagent-node"][data-cascade-id]') || []);
      const activeNodes = new Set();
      for (const node of nodes) {
        const subId = (node.getAttribute?.('data-cascade-id') || '').trim();
        const item = subId ? itemsById.get(subId) : null;
        if (!item) continue;
        activeNodes.add(node);

        let badge = timelineBadges.get(node);
        if (!badge) {
          badge = composerBar.createSubagentTimelineBadge({
            doc,
            theme: currentTheme,
            palette: currentPalette
          });
          timelineBadges.set(node, badge);
        }
        badge.mountTo(node);
        badge.setTheme?.(currentTheme, currentPalette);
        badge.update(item);
      }

      for (const [nodeKey, badge] of timelineBadges.entries()) {
        if (!activeNodes.has(nodeKey) || !badge.host.isConnected) {
          badge.dispose();
          timelineBadges.delete(nodeKey);
        }
      }
    }

    function syncTheme() {
      const nextState = styles.resolveHostThemeState(doc, win);
      if (nextState.theme === currentTheme && nextState.paletteKey === currentPaletteKey) return false;
      currentTheme = nextState.theme;
      currentPalette = nextState.palette;
      currentPaletteKey = nextState.paletteKey;
      topbar?.setTheme?.(currentTheme, currentPalette);
      for (const entry of paneEntries.values()) entry.composer.setTheme?.(currentTheme, currentPalette);
      for (const badge of timelineBadges.values()) badge.setTheme?.(currentTheme, currentPalette);
      return true;
    }

    function isAnyPopoverOpen() {
      if (topbar?.getOpenPanel?.()) return true;
      for (const entry of paneEntries.values()) {
        if (entry.composer?.getOpenCard?.()) return true;
      }
      return false;
    }

    function canOpenSubagentConversation(conversationId) {
      if (!conversationId || typeof doc.querySelector !== 'function') return false;
      const node = doc.querySelector(`[data-testid="subagent-node"][data-cascade-id="${conversationId}"]`);
      return Boolean(node && typeof node.click === 'function');
    }

    function openSubagentConversation(conversationId) {
      if (!conversationId || typeof doc.querySelector !== 'function') return false;
      const node = doc.querySelector(`[data-testid="subagent-node"][data-cascade-id="${conversationId}"]`);
      if (!node || typeof node.click !== 'function') return false;
      closeAllComposers(null);
      try {
        node.scrollIntoView?.({ block: 'nearest' });
      } catch {}
      node.click();
      return true;
    }

    function closeAllComposers(exceptKey = null) {
      for (const entry of paneEntries.values()) {
        if (entry.key !== exceptKey) entry.composer.close();
      }
    }

    function clearEntryZeroRetry(entry) {
      if (entry?.zeroRetryTimer) {
        clearTimeout(entry.zeroRetryTimer);
        entry.zeroRetryTimer = null;
      }
    }

    function ensurePaneEntry(anchor) {
      const existing = paneEntries.get(anchor.key);
      if (existing) return { entry: existing, isNew: false };

      const entry = {
        key: anchor.key,
        composer: null,
        conversationId: null,
        contextLimitHint: anchor.contextLimitHint,
        modelHint: anchor.modelHint,
        isFocused: anchor.isFocused,
        isSubagentCard: anchor.isSubagentCard,
        lastAnchor: anchor,
        lastLayout: null,
        lastSessionData: null,
        lastRefreshedAtMs: 0,
        convAssignedAtMs: 0,
        lastPromptAtMs: 0,
        zeroMetricRetries: 0,
        zeroRetryTimer: null,
        sessionReqSeq: 0,
        contextReqSeq: 0,
        disposed: false
      };

      const composer = composerBar.createComposerBar({
        doc,
        win,
        hostId: null,
        theme: currentTheme,
        palette: currentPalette,
        onSelectSubagent: openSubagentConversation,
        canOpenSubagent: canOpenSubagentConversation,
        isAnyPopoverOpen,
        onOpenCard: () => {
          closeAllComposers(entry.key);
          topbar?.close();
          const hasZeroMetrics = !entry.lastSessionData || (entry.lastSessionData.totalTokens || 0) === 0;
          if (entry.conversationId && (hasZeroMetrics || Date.now() - entry.lastRefreshedAtMs > 4000)) {
            void refreshPaneSession(entry);
          }
        },
        onOpenContext: () => {
          const reqConvId = entry.conversationId;
          if (!reqConvId || !api?.getContext) return;
          const seq = ++entry.contextReqSeq;
          composer.updateContext(null, { loading: true, error: null, reset: true });
          void api
            .getContext({ conversationId: reqConvId, contextLimitHint: entry.contextLimitHint })
            .then((res) => {
              if (disposed || entry.disposed || reqConvId !== entry.conversationId || seq !== entry.contextReqSeq) return;
              if (res && res.ok) composer.updateContext(res.data, { loading: false, error: null });
              else composer.updateContext(null, { loading: false, error: res?.error || 'Unavailable' });
            })
            .catch((err) => {
              if (!disposed && !entry.disposed && reqConvId === entry.conversationId && seq === entry.contextReqSeq) {
                composer.updateContext(null, { loading: false, error: err?.message || 'Error' });
              }
            });
        }
      });

      composer.host.setAttribute('data-pane-key', anchor.key);
      entry.composer = composer;
      paneEntries.set(anchor.key, entry);
      return { entry, isNew: true };
    }

    function mountPaneEntryDom(entry, anchor) {
      if (!anchor) return;
      entry.lastAnchor = anchor;
      const comp = entry.composer;
      const hasSubagents = Boolean(
        !anchor.isSubagentCard && (entry.lastSessionData?.subagentSummary?.totalCount || 0) > 0
      );
      const hasModelPill = Boolean(anchor.isSubagentCard && entry.lastSessionData?.main);
      const canFallbackRow = Boolean(anchor.inputBox && anchor.inputBox.parentElement);

      const layout = computeComposerLayout({
        footerWidth: anchor.width,
        nativeLeftWidth: anchor.nativeLeftWidth,
        nativeRightWidth: anchor.nativeRightWidth,
        hasSubagents,
        hasModelPill,
        modelTruncated: anchor.modelTruncated,
        canFallbackRow,
        prevLayout: entry.lastLayout
      });
      entry.lastLayout = layout;

      comp.setDensity?.(layout.density);
      comp.setFallbackRow(layout.useFallback);
      comp.setSubagentCard?.(Boolean(anchor.isSubagentCard));
      comp.setFocused(anchor.isFocused);

      if (!isComposing && !isScrolling) {
        if (layout.useFallback && canFallbackRow) {
          const nextSib = anchor.inputBox.nextSibling;
          if (comp.host.parentElement !== anchor.inputBox.parentElement || nextSib !== comp.host) {
            anchor.inputBox.parentElement.insertBefore(comp.host, nextSib);
          }
        } else if (!anchor.isSubagentCard && anchor.modelAnchor && anchor.modelAnchor.parentElement) {
          const parentRow = anchor.modelAnchor.parentElement;
          const nextSib = anchor.modelAnchor.nextSibling;
          if (comp.host.parentElement !== parentRow || nextSib !== comp.host) {
            parentRow.insertBefore(comp.host, nextSib);
          }
        } else if (anchor.leftCluster) {
          if (comp.host.parentElement !== anchor.leftCluster || comp.host.nextSibling !== null) {
            anchor.leftCluster.appendChild(comp.host);
          }
        } else if (anchor.composerFooter && anchor.rightCluster) {
          if (comp.host.parentElement !== anchor.composerFooter || comp.host.nextSibling !== anchor.rightCluster) {
            anchor.composerFooter.insertBefore(comp.host, anchor.rightCluster);
          }
        } else if (anchor.composerFooter && comp.host.parentElement !== anchor.composerFooter) {
          anchor.composerFooter.appendChild(comp.host);
        }
      }
      if (layout.useFallback) {
        comp.host.style.display = 'flex';
        comp.host.style.width = '100%';
        comp.host.style.height = 'auto';
      } else {
        comp.host.style.display = 'inline-flex';
        comp.host.style.width = '';
        comp.host.style.height = '26px';
      }
      comp.reposition();
    }

    topbar = topbarBar.createTopbarBar({
      doc,
      win,
      theme: currentTheme,
      palette: currentPalette,
      isAnyPopoverOpen,
      onOpenPanel: () => {
        closeAllComposers(null);
        void refreshQuota(false, { silent: true, freshProfile: true });
      },
      onRefreshQuota: () => {
        void refreshQuota(true, { manual: true });
      },
      onRequestUsage: ({ period, selectedDateKey }) => {
        void refreshUsage({ period, selectedDateKey });
      }
    });

    function syncTopbarAnchor() {
      const topAnchor = findTopbarAnchor(doc, win);
      if (!topAnchor || !topAnchor.container) return;
      const { container, beforeNode = null, placement, appendEnd = false } = topAnchor;
      topbar.setPlacement?.(placement);
      if (placement === 'left' || placement === 'after-title' || appendEnd) {
        if (topbar.host.parentElement !== container || topbar.host.nextSibling !== null) {
          container.appendChild(topbar.host);
        }
      } else if (beforeNode && beforeNode !== topbar.host && beforeNode.parentElement === container) {
        if (topbar.host.parentElement !== container || topbar.host.nextSibling !== beforeNode) {
          container.insertBefore(topbar.host, beforeNode);
        }
      } else {
        const first = container.firstElementChild || container.firstChild;
        if (topbar.host.parentElement !== container || (first && first !== topbar.host)) {
          if (first) container.insertBefore(topbar.host, first);
          else container.appendChild(topbar.host);
        }
      }
    }

    async function refreshQuota(force = false, { silent = false, manual = false, freshProfile = false } = {}) {
      if (disposed || !indicatorGate.isEnabled() || !api?.getQuota) return;
      if (force && !silent) topbar.updateQuota(null, { loading: true, error: null });
      try {
        const res = await api.getQuota({ force, manual, freshProfile, currentModel: activeModelHint });
        if (disposed) return;
        if (res && res.ok) topbar.updateQuota(res.data, { loading: false, error: null });
        else if (!silent) topbar.updateQuota(null, { loading: false, error: res?.error || 'Quota unavailable' });
      } catch (err) {
        if (!disposed && !silent) topbar.updateQuota(null, { loading: false, error: err?.message || 'Quota error' });
      }
    }

    async function refreshToday() {
      if (disposed || !indicatorGate.isEnabled() || !api?.getToday) return;
      try {
        const res = await api.getToday();
        if (!disposed && res && res.ok) topbar.updateToday(res.data);
      } catch {}
    }

    async function refreshPaneSession(entry) {
      const reqConvId = entry?.conversationId;
      if (disposed || !entry || entry.disposed || !reqConvId || !api?.getSession) return;
      const seq = ++entry.sessionReqSeq;
      try {
        const res = await api.getSession({
          conversationId: reqConvId,
          contextLimitHint: entry.contextLimitHint
        });
        if (
          disposed ||
          entry.disposed ||
          reqConvId !== entry.conversationId ||
          seq !== entry.sessionReqSeq ||
          !res?.ok
        ) {
          return;
        }
        clearEntryZeroRetry(entry);
        const nowDoneMs = Date.now();
        const prevHasSub = Boolean((entry.lastSessionData?.subagentSummary?.totalCount || 0) > 0);
        const nextHasSub = Boolean((res.data?.subagentSummary?.totalCount || 0) > 0);
        entry.lastRefreshedAtMs = nowDoneMs;
        entry.lastSessionData = res.data;
        const hasPopulatedMetrics =
          (Number(res.data?.totalTokens) || 0) > 0 || (Number(res.data?.main?.steps) || 0) > 0;
        if (hasPopulatedMetrics) {
          entry.zeroMetricRetries = 0;
          uiKit.lruSet(sessionCache, reqConvId, res.data, SESSION_CACHE_MAX);
        } else {
          sessionCache.delete(reqConvId);
        }

        const nextSteps = Number(res.data?.main?.steps) || 0;
        const prevSteps = lastObservedStepsByConv.get(reqConvId);
        uiKit.lruSet(lastObservedStepsByConv, reqConvId, nextSteps, SESSION_CACHE_MAX * 2);

        const nextRunning = Boolean(res.data?.main?.isRunning || res.data?.subagentSummary?.hasRunning);
        const prevRunning = lastObservedRunningByConv.get(reqConvId);
        uiKit.lruSet(lastObservedRunningByConv, reqConvId, nextRunning, SESSION_CACHE_MAX * 2);

        entry.composer.updateSession(res.data);
        if (prevHasSub !== nextHasSub && entry.lastAnchor) mountPaneEntryDom(entry, entry.lastAnchor);
        syncTimelineBadges();

        if (!hasPopulatedMetrics && entry.zeroMetricRetries < 5) {
          const shouldFastRetry = Boolean(
            nextRunning ||
            (Number(res.data?.main?.turns) || 0) > 0 ||
            entry.lastAnchor?.isSideQuestion ||
            (entry.lastPromptAtMs > 0 && nowDoneMs - entry.lastPromptAtMs < 12000) ||
            (lastPromptActivityAtMs > 0 && nowDoneMs - lastPromptActivityAtMs < 12000)
          );
          if (shouldFastRetry) {
            entry.zeroMetricRetries++;
            entry.zeroRetryTimer = setTimeout(() => {
              entry.zeroRetryTimer = null;
              if (!disposed && !entry.disposed && entry.conversationId === reqConvId) {
                void refreshPaneSession(entry);
              }
            }, 1000);
          }
        }

        const stepAdvanced = prevSteps !== undefined && nextSteps > prevSteps;
        const turnFinished = prevRunning === true && nextRunning === false;
        if (
          reqConvId === activeConversationId &&
          (stepAdvanced || turnFinished) &&
          Date.now() - lastStepQuotaRefreshAtMs >= STEP_QUOTA_COOLDOWN_MS
        ) {
          lastStepQuotaRefreshAtMs = Date.now();
          void refreshQuota(true, { silent: true });
        }
      } catch {}
    }

    async function refreshUsage({ period = '7D', selectedDateKey = null } = {}) {
      if (disposed || !api?.getUsage) return;
      topbar.updateUsage(null, { loading: true, error: null });
      try {
        const res = await api.getUsage({ period, selectedDateKey });
        if (disposed) return;
        if (res && res.ok) {
          topbar.updateUsage(res.data, { profile: res.profile || null, loading: false, error: null });
        } else {
          topbar.updateUsage(null, { loading: false, error: res?.error || 'Usage unavailable' });
        }
      } catch (err) {
        if (!disposed) topbar.updateUsage(null, { loading: false, error: err?.message || 'Usage error' });
      }
    }

    function syncAll(prefetchedAnchors = null, { forceRefreshAll = false } = {}) {
      if (disposed || !indicatorGate.isEnabled()) return false;
      const href = win?.location?.href || '';
      const hrefChanged = href !== lastCheckedHref;
      lastCheckedHref = href;

      syncTheme();
      syncTopbarAnchor();

      const anchors = Array.isArray(prefetchedAnchors) ? prefetchedAnchors : findComposerAnchors(doc, win);
      topbar?.setHostGeminiIcon?.(domAnchors.extractGeminiIconFromAnchors(anchors), currentTheme);
      const focusedAnchor =
        anchors.find((a) => a.isFocused && !a.isAuxPane && !a.isSubagentCard) ||
        anchors.find((a) => !a.isAuxPane && !a.isSubagentCard) ||
        anchors.find((a) => a.isFocused) ||
        anchors[0] ||
        null;
      const anchorKeys = new Set(anchors.map((a) => a.key));

      for (const [key, entry] of paneEntries.entries()) {
        if (!anchorKeys.has(key)) {
          entry.disposed = true;
          clearEntryZeroRetry(entry);
          entry.composer.dispose();
          paneEntries.delete(key);
        }
      }

      const nextPaneKey = focusedAnchor?.key || null;
      if (nextPaneKey !== activePaneKey) {
        if (activePaneKey && paneEntries.has(activePaneKey)) {
          paneEntries.get(activePaneKey).composer.close();
        }
        activePaneKey = nextPaneKey;
      }

      let anyRefreshed = false;
      const nowMs = Date.now();
      const urlFallbackAnchors = anchors.filter(
        (a) => !a.hasScopedOwner && !a.isAuxPane && !a.isSideQuestion && !a.isSubagentCard
      );

      for (let i = 0; i < anchors.length; i++) {
        const anchor = anchors[i];
        const { entry, isNew } = ensurePaneEntry(anchor);
        const urlPaneIndex = urlFallbackAnchors.indexOf(anchor);
        const nextConvId = resolvePaneConversationId(
          anchor,
          href,
          urlPaneIndex >= 0 ? urlPaneIndex : i,
          urlPaneIndex >= 0 ? urlFallbackAnchors.length : anchors.length
        );
        const convChanged = nextConvId !== entry.conversationId;
        const becameFocused = anchor.isFocused && !entry.isFocused;

        entry.isFocused = anchor.isFocused;
        entry.contextLimitHint = anchor.contextLimitHint;
        entry.modelHint = anchor.modelHint;

        if (convChanged) {
          clearEntryZeroRetry(entry);
          entry.conversationId = nextConvId;
          entry.convAssignedAtMs = nextConvId ? nowMs : 0;
          entry.zeroMetricRetries = 0;
          entry.sessionReqSeq++;
          entry.contextReqSeq++;
          entry.lastRefreshedAtMs = 0;
          entry.composer.close();
          entry.composer.updateContext(null, { loading: false, error: null, reset: true });
          const cachedSession = nextConvId ? sessionCache.get(nextConvId) : null;
          if (cachedSession) {
            uiKit.lruSet(sessionCache, nextConvId, cachedSession, SESSION_CACHE_MAX);
            entry.lastSessionData = cachedSession;
            entry.composer.updateSession(cachedSession);
          } else {
            entry.lastSessionData = null;
            entry.composer.updateSession(null);
          }
        }

        mountPaneEntryDom(entry, anchor);

        if (
          entry.conversationId &&
          (isNew ||
            convChanged ||
            forceRefreshAll ||
            (becameFocused && nowMs - entry.lastRefreshedAtMs > 4000))
        ) {
          anyRefreshed = true;
          void refreshPaneSession(entry);
        }
      }

      activeConversationId = focusedAnchor
        ? paneEntries.get(focusedAnchor.key)?.conversationId || null
        : parseActiveConversationFromUrl(href);

      const nextModelHint = focusedAnchor?.modelHint || null;
      const prevModelHint = activeModelHint;
      activeModelHint = nextModelHint;
      if (prevModelHint !== activeModelHint && activeModelHint) {
        void refreshQuota(false);
      }

      const activeFooters = new Set(anchors.map((a) => a?.composerFooter).filter(Boolean));
      if (footerResizeObserver) {
        for (const el of observedFooters) {
          if (!activeFooters.has(el)) {
            try {
              footerResizeObserver.unobserve?.(el);
            } catch {}
            observedFooters.delete(el);
          }
        }
        for (const el of activeFooters) {
          if (!observedFooters.has(el)) {
            try {
              footerResizeObserver.observe?.(el);
              observedFooters.add(el);
            } catch {}
          }
        }
      }

      syncTimelineBadges();
      topbar.reposition();
      return anyRefreshed || hrefChanged;
    }

    function handleLocationOrFocusChange() {
      return syncAll(null, { forceRefreshAll: false });
    }

    function scheduleInteractionSync() {
      if (disposed) return;
      if (!interactionMicrotaskQueued) {
        interactionMicrotaskQueued = true;
        Promise.resolve().then(() => {
          interactionMicrotaskQueued = false;
          if (!disposed) handleLocationOrFocusChange();
        });
      }
      if (interactionSyncTimer) clearTimeout(interactionSyncTimer);
      interactionSyncTimer = setTimeout(() => {
        interactionSyncTimer = null;
        if (!disposed) handleLocationOrFocusChange();
      }, 80);
    }

    function schedulePostPromptBurst() {
      if (disposed) return;
      for (const delayMs of [500, 1500]) {
        const t = setTimeout(() => {
          burstTimers.delete(t);
          if (!disposed) handleLocationOrFocusChange();
        }, delayMs);
        burstTimers.add(t);
      }
    }

    function markPromptSubmittedForTarget(target) {
      const nowMs = Date.now();
      lastPromptActivityAtMs = nowMs;
      const box = target?.closest?.('[data-testid="agent-input-box"]') || null;
      if (box) {
        for (const entry of paneEntries.values()) {
          if (entry.lastAnchor?.inputBox === box) {
            entry.lastPromptAtMs = nowMs;
          }
        }
      }
      scheduleInteractionSync();
      schedulePostPromptBurst();
    }

    function scheduleNavSync() {
      scheduleInteractionSync();
    }

    const onDocKeyDown = (e) => {
      if (!indicatorGate.isEnabled()) return;
      if (e?.key === 'Escape') {
        closeAllComposers(null);
        topbar.close();
        scheduleInteractionSync();
        return;
      }
      if (e?.key === 'Enter' && !e.shiftKey && !e.altKey && !e.isComposing && e.target?.closest?.('[data-testid="agent-input-box"]')) {
        markPromptSubmittedForTarget(e.target);
      }
    };
    const onDocMouseDown = () => {
      if (!indicatorGate.isEnabled()) return;
      closeAllComposers(null);
      topbar.close();
    };
    const onDocFocusIn = (e) => {
      if (indicatorGate.isEnabled() && e?.target?.closest?.('[role="dialog"], [aria-modal="true"]')) {
        closeAllComposers(null);
        topbar.close();
      }
    };
    const PANE_EVENT_SELECTOR =
      '[data-pane-id], [data-aux-pane-open], [data-side-panel-open], [data-side-panel-composer], [data-testid^="side-question-"], [data-testid="agent-input-box"] button, [data-sidebar-row-id], [data-testid="model-selector-trigger"], [data-testid="subagent-node"], [data-testid="subagent-tab-open-full-view"], [role="tab"], [role="menuitem"], [role="option"], [role="listbox"], a[href]';
    const onPaneEvent = (e) => {
      if (!indicatorGate.isEnabled()) return;
      const target = e?.target;
      if (target?.closest?.(PANE_EVENT_SELECTOR)) {
        const inputBtn = target.closest?.('[data-testid="agent-input-box"] button');
        if (
          inputBtn &&
          !inputBtn.matches?.('[data-testid="model-selector-trigger"]') &&
          !inputBtn.closest?.('#agy-pitot-composer, [data-agy-pitot-composer="true"]')
        ) {
          markPromptSubmittedForTarget(inputBtn);
          return;
        }
        handleLocationOrFocusChange();
        scheduleInteractionSync();
      }
    };
    const maybeRefreshQuotaOnFocus = () => {
      if (Date.now() - lastFocusQuotaRefreshAtMs >= STEP_QUOTA_COOLDOWN_MS) {
        lastFocusQuotaRefreshAtMs = Date.now();
        void refreshQuota(true, { silent: true });
      }
    };
    const onWinFocus = () => {
      if (disposed) return;
      handleLocationOrFocusChange();
      void refreshToday();
      maybeRefreshQuotaOnFocus();
    };
    const onVisibilityChange = () => {
      if (disposed || doc.hidden) return;
      handleLocationOrFocusChange();
      maybeRefreshQuotaOnFocus();
    };
    const onResize = () => {
      if (disposed) return;
      if (typeof win?.requestAnimationFrame === 'function') {
        if (resizeRafId !== null) return;
        resizeRafId = win.requestAnimationFrame(() => {
          resizeRafId = null;
          if (!disposed) syncAll();
        });
      } else {
        if (resizeFallbackTimer !== null) return;
        resizeFallbackTimer = setTimeout(() => {
          resizeFallbackTimer = null;
          if (!disposed) syncAll();
        }, 16);
      }
    };

    const observedFooters = new Set();
    let footerResizeObserver = null;
    const ResizeObsCtor = win?.ResizeObserver || (typeof ResizeObserver === 'function' ? ResizeObserver : null);
    if (ResizeObsCtor) {
      try {
        footerResizeObserver = new ResizeObsCtor(() => { if (!disposed) onResize(); });
      } catch {
        footerResizeObserver = null;
      }
    }

    function scheduleThemeDeferredSync() {
      if (disposed) return;
      if (themeDeferredTimer !== null) clearTimeout(themeDeferredTimer);
      themeDeferredTimer = setTimeout(() => {
        themeDeferredTimer = null;
        if (!disposed) syncTheme();
      }, 80);
    }

    let themeObserver = null;
    const MutationObsCtor = win?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
    if (MutationObsCtor) {
      try {
        themeObserver = new MutationObsCtor(() => {
          if (!disposed) {
            syncTheme();
            scheduleThemeDeferredSync();
          }
        });
        const obsOpts = {
          attributes: true,
          attributeFilter: ['class', 'data-theme', 'data-color-scheme', 'data-mode', 'data-agy-theme', 'data-agy-font', 'data-font', 'data-font-family', 'data-ui-font']
        };
        if (doc.documentElement) themeObserver.observe(doc.documentElement, obsOpts);
        if (doc.body) themeObserver.observe(doc.body, obsOpts);
      } catch {
        themeObserver = null;
      }
    }

    let themeMediaQuery = null;
    const onThemeMediaChange = () => {
      if (!disposed) {
        syncTheme();
        scheduleThemeDeferredSync();
      }
    };
    function prefetchConversation(convId) {
      if (disposed || !indicatorGate.isEnabled() || !convId || !UUID_RE.test(convId) || !api?.getSession) return;
      if (prefetchInFlight.has(convId) || sessionCache.has(convId)) return;
      prefetchInFlight.add(convId);
      void api
        .getSession({ conversationId: convId })
        .then((res) => {
          const hasData =
            (Number(res?.data?.totalTokens) || 0) > 0 || (Number(res?.data?.main?.steps) || 0) > 0;
          if (!disposed && res?.ok && hasData && !sessionCache.has(convId)) {
            uiKit.lruSet(sessionCache, convId, res.data, SESSION_CACHE_MAX);
          }
        })
        .catch(() => {})
        .finally(() => {
          prefetchInFlight.delete(convId);
        });
    }

    const onSidebarPointerDown = (e) => {
      if (disposed) return;
      const row = e?.target?.closest?.('[data-sidebar-row-id], a[href*="/c/"]');
      if (!row) return;
      const rowId = (row.getAttribute?.('data-sidebar-row-id') || '').trim();
      const convId = UUID_RE.test(rowId)
        ? rowId
        : parseActiveConversationFromUrl(row.getAttribute?.('href') || '');
      if (convId && convId !== activeConversationId) prefetchConversation(convId);
    };

    const onCompositionStart = () => { isComposing = true; };
    const onCompositionEnd = () => {
      isComposing = false;
      scheduleInteractionSync();
    };
    const onScrollOrWheel = () => {
      isScrolling = true;
      if (scrollTimer !== null) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        scrollTimer = null;
        isScrolling = false;
        if (!disposed) scheduleInteractionSync();
      }, 220);
    };
    try {
      if (typeof win?.matchMedia === 'function') {
        themeMediaQuery = win.matchMedia('(prefers-color-scheme: light)');
        if (themeMediaQuery && typeof themeMediaQuery.addEventListener === 'function') {
          themeMediaQuery.addEventListener('change', onThemeMediaChange);
        }
      }
    } catch {
      themeMediaQuery = null;
    }

    const hasNavigationApi =
      Boolean(win?.navigation) && typeof win.navigation.addEventListener === 'function';
    const origPushState = win?.history?.pushState;
    const origReplaceState = win?.history?.replaceState;

    if (hasNavigationApi) {
      win.navigation.addEventListener('currententrychange', scheduleNavSync);
    } else {
      if (win?.history && typeof origPushState === 'function') {
        win.history.pushState = function (...args) {
          const ret = origPushState.apply(win.history, args);
          scheduleNavSync();
          return ret;
        };
      }
      if (win?.history && typeof origReplaceState === 'function') {
        win.history.replaceState = function (...args) {
          const ret = origReplaceState.apply(win.history, args);
          scheduleNavSync();
          return ret;
        };
      }
    }

    doc.addEventListener?.('keydown', onDocKeyDown);
    doc.addEventListener?.('mousedown', onDocMouseDown);
    doc.addEventListener?.('pointerdown', onSidebarPointerDown, true);
    doc.addEventListener?.('focusin', onDocFocusIn, true);
    doc.addEventListener?.('click', onPaneEvent, true);
    doc.addEventListener?.('focusin', onPaneEvent, true);
    doc.addEventListener?.('compositionstart', onCompositionStart, true);
    doc.addEventListener?.('compositionend', onCompositionEnd, true);
    doc.addEventListener?.('scroll', onScrollOrWheel, { capture: true, passive: true });
    doc.addEventListener?.('wheel', onScrollOrWheel, { capture: true, passive: true });
    doc.addEventListener?.('visibilitychange', onVisibilityChange);
    win?.addEventListener?.('popstate', handleLocationOrFocusChange);
    win?.addEventListener?.('focus', onWinFocus);
    win?.addEventListener?.('resize', onResize);

    if (indicatorGate.isEnabled()) {
      syncAll(initialAnchors, { forceRefreshAll: true });
      void refreshQuota(false);
      void refreshToday();
    }

    const quotaTimer = setInterval(() => {
      if (!disposed && indicatorGate.isEnabled() && !doc.hidden) void refreshQuota(false);
    }, QUOTA_REFRESH_MS);

    const sessionTimer = setInterval(() => {
      if (disposed || !indicatorGate.isEnabled() || doc.hidden || isComposing || isScrolling) return;
      const nowMs = Date.now();
      for (const entry of paneEntries.values()) {
        if (!entry.conversationId) continue;
        const isOpen = Boolean(entry.composer.getOpenCard());
        const isActiveRun = Boolean(
          entry.lastSessionData?.main?.isRunning || entry.lastSessionData?.subagentSummary?.hasRunning
        );
        const isAwaitingInitialMetrics = Boolean(
          (!entry.lastSessionData || (entry.lastSessionData.totalTokens || 0) === 0) &&
          entry.convAssignedAtMs > 0 &&
          nowMs - entry.convAssignedAtMs < 15000
        );
        const isRecentPrompt = Boolean(
          (entry.lastPromptAtMs > 0 && nowMs - entry.lastPromptAtMs < 15000) ||
          (entry.lastAnchor?.isSideQuestion && lastPromptActivityAtMs > 0 && nowMs - lastPromptActivityAtMs < 15000)
        );
        const isHot = isOpen || isActiveRun || isAwaitingInitialMetrics || isRecentPrompt;
        const interval = isHot
          ? SESSION_ACTIVE_REFRESH_MS
          : entry.isFocused
            ? SESSION_IDLE_REFRESH_MS
            : SESSION_UNFOCUSED_REFRESH_MS;
        if (nowMs - entry.lastRefreshedAtMs >= interval) void refreshPaneSession(entry);
      }
    }, SESSION_TICK_MS);

    const livenessTimer = setInterval(() => {
      if (disposed || !indicatorGate.isEnabled() || doc.hidden || isComposing || isScrolling) return;
      handleLocationOrFocusChange();
    }, LIVENESS_CHECK_MS);

    function dispose() {
      if (disposed) return;
      disposed = true;
      clearInterval(quotaTimer);
      clearInterval(sessionTimer);
      clearInterval(livenessTimer);
      for (const timer of [interactionSyncTimer, scrollTimer, resizeFallbackTimer, themeDeferredTimer]) {
        if (timer !== null) clearTimeout(timer);
      }
      for (const timer of burstTimers) clearTimeout(timer);
      burstTimers.clear();
      interactionSyncTimer = scrollTimer = resizeFallbackTimer = themeDeferredTimer = null;
      if (resizeRafId !== null) {
        try {
          win?.cancelAnimationFrame?.(resizeRafId);
        } catch {}
        resizeRafId = null;
      }
      isComposing = false;
      isScrolling = false;
      try {
        footerResizeObserver?.disconnect?.();
      } catch {}
      footerResizeObserver = null;
      observedFooters.clear();
      try {
        themeObserver?.disconnect();
      } catch {}
      themeObserver = null;
      if (themeMediaQuery && typeof themeMediaQuery.removeEventListener === 'function') {
        try {
          themeMediaQuery.removeEventListener('change', onThemeMediaChange);
        } catch {}
        themeMediaQuery = null;
      }
      if (hasNavigationApi) {
        win.navigation.removeEventListener?.('currententrychange', scheduleNavSync);
      } else {
        if (win?.history && origPushState) win.history.pushState = origPushState;
        if (win?.history && origReplaceState) win.history.replaceState = origReplaceState;
      }
      doc.removeEventListener?.('keydown', onDocKeyDown);
      doc.removeEventListener?.('mousedown', onDocMouseDown);
      doc.removeEventListener?.('pointerdown', onSidebarPointerDown, true);
      doc.removeEventListener?.('focusin', onDocFocusIn, true);
      doc.removeEventListener?.('click', onPaneEvent, true);
      doc.removeEventListener?.('focusin', onPaneEvent, true);
      doc.removeEventListener?.('compositionstart', onCompositionStart, true);
      doc.removeEventListener?.('compositionend', onCompositionEnd, true);
      doc.removeEventListener?.('scroll', onScrollOrWheel, { capture: true, passive: true });
      doc.removeEventListener?.('wheel', onScrollOrWheel, { capture: true, passive: true });
      doc.removeEventListener?.('visibilitychange', onVisibilityChange);
      win?.removeEventListener?.('popstate', handleLocationOrFocusChange);
      win?.removeEventListener?.('focus', onWinFocus);
      win?.removeEventListener?.('resize', onResize);
      teardownHudDom();
      indicatorGate.dispose();
      prefetchInFlight.clear();
      lastObservedRunningByConv.clear();
      topbar.dispose();
    }

    function getActiveComposer() {
      if (activePaneKey && paneEntries.has(activePaneKey)) {
        return paneEntries.get(activePaneKey).composer;
      }
      return paneEntries.values().next().value?.composer || dormantComposer;
    }

    const controller = {
      version: '0.1.0',
      isAlive: () => !disposed && (!indicatorGate.isEnabled() || Boolean(topbar?.host?.isConnected)),
      dispose,
      refreshNow: () => {
        if (!indicatorGate.isEnabled()) return;
        syncAll(null, { forceRefreshAll: true });
        void refreshQuota(true);
        void refreshToday();
      },
      getState: () => ({
        disposed,
        enabled: indicatorGate.isEnabled(),
        theme: currentTheme,
        activeConversationId,
        activePaneKey,
        paneCount: paneEntries.size,
        composerOpen: getActiveComposer().getOpenCard(),
        topbarOpen: topbar.getOpenPanel()
      }),
      get composer() {
        return getActiveComposer();
      },
      get composers() {
        return new Map(Array.from(paneEntries.entries()).map(([k, e]) => [k, e.composer]));
      },
      topbar
    };

    if (win) win.__AgyPitot = controller;
    return controller;
  }

  function start(options = {}) {
    const win = options.win || (typeof window !== 'undefined' ? window : null);
    const doc = options.doc || (typeof document !== 'undefined' ? document : null);
    const api = options.api || win?.agyPitotAPI || null;
    if (!doc) return null;
    return mountController({ win, doc, api });
  }

  return {
    parseConversationIdsFromUrl,
    parseActiveConversationFromUrl,
    parseContextWindowHint,
    computeComposerLayout,
    findComposerAnchors,
    resolvePaneConversationId,
    findTopbarAnchor,
    mountController,
    start
  };
});
