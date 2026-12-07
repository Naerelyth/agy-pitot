(function (root, factory) {
  const mod =
    typeof module === 'object' && module.exports
      ? {
          styles: require('./styles'),
          uiKit: require('./ui-kit'),
          composerCards: require('./composer-cards')
        }
      : {
          styles: root.__AgyPitotModules.styles,
          uiKit: root.__AgyPitotModules.uiKit,
          composerCards: root.__AgyPitotModules.composerCards
        };
  const api = factory(mod.styles, mod.uiKit, mod.composerCards);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.composerBar = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (styles, uiKit, composerCards) {
  'use strict';

  const TOOLTIP_DELAY_MS = 180;
  const TOOLTIP_WARM_MS = 350;

  function resolvePaneHorizontalBounds(host, anchorRect, vw) {
    const candidates = [
      host?.closest?.('[data-pane-id]'),
      host?.closest?.('[data-aux-pane-open], aside, [role="tabpanel"]'),
      host?.closest?.('[data-testid="agent-input-box"]'),
      host?.closest?.('.surface-composer-card')
    ];
    for (const el of candidates) {
      const r = el?.getBoundingClientRect?.();
      if (
        r &&
        Number.isFinite(r.left) &&
        Number.isFinite(r.right) &&
        r.right - r.left > 0 &&
        r.left <= anchorRect.left + 2 &&
        r.right >= anchorRect.right - 2
      ) {
        return {
          left: Math.max(0, r.left),
          right: Math.min(vw, r.right)
        };
      }
    }
    return { left: 0, right: vw };
  }

  function createSubagentTimelineBadge({ doc = document, theme = 'dark', palette = null } = {}) {
    let currentTheme = styles.normalizeTheme(theme);
    let currentPalette = palette || styles.getThemeColors(currentTheme);
    let lastSig = '';
    let lastItem = null;
    let mountedNode = null;

    const host = doc.createElement('span');
    host.setAttribute('data-agy-pitot-tl-badge', 'true');
    host.setAttribute('data-theme', currentTheme);
    host.style.display = 'inline-flex';
    host.style.alignItems = 'center';
    host.style.marginLeft = 'auto';
    host.style.flexShrink = '0';
    styles.applyPaletteCssVars(host, currentTheme, currentPalette);

    const shadow = host.attachShadow({ mode: 'open' });
    uiKit.setHtml(
      shadow,
      `
      <style>${styles.SHARED_CSS}${styles.SUBAGENT_BADGE_CSS}</style>
      <span class="agt-tl-badge">
        <span data-slot="tl-ring"></span>
        <span class="agt-num agt-tl-pct" data-slot="tl-pct"></span>
        <span class="agt-tl-model" data-slot="tl-model"></span>
      </span>
    `
    );

    const slotRing = shadow.querySelector('[data-slot="tl-ring"]');
    const slotPct = shadow.querySelector('[data-slot="tl-pct"]');
    const slotModel = shadow.querySelector('[data-slot="tl-model"]');

    function render(item) {
      if (!item) return;
      const wl = item.waterline;
      const level = wl?.level || 'unknown';
      const pct = wl?.percent !== null && wl?.percent !== undefined ? `${wl.percent}%` : styles.formatTokensCompact(item.currentContextTokens);
      const modelTxt = item.shortModel || '';
      const sig = `${currentTheme}|${styles.getPaletteKey(currentPalette)}|${level}|${wl?.ratio ?? ''}|${pct}|${modelTxt}|${item.status || ''}`;
      if (sig === lastSig) return;
      lastSig = sig;

      const ringColor =
        item.status === 'Error'
          ? currentPalette.statusColors.Error
          : currentPalette.contextLevels[level] || currentPalette.iceBlue;
      if (slotRing) {
        uiKit.setHtml(
          slotRing,
          styles.buildSvgRing({
            size: 13,
            strokeWidth: 1.65,
            fraction: wl?.ratio ?? 0,
            color: ringColor,
            trackColor: currentPalette.track
          })
        );
      }
      if (slotPct) slotPct.textContent = pct || '—';
      if (slotModel) {
        slotModel.textContent = modelTxt;
        slotModel.hidden = !modelTxt;
      }
    }

    function countButtons(el) {
      let count = 0;
      const stack = Array.from(el?.children || []);
      while (stack.length > 0) {
        const cur = stack.pop();
        if (String(cur.tagName || '').toUpperCase() === 'BUTTON') count++;
        else if (cur.children?.length) stack.push(...cur.children);
      }
      return count;
    }

    function nextSiblingEl(el) {
      return el.nextElementSibling !== undefined ? el.nextElementSibling : el.nextSibling;
    }

    function setRowAttr(node, val) {
      if (!node) return;
      if (val === null) {
        if (node.hasAttribute?.('data-agy-pitot-tl-row')) node.removeAttribute?.('data-agy-pitot-tl-row');
      } else if (node.getAttribute?.('data-agy-pitot-tl-row') !== val) {
        node.setAttribute?.('data-agy-pitot-tl-row', val);
      }
    }

    return {
      host,
      shadow,
      mountTo(node) {
        if (!node) return;
        if (mountedNode && mountedNode !== node) setRowAttr(mountedNode, null);
        mountedNode = node;
        const kids = Array.from(node.children || []).filter((c) => c !== host);
        const firstChild = kids[0] || null;
        if (
          node.classList?.contains?.('flex-col') &&
          firstChild?.classList?.contains?.('flex') &&
          !firstChild.classList?.contains?.('flex-col')
        ) {
          setRowAttr(node, null);
          const rowKids = Array.from(firstChild.children || []).filter((c) => c !== host);
          const rightCluster = rowKids.length > 1 ? rowKids[rowKids.length - 1] : null;
          host.style.marginRight = rightCluster ? '4px' : '';
          if (rightCluster) {
            if (host.parentElement !== firstChild || nextSiblingEl(host) !== rightCluster) {
              firstChild.insertBefore(host, rightCluster);
            }
          } else if (host.parentElement !== firstChild) {
            firstChild.appendChild(host);
          }
          return;
        }

        let overlayEl = kids.find((c) => c.classList?.contains?.('agy-hover-actions')) || null;
        if (!overlayEl) {
          const stopBtn = node.querySelector?.('[data-testid="subagent-stop"]');
          let cur = stopBtn?.parentElement || null;
          while (cur && cur.parentElement && cur.parentElement !== node) cur = cur.parentElement;
          if (cur && cur.parentElement === node && cur.classList?.contains?.('absolute')) overlayEl = cur;
        }
        if (overlayEl) {
          setRowAttr(node, String(Math.min(Math.max(countButtons(overlayEl), 1), 3)));
          host.style.marginRight = '';
          if (host.parentElement !== node || node.lastElementChild !== host) node.appendChild(host);
          return;
        }

        setRowAttr(node, '0');
        const trailingEl = kids.find((c) => c.classList?.contains?.('ml-auto')) || null;
        host.style.marginRight = '';
        if (trailingEl) {
          if (host.parentElement !== node || nextSiblingEl(host) !== trailingEl) node.insertBefore(host, trailingEl);
        } else if (host.parentElement !== node || node.lastElementChild !== host) {
          node.appendChild(host);
        }
      },
      update(item) {
        lastItem = item || null;
        render(lastItem);
      },
      setTheme(nextTheme, nextPalette = null) {
        const res = uiKit.syncHostThemeVars(host, currentTheme, currentPalette, nextTheme, nextPalette, styles);
        if (!res.changed) return;
        currentTheme = res.theme;
        currentPalette = res.palette;
        render(lastItem);
      },
      dispose() {
        setRowAttr(mountedNode, null);
        mountedNode = null;
        host.remove();
      }
    };
  }

  function createComposerBar({
    doc = document,
    win = typeof window !== 'undefined' ? window : null,
    hostId = 'agy-pitot-composer',
    theme = 'dark',
    palette = null,
    onOpenContext,
    onOpenCard,
    onSelectSubagent,
    canOpenSubagent = null,
    isAnyPopoverOpen = null
  } = {}) {
    let currentTheme = styles.normalizeTheme(theme);
    let currentPalette = palette || styles.getThemeColors(currentTheme);

    const host = doc.createElement('div');
    host.setAttribute('data-agy-pitot-composer', 'true');
    host.setAttribute('data-theme', currentTheme);
    if (hostId) host.id = hostId;
    host.style.display = 'inline-flex';
    host.style.alignItems = 'center';
    host.style.flexShrink = '0';
    host.style.height = '26px';
    host.style.lineHeight = '1';
    styles.applyPaletteCssVars(host, currentTheme, currentPalette);
    const shadow = host.attachShadow({ mode: 'open' });
    uiKit.attachShadowIsolation(shadow);

    uiKit.setHtml(
      shadow,
      `
      <style>${styles.SHARED_CSS}${styles.COMPOSER_CSS}</style>
      <div class="agt-comp-row" data-compact="false" data-density="full" data-fallback="false">
        <span class="agt-model-pill" data-slot="subagent-model" hidden></span>
        <button type="button" class="agt-trigger" data-trigger="context" aria-expanded="false" data-empty="true" aria-label="Context window" data-tip="Context window">
          <span data-slot="ctx-ring">${styles.buildSvgRing({ size: 16, strokeWidth: 1.75, fraction: 0, color: currentPalette.contextLevels.unknown, trackColor: currentPalette.track })}</span>
          <span class="agt-num agt-trigger-val" data-slot="ctx-pct"></span>
        </button>
        <button type="button" class="agt-trigger" data-trigger="session" aria-expanded="false" data-empty="true" aria-label="Session stats" data-tip="Session stats">
          ${composerCards.buildSpeedIconSvg()}
          <span class="agt-num agt-trigger-val" data-slot="session-val"></span>
        </button>
        <button type="button" class="agt-trigger" data-trigger="subagents" aria-expanded="false" data-hidden="true" hidden aria-label="Subagents" data-tip="Subagents">
          ${composerCards.buildSubagentIconSvg()}
          <span class="agt-num agt-trigger-val" data-slot="sub-badge">0</span>
        </button>
      </div>
      <div class="agt-popover" popover="manual" data-open="false" hidden></div>
      <div class="agt-tip" role="tooltip" popover="manual" data-open="false" data-multiline="false" hidden></div>
    `
    );

    const rowEl = shadow.querySelector('.agt-comp-row');
    const popoverEl = shadow.querySelector('.agt-popover');
    const tipEl = shadow.querySelector('.agt-tip');
    const slotSubModel = shadow.querySelector('[data-slot="subagent-model"]');
    const btnContext = shadow.querySelector('[data-trigger="context"]');
    const btnSession = shadow.querySelector('[data-trigger="session"]');
    const btnSubagents = shadow.querySelector('[data-trigger="subagents"]');
    const slotCtxRing = shadow.querySelector('[data-slot="ctx-ring"]');
    const slotCtxPct = shadow.querySelector('[data-slot="ctx-pct"]');
    const slotSessionVal = shadow.querySelector('[data-slot="session-val"]');
    const slotSubBadge = shadow.querySelector('[data-slot="sub-badge"]');

    let openCard = null;
    let lockedVerticalSide = null;
    let expandedSubagentId = null;
    let isSubagentCard = false;
    let sessionData = null;
    let lastSessionConvId = '';
    let lastSessionCtxKey = '';
    let contextState = { data: null, loading: false, error: null };
    let lastTriggerSig = '';
    let lastPopoverSig = '';
    let cacheWinTimer = null;

    let tipTimer = null;
    let activeTipAnchor = null;
    let lastTipClosedAtMs = 0;

    function hideTip() {
      if (tipTimer !== null) {
        clearTimeout(tipTimer);
        tipTimer = null;
      }
      if (activeTipAnchor) {
        activeTipAnchor = null;
        lastTipClosedAtMs = Date.now();
      }
      uiKit.hideTooltipEl(tipEl);
    }

    function isTriggerTipSuppressed(targetEl) {
      if (!targetEl?.closest?.('.agt-comp-row')) return false;
      return Boolean(openCard || (typeof isAnyPopoverOpen === 'function' && isAnyPopoverOpen()));
    }

    const TIP_TARGET_SELECTOR = '[data-tip], [data-ctx-tip]';

    function showTipForTarget(targetEl) {
      const ctxKey = targetEl?.getAttribute?.('data-ctx-tip');
      if (ctxKey) {
        const cat = (contextState.data?.categories || []).find((c) => c.key === ctxKey);
        const html = cat ? composerCards.renderContextDetailTipHtml(cat, currentPalette) : '';
        if (!html) return false;
        uiKit.showAnchoredTooltip(tipEl, targetEl, html, win, {
          isHtml: true,
          preferSide: true,
          containerEl: popoverEl,
          estWidth: 232,
          estHeight: 148
        });
        return true;
      }
      const tipText = targetEl?.getAttribute?.('data-tip');
      if (!tipText) return false;
      const inPopover = Boolean(
        popoverEl && (popoverEl.contains?.(targetEl) || targetEl?.closest?.('.agt-popover') === popoverEl)
      );
      const popMaxW = openCard === 'subagents' ? 320 : openCard === 'context' ? 280 : 268;
      uiKit.showAnchoredTooltip(tipEl, targetEl, tipText, win, {
        topThreshold: 48,
        maxEstWidth: inPopover ? popMaxW : 360,
        containerEl: inPopover ? popoverEl : null
      });
      return true;
    }

    function scheduleTip(targetEl) {
      if (isTriggerTipSuppressed(targetEl)) {
        hideTip();
        return;
      }
      const hasTip = Boolean(targetEl?.getAttribute?.('data-tip') || targetEl?.getAttribute?.('data-ctx-tip'));
      if (!hasTip) return;
      if (tipTimer !== null) {
        clearTimeout(tipTimer);
        tipTimer = null;
      }
      activeTipAnchor = targetEl;
      if (Date.now() - lastTipClosedAtMs < TOOLTIP_WARM_MS) {
        if (!showTipForTarget(targetEl)) hideTip();
        return;
      }
      tipTimer = setTimeout(() => {
        tipTimer = null;
        if (activeTipAnchor === targetEl && !isTriggerTipSuppressed(targetEl)) {
          if (!showTipForTarget(targetEl)) hideTip();
        }
      }, TOOLTIP_DELAY_MS);
    }

    shadow.addEventListener('pointerover', (e) => {
      const target = e?.target;
      const el = target && typeof target.closest === 'function' ? target : target?.parentElement;
      const tipOwner = el?.closest?.(TIP_TARGET_SELECTOR);
      if (tipOwner && tipOwner !== activeTipAnchor) {
        if (isTriggerTipSuppressed(tipOwner)) hideTip();
        else scheduleTip(tipOwner);
      }
      const catEl = el?.closest?.('.agt-ctx-list [data-cat]');
      if (catEl) {
        const listEl = catEl.closest('.agt-ctx-list');
        const cat = catEl.getAttribute('data-cat');
        if (listEl && cat) {
          listEl.setAttribute('data-has-hover', 'true');
          for (const node of listEl.querySelectorAll?.('[data-cat]') || []) {
            if (node.getAttribute('data-cat') === cat) node.setAttribute('data-cat-active', 'true');
            else node.removeAttribute('data-cat-active');
          }
        }
      }
    });

    shadow.addEventListener('pointerout', (e) => {
      const target = e?.target;
      const el = target && typeof target.closest === 'function' ? target : target?.parentElement;
      const rel = e?.relatedTarget;
      const relEl = rel && typeof rel.closest === 'function' ? rel : rel?.parentElement;

      if (activeTipAnchor) {
        const nextOwner = relEl?.closest?.(TIP_TARGET_SELECTOR);
        if (!nextOwner || nextOwner !== activeTipAnchor) hideTip();
      }
      const listEl = el?.closest?.('.agt-ctx-list');
      if (listEl && (!relEl || !listEl.contains?.(relEl))) {
        listEl.removeAttribute('data-has-hover');
        for (const node of listEl.querySelectorAll?.('[data-cat-active]') || []) {
          node.removeAttribute('data-cat-active');
        }
      }
    });

    function stopCacheWindowTimer() {
      if (cacheWinTimer !== null) {
        clearInterval(cacheWinTimer);
        cacheWinTimer = null;
      }
    }

    function syncCacheWindowDomAndTimer() {
      stopCacheWindowTimer();
      const main = sessionData?.main;
      if (openCard !== 'session' || !main?.lastCallTimestampMs) return;
      const updateSlot = () => {
        const cacheSlot = popoverEl.querySelector('[data-slot="cache-win"]');
        const ageSlot = popoverEl.querySelector('[data-slot="last-call"]');
        if (!cacheSlot && !ageSlot) {
          stopCacheWindowTimer();
          return;
        }
        const now = Date.now();
        if (ageSlot && !main.isRunning) {
          const age = styles.formatRelativeAge(main.lastCallTimestampMs, now);
          ageSlot.textContent = age !== '—' ? `· ${age}` : '';
        }
        if (cacheSlot) {
          const remMs = composerCards.CACHE_WINDOW_MS - (now - main.lastCallTimestampMs);
          cacheSlot.textContent = styles.formatCacheWarmth(remMs);
          if (remMs > 0) {
            cacheSlot.classList?.add?.('agt-ice');
            cacheSlot.classList?.remove?.('agt-muted');
          } else {
            cacheSlot.classList?.remove?.('agt-ice');
            cacheSlot.classList?.add?.('agt-muted');
            stopCacheWindowTimer();
          }
        }
      };
      if (composerCards.CACHE_WINDOW_MS - (Date.now() - main.lastCallTimestampMs) > 0) {
        cacheWinTimer = setInterval(updateSlot, 1000);
      }
    }

    function syncExpandedAttrs() {
      btnContext.setAttribute('aria-expanded', String(openCard === 'context'));
      btnSession.setAttribute('aria-expanded', String(openCard === 'session'));
      btnSubagents.setAttribute('aria-expanded', String(openCard === 'subagents'));
    }

    function reposition() {
      if (!openCard || !popoverEl) return;
      const anchor =
        openCard === 'context' ? btnContext : openCard === 'session' ? btnSession : btnSubagents;
      const rect = anchor?.getBoundingClientRect?.();
      const vw = win?.innerWidth || 1200;
      const vh = win?.innerHeight || 800;
      if (!rect || (rect.width === 0 && rect.height === 0)) return;
      const cardW = Math.min(openCard === 'subagents' ? 340 : openCard === 'context' ? 308 : 296, Math.max(220, vw - 16));
      const margin = 8;
      const vpMinLeft = margin;
      const vpMaxLeft = Math.max(margin, vw - cardW - margin);
      const paneBounds = resolvePaneHorizontalBounds(host, rect, vw);
      const paneMinLeft = Math.max(vpMinLeft, paneBounds.left + margin);
      const paneMaxLeft = Math.min(vpMaxLeft, paneBounds.right - cardW - margin);

      let left;
      if (paneMaxLeft >= paneMinLeft) {
        left = Math.max(paneMinLeft, Math.min(paneMaxLeft, rect.left));
      } else {
        const centeredLeft = (paneBounds.left + paneBounds.right - cardW) / 2;
        left = Math.max(vpMinLeft, Math.min(vpMaxLeft, centeredLeft));
      }

      const spaceAbove = rect.top - 16;
      const spaceBelow = vh - rect.bottom - 16;
      if (!lockedVerticalSide) {
        lockedVerticalSide = spaceAbove < 260 && spaceBelow > spaceAbove ? 'below' : 'above';
      }
      popoverEl.style.left = `${Math.round(left)}px`;
      if (lockedVerticalSide === 'below') {
        popoverEl.style.top = `${Math.round(Math.max(8, rect.bottom + 8))}px`;
        popoverEl.style.bottom = 'auto';
        popoverEl.style.maxHeight = `${Math.max(140, Math.min(vh - 72, Math.floor(spaceBelow)))}px`;
      } else {
        popoverEl.style.bottom = `${Math.round(Math.max(8, vh - rect.top + 8))}px`;
        popoverEl.style.top = 'auto';
        popoverEl.style.maxHeight = `${Math.max(140, Math.min(vh - 72, Math.floor(Math.max(spaceAbove, 140))))}px`;
      }
      uiKit.syncPopoverLayer(popoverEl, true);
    }

    function renderContextTrigger(wl) {
      const palette = currentPalette;
      const compParts = composerCards.formatCompactionParts(sessionData?.main?.compaction);
      const hasContextUsage = Boolean(wl && Number(wl.usedTokens) > 0);
      const level = hasContextUsage ? (wl?.level || 'unknown') : 'unknown';
      const ringColor = palette.contextLevels[level];
      uiKit.setHtml(
        slotCtxRing,
        styles.buildSvgRing({
          size: 16,
          strokeWidth: 1.75,
          fraction: hasContextUsage ? (wl?.ratio ?? 0) : 0,
          color: ringColor,
          trackColor: palette.track
        })
      );
      const isEstimated = Boolean(hasContextUsage && wl?.isEstimated);
      const pctTxt = hasContextUsage ? styles.formatContextPercentOneDecimal(wl) : '';
      const prefix = isEstimated && (pctTxt || wl?.usedTokens > 0) ? '≈' : '';
      const valText = pctTxt
        ? `${prefix}${pctTxt}`
        : hasContextUsage
          ? `${prefix}${styles.formatTokensOneDecimal(wl.usedTokens)}`
          : '';
      slotCtxPct.textContent = valText;
      btnContext.setAttribute('data-empty', String(!valText));
      btnContext.style.color = level === 'orange' || level === 'red' ? ringColor : '';
      btnContext.setAttribute('data-compacted', String(Boolean(compParts)));

      const estNote = isEstimated ? ' (est.)' : '';
      let tipText;
      if (hasContextUsage) {
        const usedLabel = `${prefix}${styles.formatTokensOneDecimal(wl.usedTokens)}`;
        const limitLabel = wl.contextLimit ? ` / ${styles.formatTokensOneDecimal(wl.contextLimit)}` : '';
        const pctPart = pctTxt ? ` (${prefix}${pctTxt})` : '';
        tipText = `Context · ${usedLabel}${limitLabel}${pctPart}${estNote}${compParts ? ` · ${compParts.left}` : ''}`;
      } else {
        tipText = compParts
          ? `Context · ${compParts.left}`
          : sessionData?.main?.isRunning
            ? 'Context · Running…'
            : `Context window${estNote}`;
      }
      btnContext.setAttribute('data-tip', tipText);
      btnContext.setAttribute('aria-label', tipText);
    }

    function computePopoverSig() {
      if (!openCard) return '';
      const pKey = `${currentTheme}:${styles.getPaletteKey(currentPalette)}`;
      if (openCard === 'context') {
        const ctx = contextState.data;
        const wl = ctx?.waterline || sessionData?.main?.waterline;
        return JSON.stringify([
          'context',
          pKey,
          Boolean(contextState.loading),
          contextState.error || '',
          ctx?.exactPromptTokens ?? null,
          ctx?.breakdownSource ?? '',
          ctx?.compactionLimit ?? null,
          wl?.usedTokens ?? null,
          wl?.contextLimit ?? null,
          wl?.isEstimated ?? false,
          (ctx?.categories || []).map((c) => [c.key, c.tokens, c.detail?.countLabel || '', c.detail?.moreTokens ?? 0]),
          sessionData?.main?.compaction?.count ?? 0,
          sessionData?.main?.compaction?.lastBeforeTokens ?? null,
          (sessionData?.main?.modelContexts || []).map((m) => [
            m.role,
            m.usedTokens,
            m.waterline?.contextLimit,
            m.compaction?.count ?? 0
          ]),
          sessionData?.main?.contextTrendRole || '',
          (sessionData?.main?.contextTrend || []).length,
          sessionData?.main?.contextTrendTotal ?? null,
          sessionData?.main?.contextTrend?.at(-1)?.tokens ?? null
        ]);
      }
      if (openCard === 'session') {
        const main = sessionData?.main;
        return JSON.stringify([
          'session',
          pKey,
          Boolean(isSubagentCard),
          Boolean(main?.isRunning),
          sessionData?.totalTokens ?? null,
          sessionData?.totalCost?.costUsd ?? null,
          main?.totalTokens ?? null,
          main?.inputTokens ?? 0,
          main?.outputTokens ?? 0,
          main?.cacheReadTokens ?? 0,
          main?.cacheWriteTokens ?? 0,
          main?.thinkingOutputTokens ?? 0,
          main?.steps ?? 0,
          main?.turns ?? 0,
          main?.cacheHitRate ?? null,
          main?.lastTurnCacheHitRate ?? null,
          main?.outputSpeedTps ?? null,
          main?.latestSpeedTps ?? null,
          main?.peakSpeedTps ?? null,
          main?.e2eSpeedTps ?? null,
          main?.avgTtftMs ?? null,
          main?.p50TtftMs ?? null,
          main?.modelTimeMs ?? null,
          main?.toolTimeMs ?? null,
          main?.cacheMissSurges ?? 0,
          main?.switchColdStarts ?? 0,
          main?.lastCallTimestampMs ?? null,
          main?.primaryModel?.displayNameWithEffort ?? '',
          (main?.usedModels || []).map((m) => [m.displayNameWithEffort || m.displayName, m.tokens ?? 0]),
          sessionData?.subagentSummary?.totalCount ?? 0,
          sessionData?.subagentSummary?.subagentTokens ?? null,
          sessionData?.subagentSummary?.subagentCostUsd ?? null
        ]);
      }
      const sub = sessionData?.subagentSummary;
      return JSON.stringify([
        'subagents',
        pKey,
        expandedSubagentId || '',
        sub?.runningCount ?? 0,
        sub?.totalCount ?? 0,
        sub?.subagentTokens ?? 0,
        sub?.subagentCostUsd ?? null,
        (sub?.items || []).map((it) => [
          it.conversationId,
          it.status,
          it.modelDisplayNameWithEffort || it.modelDisplayName,
          it.turns ?? 0,
          it.steps,
          it.totalTokens,
          it.currentContextTokens,
          it.waterline?.contextLimit ?? null,
          it.cacheHitRate ?? null,
          it.outputSpeedTps ?? null,
          it.avgTtftMs ?? null,
          it.modelTimeMs ?? 0,
          it.toolTimeMs ?? 0,
          it.compaction?.count ?? 0,
          it.cost?.costUsd ?? null,
          it.swarmRole
        ])
      ]);
    }

    function renderPopover(force = false) {
      if (!openCard) {
        if (activeTipAnchor && popoverEl.contains?.(activeTipAnchor)) hideTip();
        stopCacheWindowTimer();
        lastPopoverSig = '';
        uiKit.syncPopoverLayer(popoverEl, false);
        popoverEl.setAttribute('data-open', 'false');
        popoverEl.hidden = true;
        uiKit.setHtml(popoverEl, '');
        syncExpandedAttrs();
        return;
      }
      const nextSig = computePopoverSig();
      if (!force && nextSig === lastPopoverSig && popoverEl.getAttribute('data-open') === 'true') {
        reposition();
        return;
      }
      const prevCtxTipKey =
        activeTipAnchor && popoverEl.contains?.(activeTipAnchor)
          ? activeTipAnchor.getAttribute?.('data-ctx-tip') || null
          : null;
      if (activeTipAnchor && popoverEl.contains?.(activeTipAnchor) && !prevCtxTipKey) {
        hideTip();
      }
      lastPopoverSig = nextSig;
      const prevScroll = popoverEl.scrollTop || 0;
      if (openCard === 'session') {
        uiKit.setHtml(
          popoverEl,
          composerCards.renderSessionCard({
            sessionData,
            palette: currentPalette,
            isSubagentCard
          })
        );
      } else if (openCard === 'context') {
        uiKit.setHtml(
          popoverEl,
          composerCards.renderContextCard({
            contextState,
            sessionData,
            palette: currentPalette
          })
        );
      } else if (openCard === 'subagents') {
        uiKit.setHtml(
          popoverEl,
          composerCards.renderSubagentsCard({
            sessionData,
            palette: currentPalette,
            expandedSubagentId,
            canOpenSubagent
          })
        );
      }
      popoverEl.hidden = false;
      popoverEl.setAttribute('data-open', 'true');
      popoverEl.scrollTop = prevScroll;
      syncExpandedAttrs();
      reposition();
      uiKit.syncPopoverLayer(popoverEl, true);
      if (prevCtxTipKey && openCard === 'context') {
        const nextRow = popoverEl.querySelector(`[data-ctx-tip="${prevCtxTipKey}"]`);
        if (nextRow) {
          activeTipAnchor = nextRow;
          if (!showTipForTarget(nextRow)) hideTip();
        } else {
          hideTip();
        }
      }
      syncCacheWindowDomAndTimer();
    }

    function openCardNamed(name) {
      hideTip();
      if (name === 'subagents' && isSubagentCard) return;
      if (openCard === name) {
        close();
        return;
      }
      openCard = name;
      expandedSubagentId = null;
      lockedVerticalSide = null;
      lastPopoverSig = '';
      if (typeof onOpenCard === 'function') onOpenCard(name);
      renderPopover(true);
      if (name === 'context' && typeof onOpenContext === 'function') onOpenContext();
    }

    function close() {
      hideTip();
      stopCacheWindowTimer();
      expandedSubagentId = null;
      lockedVerticalSide = null;
      lastPopoverSig = '';
      if (!openCard) return;
      openCard = null;
      renderPopover(true);
    }

    btnContext.addEventListener('click', () => openCardNamed('context'));
    btnSession.addEventListener('click', () => openCardNamed('session'));
    btnSubagents.addEventListener('click', () => openCardNamed('subagents'));
    popoverEl.addEventListener('click', (e) => {
      const target = e?.target;
      const el = target && typeof target.closest === 'function' ? target : target?.parentElement;
      const openSubBtn = el?.closest?.('[data-open-subagent-id]');
      if (openSubBtn) {
        const subId = openSubBtn.getAttribute('data-open-subagent-id');
        if (subId && typeof onSelectSubagent === 'function') onSelectSubagent(subId);
        return;
      }
      const subBtn = el?.closest?.('[data-subagent-id]');
      const subId = subBtn?.getAttribute('data-subagent-id');
      if (subId) {
        expandedSubagentId = expandedSubagentId === subId ? null : subId;
        renderPopover(true);
      }
    });

    function renderTriggers() {
      const main = sessionData?.main;
      const sub = sessionData?.subagentSummary;
      const wl = main?.waterline || contextState.data?.waterline;
      const sig = JSON.stringify([
        currentTheme,
        styles.getPaletteKey(currentPalette),
        isSubagentCard,
        main?.shortModel || '',
        Boolean(main?.isRunning),
        main?.steps ?? 0,
        sessionData?.totalTokens ?? null,
        sessionData?.totalCost?.costUsd ?? null,
        main?.outputSpeedTps ?? null,
        main?.latestSpeedTps ?? null,
        wl?.usedTokens ?? null,
        wl?.contextLimit ?? null,
        wl?.ratio ?? null,
        wl?.level ?? null,
        wl?.isEstimated ?? false,
        main?.compaction?.count ?? 0,
        sub?.runningCount ?? 0,
        sub?.totalCount ?? 0
      ]);
      if (sig === lastTriggerSig) return;
      lastTriggerSig = sig;

      const subModelFallback = main?.shortModel || (main?.primaryModel?.displayName ? styles.shortenModelLabel(main.primaryModel.displayName) : '');
      if (slotSubModel) {
        const showModelPill = isSubagentCard && Boolean(subModelFallback);
        slotSubModel.textContent = showModelPill ? subModelFallback : '';
        slotSubModel.hidden = !showModelPill;
        if (showModelPill) {
          slotSubModel.setAttribute('data-tip', main.primaryModel?.displayNameWithEffort || main.primaryModel?.displayName || subModelFallback);
        } else {
          slotSubModel.removeAttribute?.('data-tip');
        }
      }

      const subCount = isSubagentCard ? 0 : sub?.totalCount || 0;
      const heroTokens = main
        ? (subCount > 0 ? sessionData.totalTokens : (main.totalTokens ?? sessionData.totalTokens))
        : 0;
      const liveSpeed = main ? (main.latestSpeedTps ?? main.outputSpeedTps) : null;
      const hasLiveSpeed =
        liveSpeed !== null && liveSpeed !== undefined && Number.isFinite(Number(liveSpeed)) && Number(liveSpeed) > 0;
      const hasSessionMetrics = Boolean(
        main && (Number(heroTokens) > 0 || hasLiveSpeed || Number(main.steps) > 0)
      );

      if (hasSessionMetrics) {
        const speedText = hasLiveSpeed
          ? `${Math.round(Number(liveSpeed))} t/s`
          : styles.formatTokensOneDecimal(heroTokens);
        slotSessionVal.textContent = speedText;
        btnSession.setAttribute('data-empty', 'false');

        const heroCostStr = styles.formatUsd(
          subCount > 0 ? sessionData.totalCost?.costUsd : main.cost?.costUsd,
          {
            isPriced: subCount > 0 ? sessionData.totalCost?.priced : main.cost?.priced,
            hasUnpriced: subCount > 0 ? sessionData.totalCost?.hasUnpriced : false
          }
        );
        const parts = ['Session', `${styles.formatTokensOneDecimal(heroTokens)} tokens`, heroCostStr];
        if (main.outputSpeedTps !== null && main.outputSpeedTps !== undefined && main.outputSpeedTps > 0) {
          parts.push(`${Math.round(main.outputSpeedTps)} t/s`);
        }
        const tip = parts.join(' · ');
        btnSession.setAttribute('data-tip', tip);
        btnSession.setAttribute('aria-label', tip);
      } else {
        slotSessionVal.textContent = '';
        btnSession.setAttribute('data-empty', 'true');
        const emptyTip = main?.isRunning ? 'Session · Running…' : 'Session stats';
        btnSession.setAttribute('data-tip', emptyTip);
        btnSession.setAttribute('aria-label', emptyTip);
      }

      renderContextTrigger(wl);

      const totalSub = isSubagentCard ? 0 : sub?.totalCount || 0;
      if (totalSub > 0) {
        btnSubagents.setAttribute('data-hidden', 'false');
        btnSubagents.hidden = false;
        slotSubBadge.textContent = sub.hasRunning ? `${sub.runningCount}/${totalSub}` : String(totalSub);
        btnSubagents.setAttribute('data-dim', String(!sub.hasRunning));
        btnSubagents.setAttribute('data-highlight', String(Boolean(sub.hasRunning)));
        const subTip = `Subagents · ${sub.runningCount} active / ${totalSub} total`;
        btnSubagents.setAttribute('data-tip', subTip);
        btnSubagents.setAttribute('aria-label', subTip);
      } else {
        btnSubagents.setAttribute('data-hidden', 'true');
        btnSubagents.hidden = true;
        slotSubBadge.textContent = '0';
        btnSubagents.setAttribute('data-dim', 'true');
        btnSubagents.setAttribute('data-highlight', 'false');
        btnSubagents.setAttribute('data-tip', 'Subagents · None');
        btnSubagents.setAttribute('aria-label', 'Subagents · None');
      }
    }

    function buildSessionCtxKey(main) {
      if (!main) return '';
      return JSON.stringify([
        main.conversationId || '',
        main.steps ?? 0,
        main.currentContextTokens ?? main.waterline?.usedTokens ?? 0,
        main.waterline?.contextLimit ?? null,
        Boolean(main.waterline?.isEstimated),
        main.compaction?.count ?? 0
      ]);
    }

    function updateSession(data) {
      const nextData = data || null;
      const nextConvId = nextData?.main?.conversationId || '';
      const nextCtxKey = buildSessionCtxKey(nextData?.main);
      const convChanged = Boolean(lastSessionConvId && nextConvId && nextConvId !== lastSessionConvId);
      const ctxChanged = nextCtxKey !== lastSessionCtxKey;

      sessionData = nextData;
      lastSessionConvId = nextConvId;
      lastSessionCtxKey = nextCtxKey;

      if (!sessionData || convChanged) {
        contextState = { data: null, loading: false, error: null };
      } else if (ctxChanged && openCard !== 'context') {
        contextState = { data: null, loading: false, error: null };
      }
      renderTriggers();
      if (openCard) renderPopover();
    }

    function updateContext(data, { loading = false, error = null, reset = false } = {}) {
      contextState = {
        data: reset ? (data || null) : (data || contextState.data),
        loading,
        error
      };
      if (reset || data?.waterline) renderTriggers();
      if (openCard === 'context') renderPopover();
    }

    function setTheme(nextTheme, nextPalette = null) {
      const res = uiKit.syncHostThemeVars(host, currentTheme, currentPalette, nextTheme, nextPalette, styles);
      if (!res.changed) return;
      currentTheme = res.theme;
      currentPalette = res.palette;
      renderTriggers();
      if (openCard) renderPopover(true);
    }

    function setDensity(tier) {
      const valid =
        tier === 'compact' || tier === 'tight' || tier === 'icons' || tier === 'minimal' ? tier : 'full';
      rowEl.setAttribute('data-density', valid);
      rowEl.setAttribute('data-compact', String(valid !== 'full'));
    }

    return {
      host,
      shadow,
      updateSession,
      updateContext,
      setTheme,
      getTheme: () => currentTheme,
      setDensity,
      setCompact: (flag) => setDensity(flag ? 'compact' : 'full'),
      setFallbackRow: (flag) => rowEl.setAttribute('data-fallback', String(Boolean(flag))),
      setSubagentCard: (flag) => {
        const next = Boolean(flag);
        if (isSubagentCard === next) return;
        isSubagentCard = next;
        if (isSubagentCard && openCard === 'subagents') close();
        renderTriggers();
        if (openCard) renderPopover(true);
      },
      setFocused: (flag) => rowEl.setAttribute('data-focused', String(Boolean(flag))),
      openCard: openCardNamed,
      close,
      getOpenCard: () => openCard,
      reposition,
      dispose: () => {
        hideTip();
        stopCacheWindowTimer();
        close();
        host.remove();
      }
    };
  }

  return {
    attachShadowIsolation: uiKit.attachShadowIsolation,
    syncPopoverLayer: uiKit.syncPopoverLayer,
    createSubagentTimelineBadge,
    createComposerBar
  };
});
