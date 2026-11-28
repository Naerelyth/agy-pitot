(function (root, factory) {
  const mod =
    typeof module === 'object' && module.exports
      ? { styles: require('./styles'), uiKit: require('./ui-kit') }
      : { styles: root.__AgyPitotModules.styles, uiKit: root.__AgyPitotModules.uiKit };
  const api = factory(mod.styles, mod.uiKit);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.topbarBar = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (styles, uiKit) {
  'use strict';

  function getQuotaColor(percent, palette) {
    if (percent !== null && percent !== undefined && Number.isFinite(Number(percent))) {
      const p = Number(percent);
      if (p < 15) return palette.contextLevels.red;
      if (p < 30) return palette.contextLevels.orange;
    }
    return palette.iceBlue;
  }

  function parseTierPresentation(profile) {
    const full = String(profile?.planFullName || '').trim();
    const short = String(profile?.planBadge || '').trim();
    const raw = full || short;
    if (!raw) return { name: '', multiplier: '', style: '', title: '' };

    const multMatch = raw.match(/\(\s*(\d+x)\s*\)|\b(\d+x)\b/i);
    const multiplier = multMatch ? (multMatch[1] || multMatch[2]).toLowerCase() : '';
    const cleanedName = raw
      .replace(/\s*\(\s*\d+x\s*\)\s*/gi, ' ')
      .replace(/\s+\d+x\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    const name = cleanedName || short || raw;

    const hint = `${full} ${short}`.toLowerCase();
    let style = 'default';
    if (/ultra/.test(hint)) {
      style = multiplier === '20x' ? 'ultra20' : multiplier === '5x' ? 'ultra5' : 'ultra';
    } else if (/\bpro\b/.test(hint)) {
      style = 'pro';
    } else if (/plus/.test(hint)) {
      style = 'plus';
    } else if (/team/.test(hint)) {
      style = 'team';
    } else if (/free/.test(hint)) {
      style = 'free';
    }

    return { name, multiplier, style, title: full || short };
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

  function createTopbarBar({
    doc = document,
    win = typeof window !== 'undefined' ? window : null,
    theme = 'dark',
    palette = null,
    onOpenPanel,
    onRefreshQuota,
    onRequestUsage,
    isAnyPopoverOpen = null
  } = {}) {
    let currentTheme = styles.normalizeTheme(theme);
    let currentPalette = palette || styles.getThemeColors(currentTheme);

    const host = doc.createElement('div');
    host.id = 'agy-pitot-topbar';
    host.setAttribute('data-theme', currentTheme);
    host.style.display = 'inline-flex';
    host.style.alignItems = 'center';
    host.style.flexShrink = '0';
    host.style.height = '28px';
    host.style.lineHeight = '1';
    styles.applyPaletteCssVars(host, currentTheme, currentPalette);
    const shadow = host.attachShadow({ mode: 'open' });
    uiKit.attachShadowIsolation(shadow);

    uiKit.setHtml(
      shadow,
      `
      <style>${styles.SHARED_CSS}${styles.TOPBAR_CSS}</style>
      <div class="agt-topbar-group" data-placement="right">
        <button type="button" class="agt-topbar-trigger" data-trigger="telemetry" aria-expanded="false" aria-label="Quota & Usage">
          <span class="agt-ring-slot" data-slot="ring-5h">${styles.buildDualArcGaugeSvg({ size: 24, fraction5h: 0, fraction7d: 0, color5h: currentPalette.iceBlue, color7d: currentPalette.iceBlue })}</span>
        </button>
      </div>
      <div class="agt-popover" popover="manual" data-open="false" hidden></div>
      <div class="agt-tip agt-tb-tip" role="tooltip" popover="manual" data-open="false" data-multiline="false" hidden></div>
    `
    );

    const groupEl = shadow.querySelector('.agt-topbar-group');
    const btnTrigger = shadow.querySelector('[data-trigger="telemetry"]');
    const slotRing5h = shadow.querySelector('[data-slot="ring-5h"]');
    const popoverEl = shadow.querySelector('.agt-popover');
    const tipEl = shadow.querySelector('.agt-tb-tip');

    let placement = 'right';
    let isOpen = false;
    let activeTab = 'quota';
    let period = '7D';
    let selectedDateKey = null;
    let hoveredDateKey = null;
    let focusArc = null;

    let quotaState = { data: null, loading: false, error: null };
    let todayData = null;
    let usageState = { data: null, profile: null, loading: false, error: null };
    let activeProfile = null;

    function applyIncomingProfile(next) {
      if (!next || typeof next !== 'object') return;
      const hasContent = Boolean(
        next.name || next.email || next.planFullName || next.planBadge || next.avatarDataUrl || next.initials
      );
      if (!hasContent) return;
      const sameAccount = !activeProfile || !next.email || !activeProfile.email || next.email === activeProfile.email;
      const hasNextTier = Boolean(next.planFullName || next.planBadge);
      activeProfile = {
        name: next.name || (sameAccount ? activeProfile?.name : '') || '',
        email: next.email || (sameAccount ? activeProfile?.email : '') || '',
        initials: next.initials || (sameAccount ? activeProfile?.initials : '') || '',
        avatarDataUrl:
          next.avatarDataUrl !== undefined && next.avatarDataUrl !== null
            ? next.avatarDataUrl
            : sameAccount
              ? activeProfile?.avatarDataUrl || null
              : null,
        planFullName: hasNextTier ? next.planFullName || '' : (sameAccount ? activeProfile?.planFullName || '' : ''),
        planBadge: hasNextTier ? next.planBadge || '' : (sameAccount ? activeProfile?.planBadge || '' : '')
      };
    }

    function setPlacement(nextPlacement) {
      placement =
        nextPlacement === 'left' || nextPlacement === 'after-title' ? nextPlacement : 'right';
      if (groupEl) groupEl.setAttribute('data-placement', placement);
    }

    function syncExpandedAttrs() {
      btnTrigger.setAttribute('aria-expanded', String(isOpen));
    }

    function isPopupBlockingTips() {
      return Boolean(isOpen || (typeof isAnyPopoverOpen === 'function' && isAnyPopoverOpen()));
    }

    function syncArcFocusDom() {
      const activeFocus = isPopupBlockingTips() ? null : focusArc;
      const applyState = (el, key) => {
        if (!el) return;
        if (activeFocus === key) {
          el.setAttribute('data-hovered', 'true');
          el.removeAttribute?.('data-muted');
        } else if (activeFocus) {
          el.removeAttribute?.('data-hovered');
          el.setAttribute('data-muted', 'true');
        } else {
          el.removeAttribute?.('data-hovered');
          el.removeAttribute?.('data-muted');
        }
      };
      applyState(slotRing5h?.querySelector?.('[data-arc="5h"]'), '5h');
      applyState(slotRing5h?.querySelector?.('[data-arc="7d"]'), '7d');
    }

    function buildCapsuleTipText(arc) {
      const q = quotaState.data;
      const w5 = q?.summaryRings?.window5h || null;
      const w7 = q?.summaryRings?.window7d || null;
      const has5 = w5 && w5.percent !== null && w5.percent !== undefined;
      const has7 = w7 && w7.percent !== null && w7.percent !== undefined;
      if (arc === '7d') {
        if (has7) return `Weekly · ${w7.percent}% left`;
        if (has5) return `5-hour · ${w5.percent}% left`;
      } else {
        if (has5) return `5-hour · ${w5.percent}% left`;
        if (has7) return `Weekly · ${w7.percent}% left`;
      }
      if (todayData && todayData.totalTokens !== null && todayData.totalTokens !== undefined) {
        return `Today · ${styles.formatTokensCompact(todayData.totalTokens)}`;
      }
      return 'Quota & Usage';
    }

    function hideTriggerTip() {
      const hadFocus = focusArc !== null;
      focusArc = null;
      if (hadFocus) syncArcFocusDom();
      uiKit.hideTooltipEl(tipEl);
    }

    function showTriggerTip(nextFocus) {
      if (!tipEl || isPopupBlockingTips()) {
        hideTriggerTip();
        return;
      }
      const prevFocus = focusArc;
      focusArc = nextFocus === '7d' ? '7d' : '5h';
      if (prevFocus !== focusArc) syncArcFocusDom();

      const text = buildCapsuleTipText(focusArc);
      uiKit.showAnchoredTooltip(tipEl, btnTrigger, text, win, { topThreshold: 48, maxEstWidth: 260 });
    }

    function syncTriggerTooltip() {
      const q = quotaState.data;
      const w5 = q?.summaryRings?.window5h || null;
      const w7 = q?.summaryRings?.window7d || null;
      const parts = [];
      if (w5 || w7) {
        const poolName = (w5?.poolTitle || w7?.poolTitle || '').replace(/\s+models?$/i, '');
        const qBits = [];
        if (w5 && w5.percent !== null && w5.percent !== undefined) {
          qBits.push(`5h ${w5.percent}%${w5.countdown && w5.countdown !== '—' ? ` (${w5.countdown})` : ''}`);
        }
        if (w7 && w7.percent !== null && w7.percent !== undefined) {
          qBits.push(`7d ${w7.percent}%${w7.countdown && w7.countdown !== '—' ? ` (${w7.countdown})` : ''}`);
        }
        if (qBits.length) parts.push(`Quota${poolName ? ` (${poolName})` : ''}: ${qBits.join(' · ')}`);
      }
      if (todayData && todayData.totalTokens !== null && todayData.totalTokens !== undefined) {
        parts.push(`Today: ${styles.formatTokensCompact(todayData.totalTokens)} tokens`);
      }
      const label = parts.length ? parts.join(' | ') : 'Quota & Usage';
      btnTrigger.setAttribute('aria-label', label);
      btnTrigger.removeAttribute?.('title');
      if (focusArc && !isPopupBlockingTips()) showTriggerTip(focusArc);
    }

    function reposition() {
      if (!isOpen || !popoverEl) return;
      const rect = btnTrigger?.getBoundingClientRect?.();
      const vw = win?.innerWidth || 1200;
      if (!rect || (rect.width === 0 && rect.height === 0)) return;
      const panelW = 388;
      const isLeftAligned = placement === 'left' || placement === 'after-title';
      const desiredLeft = isLeftAligned ? rect.left : rect.right - panelW;
      const left = Math.max(8, Math.min(vw - panelW - 8, desiredLeft));
      const top = Math.max(8, rect.bottom + 6);
      popoverEl.style.left = `${Math.round(left)}px`;
      popoverEl.style.top = `${Math.round(top)}px`;
      popoverEl.style.bottom = 'auto';
      uiKit.syncPopoverLayer(popoverEl, true);
    }

    function resolveProfile() {
      const p = activeProfile || quotaState.data?.profile || usageState.profile || {};
      return {
        name: p.name || 'Account',
        email: p.email || '',
        initials: p.initials || '?',
        avatarDataUrl: p.avatarDataUrl || null,
        planFullName: p.planFullName || '',
        planBadge: p.planBadge || ''
      };
    }

    function renderAccountHeader() {
      const profile = resolveProfile();
      const tier = parseTierPresentation(profile);
      const symbolSvg = tier.name ? buildPlanSymbolSvg(tier.style) : '';
      const symbolHtml = symbolSvg
        ? `<span class="agt-plan-symbol" aria-hidden="true">${symbolSvg}</span>`
        : '';
      const multHtml = tier.multiplier
        ? `<span class="agt-plan-mult agt-num">${styles.escapeHtml(tier.multiplier)}</span>`
        : '';
      const badgeAttrs = [
        `data-plan="${styles.escapeHtml(tier.style)}"`,
        symbolHtml ? 'data-has-icon="true"' : '',
        multHtml ? 'data-has-mult="true"' : ''
      ]
        .filter(Boolean)
        .join(' ');
      const badgeHtml = tier.name
        ? `<span class="agt-plan-badge" ${badgeAttrs}>${symbolHtml}<span class="agt-plan-name">${styles.escapeHtml(tier.name)}</span>${multHtml}</span>`
        : '';
      const avatarHtml = profile.avatarDataUrl
        ? `<img class="agt-avatar" src="${styles.escapeHtml(profile.avatarDataUrl)}" alt="avatar"/>`
        : `<span class="agt-avatar">${styles.escapeHtml(profile.initials || '?')}</span>`;

      return `
        <div class="agt-account-head">
          <div class="agt-profile">
            ${avatarHtml}
            <div class="agt-profile-info">
              <div class="agt-profile-name">${styles.escapeHtml(profile.name)}</div>
              <div class="agt-profile-mail">${styles.escapeHtml(profile.email || 'Antigravity Desktop')}</div>
            </div>
          </div>
          ${badgeHtml}
        </div>
      `;
    }

    function renderPanelHeader() {
      const q = quotaState.data;
      const tabsHtml = `
        <div class="agt-tab-seg">
          <button type="button" class="agt-tab-btn" data-tab="quota" data-active="${String(activeTab === 'quota')}">Quota</button>
          <button type="button" class="agt-tab-btn" data-tab="usage" data-active="${String(activeTab === 'usage')}">Usage</button>
        </div>
      `;

      let rightHtml;
      if (activeTab === 'quota') {
        const updatedTxt = q?.updatedAtMs ? `Updated ${styles.formatTimeHHMM(q.updatedAtMs)}` : '—';
        rightHtml = `
          <span class="agt-muted agt-num agt-updated-lbl">${styles.escapeHtml(updatedTxt)}</span>
          <button type="button" class="agt-icon-btn" data-action="refresh-quota" aria-label="Refresh quota" data-tip="Refresh quota">↻</button>
        `;
      } else {
        const PERIOD_LABELS = { '7D': '7 Days', '30D': '30 Days', ALL: 'All' };
        const segHtml = ['7D', '30D', 'ALL']
          .map(
            (p) =>
              `<button type="button" class="agt-seg-btn" data-period="${p}" data-active="${String(period === p)}">${PERIOD_LABELS[p]}</button>`
          )
          .join('');
        rightHtml = `<div class="agt-seg">${segHtml}</div>`;
      }

      return `
        <div class="agt-panel-head">
          <div class="agt-head-left">${tabsHtml}</div>
          <div class="agt-head-right">${rightHtml}</div>
        </div>
      `;
    }

    function renderQuotaBody() {
      const q = quotaState.data;
      const palette = currentPalette;

      if (quotaState.loading && !q) return `<div class="agt-sec agt-muted">Loading quota…</div>`;
      if (quotaState.error && !q) return `<div class="agt-sec agt-muted">${styles.escapeHtml(quotaState.error)}</div>`;

      const activePoolKey =
        q?.summaryRings?.window5h?.poolKey || q?.summaryRings?.window7d?.poolKey || null;

      if (!(q?.pools || []).length) return `<div class="agt-sec agt-muted">No quota pools reported</div>`;

      return q.pools
        .map((pool) => {
          const isActivePool = activePoolKey && pool.poolKey === activePoolKey;
          const activeDot = isActivePool
            ? `<span class="agt-dot" style="background:${palette.iceBlue};" title="Active pool"></span>`
            : '';

          const winList = [pool.bucket5h, pool.bucket7d].filter(Boolean);
          const bars = (winList.length ? winList : pool.buckets)
            .map((b) => {
              const pct = b.percent !== null && b.percent !== undefined ? b.percent : null;
              const fillW = pct !== null ? Math.max(0, Math.min(100, pct)) : 0;
              const barColor = getQuotaColor(pct, palette);
              const pctStr = pct !== null ? `${pct}%` : '—';
              const pctTone =
                pct !== null && pct < 15 ? 'risk' : pct !== null && pct < 30 ? 'warn' : '';
              const hasCountdown = Boolean(b.countdown && b.countdown !== '—');
              const resetWord = hasCountdown && b.countdown !== 'Resetting' ? 'Resets in' : '';
              const resetTime = hasCountdown ? b.countdown : '';
              const resetPhraseHtml = resetWord
                ? `<span class="agt-q-phrase"><span class="agt-q-word">${styles.escapeHtml(resetWord)}</span><span class="agt-q-time">${styles.escapeHtml(resetTime)}</span></span>`
                : resetTime
                  ? `<span class="agt-q-phrase"><span class="agt-q-time">${styles.escapeHtml(resetTime)}</span></span>`
                  : '<span class="agt-q-phrase"></span>';
              const winIconSvg = buildQuotaWindowIconSvg(b);
              const winIconHtml = winIconSvg
                ? `<span class="agt-win-icon" aria-hidden="true">${winIconSvg}</span>`
                : '';
              return `
                <div class="agt-win-row">
                  <div class="agt-win-top">
                    <span class="agt-win-lbl">${winIconHtml}<span>${styles.escapeHtml(b.label)}</span></span>
                    <span class="agt-quota-meta agt-num">
                      ${resetPhraseHtml}
                      <span class="agt-q-pct"${pctTone ? ` data-tone="${pctTone}"` : ''}>${pctStr}</span>
                    </span>
                  </div>
                  <div class="agt-bar-track"><div class="agt-bar-fill" style="width:${fillW}%;background:${barColor};"></div></div>
                </div>
              `;
            })
            .join('');

          const lastResetStr = pool.weeklyCycle?.lastResetAtMs
            ? styles.formatMonthDayTime(pool.weeklyCycle.lastResetAtMs)
            : '—';

          let rightFootHtml = '';
          const cu = pool.cycleUsage;
          if (cu && cu.totalTokens > 0) {
            const tokStr = styles.formatTokensOneDecimal(cu.totalTokens);
            const isUnpriced = !(cu.isPriced && cu.costUsd !== null);
            const costStr = !isUnpriced
              ? `~${styles.formatUsd(cu.costUsd, { isPriced: true, hasUnpriced: cu.hasUnpriced })}`
              : 'Unpriced';
            const usageTip = cu.hasUnpriced
              ? 'Local usage since last reset · Includes unpriced model calls'
              : 'Local usage since last reset';
            rightFootHtml = `<span class="agt-pool-usage agt-num" data-tip="${styles.escapeHtml(usageTip)}"><span class="agt-pu-tok">${styles.escapeHtml(tokStr)}</span><span class="agt-pu-cost"${isUnpriced ? ' data-unpriced="true"' : ''}>${styles.escapeHtml(costStr)}</span></span>`;
          } else {
            rightFootHtml = `<span class="agt-pu-empty" data-tip="Local usage since last reset">No usage</span>`;
          }

          const footHtml =
            pool.bucket7d || pool.weeklyCycle || pool.cycleUsage
              ? `<div class="agt-pool-foot agt-num">
                   <span class="agt-muted">Last reset: ${styles.escapeHtml(lastResetStr)}</span>
                   ${rightFootHtml}
                 </div>`
              : '';

          return `
            <div class="agt-sec agt-pool-sec">
              <div class="agt-pool-head">
                <span class="agt-pool-title">${activeDot}<span>${styles.escapeHtml(pool.title)}</span></span>
              </div>
              ${bars || '<div class="agt-muted">No window data</div>'}
              ${footHtml}
            </div>
          `;
        })
        .join('');
    }

    function renderHeatmapDetailLine(heatmap) {
      const targetKey = hoveredDateKey || selectedDateKey;
      if (!targetKey) return '<span class="agt-dim">Hover a day · click to filter</span>';
      const day = (heatmap || []).find((d) => d.dateKey === targetKey);
      if (!day) return '';
      const costStr = day.totalTokens === 0
        ? '$0.00'
        : styles.formatUsd(day.costUsd, { isPriced: day.costUsd !== null, hasUnpriced: day.hasUnpriced });
      return `<span class="agt-num">${styles.escapeHtml(styles.formatDateShort(day.dateKey))} · ${styles.formatTokensCompact(day.totalTokens)} tokens · ${styles.escapeHtml(costStr)}</span>`;
    }

    function renderUsageBody() {
      const report = usageState.data;

      if (usageState.loading && !report) return `<div class="agt-sec agt-muted">Scanning local usage…</div>`;
      if (usageState.error && !report) return `<div class="agt-sec agt-muted">${styles.escapeHtml(usageState.error)}</div>`;
      if (!report) return `<div class="agt-sec agt-muted">No usage data</div>`;

      const sum = report.summary || {};
      const dailyAvgVal = sum.dailyAvgTokens !== undefined ? sum.dailyAvgTokens : sum.avg7dTokens;
      const dailyTimeVal = sum.activeDailyTimeMs !== undefined ? sum.activeDailyTimeMs : sum.dailyTimeMs;
      const summaryHtml = `
        <div class="agt-sec agt-summary-5">
          <div class="agt-kpi-row-2">
            <div class="agt-stat-cell" data-hero="true"><div class="agt-stat-lbl">Tokens</div><div class="agt-stat-val agt-num">${styles.formatTokensOneDecimal(sum.tokens)}</div></div>
            <div class="agt-stat-cell" data-hero="true"><div class="agt-stat-lbl">Est. Cost</div><div class="agt-stat-val agt-num">${styles.escapeHtml(styles.formatUsd(sum.estUsd, { isPriced: sum.estUsd !== null, hasUnpriced: sum.hasUnpriced }))}</div></div>
          </div>
          <div class="agt-kpi-row-3">
            <div class="agt-stat-cell"><div class="agt-stat-lbl">Daily Avg</div><div class="agt-stat-val agt-num">${styles.formatTokensOneDecimal(dailyAvgVal)}</div></div>
            <div class="agt-stat-cell"><div class="agt-stat-lbl">Per Chat</div><div class="agt-stat-val agt-num">${styles.formatTokensOneDecimal(sum.avgPerChatTokens)}</div></div>
            <div class="agt-stat-cell"><div class="agt-stat-lbl">Daily Time</div><div class="agt-stat-val agt-num">${styles.formatDurationHm(dailyTimeVal)}</div></div>
          </div>
        </div>
      `;

      const palette = currentPalette;
      const dotsHtml = (report.heatmap || [])
        .map((d) => {
          const color = palette.heatmapRamp[d.level] || palette.heatmapRamp[0];
          const isSel = selectedDateKey === d.dateKey;
          return `<button type="button" class="agt-heat-dot" data-date="${styles.escapeHtml(d.dateKey)}" data-selected="${String(isSel)}" style="background:${color}" title="${styles.escapeHtml(d.dateKey)}"></button>`;
        })
        .join('');

      const maxModelTok = (report.byModel || []).reduce((m, r) => Math.max(m, r.totalTokens), 0);
      const modelsHtml = (report.byModel || []).length
        ? report.byModel
            .map((m) => {
              const barW = maxModelTok > 0 ? Math.max(3, Math.round((m.totalTokens / maxModelTok) * 100)) : 0;
              const usdStr = styles.formatUsd(m.costUsd, { isPriced: m.isPriced });
              const isUnpriced = usdStr === 'Unpriced';
              return `
                <div class="agt-model-row">
                  <div class="agt-model-top">
                    <span>${styles.escapeHtml(m.displayName)}</span>
                    <span class="agt-usage-meta agt-num">
                      <span class="agt-u-tok">${styles.formatTokensOneDecimal(m.totalTokens)}</span>
                      <span class="agt-u-usd"${isUnpriced ? ' data-unpriced="true"' : ''}>${styles.escapeHtml(usdStr)}</span>
                    </span>
                  </div>
                  <div class="agt-bar-track"><div class="agt-bar-fill" style="width:${barW}%"></div></div>
                </div>
              `;
            })
            .join('')
        : '<div class="agt-muted">No model activity in period</div>';

      const topHtml = (report.topSessions || []).length
        ? report.topSessions
            .map((t) => {
              const subTag = t.subagentCount > 0 ? ` · +${t.subagentCount} sub` : '';
              const usdStr = styles.formatUsd(t.costUsd, { isPriced: t.isPriced, hasUnpriced: t.hasUnpriced });
              const isUnpriced = usdStr === 'Unpriced';
              return `
                <div class="agt-top-item">
                  <div class="agt-top-main">
                    <div class="agt-top-title" title="${styles.escapeHtml(t.title)}">${styles.escapeHtml(t.title)}</div>
                    <div class="agt-top-sub">${styles.escapeHtml(t.primaryModel?.displayName || 'Unknown')}${subTag}</div>
                  </div>
                  <span class="agt-usage-meta agt-num">
                    <span class="agt-u-tok">${styles.formatTokensOneDecimal(t.totalTokens)}</span>
                    <span class="agt-u-usd"${isUnpriced ? ' data-unpriced="true"' : ''}>${styles.escapeHtml(usdStr)}</span>
                  </span>
                </div>
              `;
            })
            .join('')
        : '<div class="agt-muted">No sessions in selection</div>';

      const dayFilterPill = selectedDateKey
        ? `<span class="agt-badge"><span>${styles.escapeHtml(styles.formatDateShort(selectedDateKey))}</span><button type="button" class="agt-badge-close" data-action="clear-day">×</button></span>`
        : '';

      return `
        ${summaryHtml}
        <div class="agt-sec">
          <div class="agt-sec-head">
            <span>Token Activity</span>
            <span class="agt-sec-head-muted" data-slot="heat-detail">${renderHeatmapDetailLine(report.heatmap)}</span>
          </div>
          <div class="agt-dots">${dotsHtml}</div>
        </div>
        <div class="agt-sec">
          <div class="agt-sec-head"><span>Model Breakdown</span><span class="agt-sec-head-actions">${dayFilterPill}<span class="agt-est-tag">Est. Cost (USD)</span></span></div>
          <div class="agt-model-list">${modelsHtml}</div>
        </div>
        <div class="agt-sec">
          <div class="agt-sec-head"><span>Top 3 Sessions</span>${dayFilterPill}</div>
          <div class="agt-top-list">${topHtml}</div>
        </div>
      `;
    }

    function renderPopover({ resetScroll = false } = {}) {
      if (!isOpen) {
        uiKit.syncPopoverLayer(popoverEl, false);
        popoverEl.setAttribute('data-open', 'false');
        popoverEl.hidden = true;
        uiKit.setHtml(popoverEl, '');
        syncExpandedAttrs();
        return;
      }
      const prevBody = popoverEl.querySelector?.('.agt-panel-body');
      const prevScroll = resetScroll ? 0 : prevBody?.scrollTop || popoverEl.scrollTop || 0;
      const bodyHtml = activeTab === 'quota' ? renderQuotaBody() : renderUsageBody();
      uiKit.setHtml(
        popoverEl,
        `<div class="agt-panel">${renderAccountHeader()}${renderPanelHeader()}<div class="agt-panel-body">${bodyHtml}</div></div>`
      );
      popoverEl.hidden = false;
      popoverEl.setAttribute('data-open', 'true');
      const nextBody = popoverEl.querySelector?.('.agt-panel-body');
      if (nextBody) nextBody.scrollTop = prevScroll;
      syncExpandedAttrs();
      reposition();
      uiKit.syncPopoverLayer(popoverEl, true);
    }

    function openPanelNamed(name = null) {
      hideTriggerTip();
      const requestedTab = name === 'quota' || name === 'usage' ? name : null;
      if (requestedTab) {
        if (isOpen && activeTab === requestedTab) {
          close();
          return;
        }
        activeTab = requestedTab;
        isOpen = true;
      } else {
        if (isOpen) {
          close();
          return;
        }
        isOpen = true;
      }
      if (typeof onOpenPanel === 'function') onOpenPanel(activeTab);
      renderPopover({ resetScroll: true });
      if (activeTab === 'usage' && typeof onRequestUsage === 'function') {
        onRequestUsage({ period, selectedDateKey });
      }
    }

    function close() {
      hideTriggerTip();
      if (!isOpen) return;
      isOpen = false;
      hoveredDateKey = null;
      renderPopover();
    }

    function handleTriggerPointerHover(e) {
      if (isPopupBlockingTips()) {
        hideTriggerTip();
        return;
      }
      if (e?.pointerType === 'touch') return;
      const rect = btnTrigger?.getBoundingClientRect?.();
      let nextArc = '5h';
      if (rect && rect.height > 0 && e && Number.isFinite(e.clientY)) {
        if (rect.width > 0 && Number.isFinite(e.clientX)) {
          const x = ((e.clientX - rect.left) / rect.width) * 32 - 16;
          const y = ((e.clientY - rect.top) / rect.height) * 32 - 16;
          const deg = Math.abs((180 * Math.atan2(x, -y)) / Math.PI);
          if (deg <= 60) nextArc = '5h';
          else if (deg >= 72) nextArc = '7d';
          else nextArc = focusArc || (y >= 0 ? '7d' : '5h');
        } else {
          nextArc = e.clientY >= rect.top + rect.height / 2 ? '7d' : '5h';
        }
      }
      showTriggerTip(nextArc);
    }

    btnTrigger.addEventListener('click', () => openPanelNamed(null));
    btnTrigger.addEventListener('pointerover', handleTriggerPointerHover);
    btnTrigger.addEventListener('pointermove', handleTriggerPointerHover);
    btnTrigger.addEventListener('pointerout', (e) => {
      if (!e?.relatedTarget || !btnTrigger.contains?.(e.relatedTarget)) hideTriggerTip();
    });
    btnTrigger.addEventListener('pointerleave', hideTriggerTip);

    popoverEl.addEventListener('click', (e) => {
      const target = e?.target;
      const el = target && typeof target.closest === 'function' ? target : target?.parentElement;
      if (!el) return;

      const tabBtn = el.closest('[data-tab]');
      if (tabBtn) {
        const nextTab = tabBtn.getAttribute('data-tab');
        if ((nextTab === 'quota' || nextTab === 'usage') && nextTab !== activeTab) {
          activeTab = nextTab;
          hoveredDateKey = null;
          renderPopover({ resetScroll: true });
          if (activeTab === 'usage' && typeof onRequestUsage === 'function') {
            onRequestUsage({ period, selectedDateKey });
          }
        }
        return;
      }

      if (el.closest('[data-action="refresh-quota"]') && typeof onRefreshQuota === 'function') {
        hideTriggerTip();
        onRefreshQuota();
        return;
      }

      const periodBtn = el.closest('[data-period]');
      if (periodBtn) {
        const nextPeriod = periodBtn.getAttribute('data-period');
        if (nextPeriod && nextPeriod !== period) {
          period = nextPeriod;
          selectedDateKey = null;
          hoveredDateKey = null;
          if (typeof onRequestUsage === 'function') onRequestUsage({ period, selectedDateKey: null });
          renderPopover();
        }
        return;
      }

      if (el.closest('[data-action="clear-day"]')) {
        selectedDateKey = null;
        hoveredDateKey = null;
        if (typeof onRequestUsage === 'function') onRequestUsage({ period, selectedDateKey: null });
        renderPopover();
        return;
      }

      const dotBtn = el.closest('.agt-heat-dot');
      if (dotBtn) {
        const dk = dotBtn.getAttribute('data-date');
        const nextSelected = selectedDateKey === dk ? null : dk;
        selectedDateKey = nextSelected;
        if (nextSelected && period === '7D') {
          const hm = usageState.data?.heatmap || [];
          const sevenDayStart = hm.length >= 7 ? hm[hm.length - 7]?.dateKey : null;
          if (sevenDayStart && nextSelected < sevenDayStart) period = '30D';
        }
        if (typeof onRequestUsage === 'function') onRequestUsage({ period, selectedDateKey });
        renderPopover();
      }
    });

    popoverEl.addEventListener('pointerover', (e) => {
      if (!isOpen) return;
      const target = e?.target;
      const el = target && typeof target.closest === 'function' ? target : target?.parentElement;
      const tipOwner = el?.closest?.('[data-tip]');
      const text = tipOwner?.getAttribute?.('data-tip');
      if (text) {
        uiKit.showAnchoredTooltip(tipEl, tipOwner, text, win, {
          topThreshold: 44,
          maxEstWidth: 320,
          containerEl: popoverEl
        });
      }
    });

    popoverEl.addEventListener('pointerout', (e) => {
      if (!isOpen) return;
      const rel = e?.relatedTarget;
      const relEl = rel && typeof rel.closest === 'function' ? rel : rel?.parentElement;
      if (!relEl?.closest?.('[data-tip]')) hideTriggerTip();
    });

    popoverEl.addEventListener('mouseover', (e) => {
      if (!isOpen || activeTab !== 'usage') return;
      const dotBtn = e?.target?.closest?.('.agt-heat-dot');
      const dk = dotBtn?.getAttribute('data-date');
      if (dk && dk !== hoveredDateKey) {
        hoveredDateKey = dk;
        const detailEl = popoverEl.querySelector('[data-slot="heat-detail"]');
        if (detailEl) uiKit.setHtml(detailEl, renderHeatmapDetailLine(usageState.data?.heatmap));
      }
    });

    popoverEl.addEventListener('mouseout', (e) => {
      if (!isOpen || activeTab !== 'usage' || !hoveredDateKey) return;
      if (!e?.relatedTarget?.closest?.('.agt-dots')) {
        hoveredDateKey = null;
        const detailEl = popoverEl.querySelector('[data-slot="heat-detail"]');
        if (detailEl) uiKit.setHtml(detailEl, renderHeatmapDetailLine(usageState.data?.heatmap));
      }
    });

    function renderQuotaRings() {
      const palette = currentPalette;
      const w5 = quotaState.data?.summaryRings?.window5h || null;
      const w7 = quotaState.data?.summaryRings?.window7d || null;
      uiKit.setHtml(
        slotRing5h,
        styles.buildDualArcGaugeSvg({
          size: 24,
          fraction5h: w5 ? w5.remainingFraction : 0,
          fraction7d: w7 ? w7.remainingFraction : 0,
          color5h: getQuotaColor(w5?.percent ?? null, palette),
          color7d: getQuotaColor(w7?.percent ?? null, palette),
          focusArc: isPopupBlockingTips() ? null : focusArc
        })
      );
      syncTriggerTooltip();
    }

    function updateQuota(snap, { loading = false, error = null } = {}) {
      quotaState = { data: snap || quotaState.data, loading, error };
      if (snap?.profile) applyIncomingProfile(snap.profile);
      renderQuotaRings();
      if (isOpen) renderPopover();
    }

    function updateToday(today) {
      todayData = today || null;
      syncTriggerTooltip();
    }

    function updateUsage(report, { profile = null, loading = false, error = null } = {}) {
      if (profile) applyIncomingProfile(profile);
      usageState = {
        data: report || usageState.data,
        profile: profile || usageState.profile,
        loading,
        error
      };
      if (report?.today) updateToday(report.today);
      if (isOpen && (activeTab === 'usage' || profile)) renderPopover();
    }

    function setTheme(nextTheme, nextPalette = null) {
      const res = uiKit.syncHostThemeVars(host, currentTheme, currentPalette, nextTheme, nextPalette, styles);
      if (!res.changed) return;
      currentTheme = res.theme;
      currentPalette = res.palette;
      renderQuotaRings();
      if (isOpen) renderPopover();
    }

    return {
      host,
      shadow,
      setPlacement,
      setTheme,
      getTheme: () => currentTheme,
      updateQuota,
      updateToday,
      updateUsage,
      openPanel: openPanelNamed,
      close,
      getOpenPanel: () => (isOpen ? activeTab : null),
      getState: () => ({ period, selectedDateKey, activeTab }),
      reposition,
      dispose: () => {
        close();
        host.remove();
      }
    };
  }

  return { createTopbarBar };
});
