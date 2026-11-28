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

  function getQuotaTone(percent) {
    if (percent !== null && percent !== undefined && Number.isFinite(Number(percent))) {
      const p = Number(percent);
      if (p < 15) return 'risk';
      if (p < 30) return 'warn';
    }
    return 'calm';
  }

  function resolveTightestPercent(w5, w7) {
    const p5 =
      w5 && w5.percent !== null && w5.percent !== undefined && Number.isFinite(Number(w5.percent))
        ? Math.round(Number(w5.percent))
        : null;
    const p7 =
      w7 && w7.percent !== null && w7.percent !== undefined && Number.isFinite(Number(w7.percent))
        ? Math.round(Number(w7.percent))
        : null;
    if (p5 !== null && p7 !== null) return Math.min(p5, p7);
    return p5 !== null ? p5 : p7;
  }

  function getQuotaColor(percent, palette) {
    const tone = getQuotaTone(percent);
    if (tone === 'risk') return palette.contextLevels.red;
    if (tone === 'warn') return palette.contextLevels.orange;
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
    } else if (/team|enterprise|code assist/.test(hint)) {
      style = 'team';
    } else if (/starter/.test(hint)) {
      style = 'starter';
    } else if (/free|standard|legacy/.test(hint)) {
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
        <button type="button" class="agt-topbar-trigger" data-trigger="telemetry" data-has-pct="false" data-alert="calm" aria-expanded="false" aria-label="Quota & Usage">
          <span class="agt-ring-slot" data-slot="ring-5h">${styles.buildDualArcGaugeSvg({ fraction5h: 0, fraction7d: 0 })}</span>
          <span class="agt-tb-pct agt-num" data-slot="tb-pct" hidden></span>
        </button>
      </div>
      <div class="agt-popover" popover="manual" data-open="false" hidden></div>
      <div class="agt-tip agt-tb-tip" role="tooltip" popover="manual" data-open="false" data-multiline="false" hidden></div>
    `
    );

    const groupEl = shadow.querySelector('.agt-topbar-group');
    const btnTrigger = shadow.querySelector('[data-trigger="telemetry"]');
    const slotRing5h = shadow.querySelector('[data-slot="ring-5h"]');
    const slotPct = shadow.querySelector('[data-slot="tb-pct"]');
    const popoverEl = shadow.querySelector('.agt-popover');
    const tipEl = shadow.querySelector('.agt-tb-tip');

    let placement = 'right';
    let isOpen = false;
    let activeTab = 'quota';
    let period = '7D';
    let selectedDateKey = null;
    let hoveredDateKey = null;
    let isTriggerHovered = false;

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
      const activeHover = isTriggerHovered && !isPopupBlockingTips();
      for (const key of ['5h', '7d']) {
        const el = slotRing5h?.querySelector?.(`[data-arc="${key}"]`);
        if (!el) continue;
        if (activeHover) el.setAttribute('data-hovered', 'true');
        else el.removeAttribute?.('data-hovered');
      }
    }

    function buildCapsuleTipText() {
      const q = quotaState.data;
      const w5 = q?.summaryRings?.window5h || null;
      const w7 = q?.summaryRings?.window7d || null;
      const has5 = w5 && w5.percent !== null && w5.percent !== undefined && Number.isFinite(Number(w5.percent));
      const has7 = w7 && w7.percent !== null && w7.percent !== undefined && Number.isFinite(Number(w7.percent));
      if (has5 && has7) return `5h ${Math.round(Number(w5.percent))}% · Weekly ${Math.round(Number(w7.percent))}%`;
      if (has5) return `5h ${Math.round(Number(w5.percent))}% left`;
      if (has7) return `Weekly ${Math.round(Number(w7.percent))}% left`;
      if (todayData && todayData.totalTokens !== null && todayData.totalTokens !== undefined) {
        return `Today · ${styles.formatTokensCompact(todayData.totalTokens)}`;
      }
      return 'Quota & Usage';
    }

    function hideTriggerTip() {
      const hadHover = isTriggerHovered;
      isTriggerHovered = false;
      if (hadHover) syncArcFocusDom();
      tipEl?.removeAttribute?.('data-native-tb');
      uiKit.hideTooltipEl(tipEl);
    }

    function getTriggerTipAnchorRect() {
      const base = getTriggerAnchorRect();
      if (!base) return null;
      const baseCy = (base.top + base.bottom) / 2;
      const baseCx = (base.left + base.right) / 2;

      const rowEl = host?.parentElement;
      if (rowEl && rowEl.children) {
        for (let i = 0; i < rowEl.children.length; i++) {
          const sib = rowEl.children[i];
          if (!sib || sib === host || sib.hidden) continue;
          const btn =
            sib.tagName === 'BUTTON'
              ? sib
              : typeof sib.querySelector === 'function'
                ? sib.querySelector('button')
                : null;
          if (!btn || btn.hidden || btn.getAttribute?.('aria-hidden') === 'true') continue;
          const sRect = btn.getBoundingClientRect?.();
          if (!sRect || sRect.width <= 0 || sRect.height <= 0) continue;
          const sCy = (sRect.top + sRect.bottom) / 2;
          if (Math.abs(sCy - baseCy) <= 6) {
            return {
              left: base.left,
              right: base.right,
              width: base.width,
              top: sRect.top,
              bottom: sRect.bottom,
              height: sRect.height
            };
          }
        }
      }

      if (groupEl) {
        const gRect = groupEl.getBoundingClientRect?.();
        if (gRect && gRect.width > 0 && gRect.height > 0) {
          const gCx = (gRect.left + gRect.right) / 2;
          const gCy = (gRect.top + gRect.bottom) / 2;
          if (Math.abs(gCx - baseCx) <= 4 && Math.abs(gCy - baseCy) <= 4) {
            return {
              left: base.left,
              right: base.right,
              width: base.width,
              top: gRect.top,
              bottom: gRect.bottom,
              height: gRect.height
            };
          }
        }
      }

      const slotH = Math.max(28, base.height || 0);
      return {
        left: base.left,
        right: base.right,
        width: base.width,
        top: baseCy - slotH / 2,
        bottom: baseCy + slotH / 2,
        height: slotH
      };
    }

    function showTriggerTip() {
      if (!tipEl || isPopupBlockingTips()) {
        hideTriggerTip();
        return;
      }
      const prevHover = isTriggerHovered;
      isTriggerHovered = true;
      if (!prevHover) syncArcFocusDom();

      const text = buildCapsuleTipText();
      const anchorRect = getTriggerTipAnchorRect();
      tipEl.setAttribute('data-native-tb', 'true');
      uiKit.showAnchoredTooltip(tipEl, btnTrigger, text, win, {
        anchorRect,
        side: 'bottom',
        sideOffset: 6,
        edgePad: 6,
        roundByDpr: true,
        maxEstWidth: 320
      });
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
      if (isTriggerHovered && !isPopupBlockingTips()) showTriggerTip();
    }

    function getTriggerAnchorRect() {
      const rawRect = btnTrigger?.getBoundingClientRect?.();
      if (!rawRect || (rawRect.width === 0 && rawRect.height === 0)) return null;
      const unscaled = uiKit.getUnscaledRect(btnTrigger, win) || rawRect;
      if (unscaled !== rawRect && groupEl) {
        const gRect = groupEl.getBoundingClientRect?.();
        if (gRect && gRect.width > 0) {
          const rawCx = (rawRect.left + rawRect.right) / 2;
          const gCx = (gRect.left + gRect.right) / 2;
          if (Math.abs(gCx - rawCx) < 1) {
            const h = Number(btnTrigger?.offsetHeight) > 0 ? Number(btnTrigger.offsetHeight) : unscaled.height;
            const cy = (gRect.top + gRect.bottom) / 2;
            return {
              left: gRect.left,
              right: gRect.right,
              top: cy - h / 2,
              bottom: cy + h / 2,
              width: gRect.width,
              height: h
            };
          }
        }
      }
      return unscaled;
    }

    function reposition() {
      if (!isOpen || !popoverEl) return;
      const rect = getTriggerAnchorRect();
      const vw = win?.innerWidth || 1200;
      if (!rect) return;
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
      if (!targetKey) return '<span class="agt-dim">Hover or click a day</span>';
      const day = (heatmap || []).find((d) => d.dateKey === targetKey);
      if (!day) return '';
      const costStr = day.totalTokens === 0
        ? '$0.00'
        : styles.formatUsd(day.costUsd, { isPriced: day.costUsd !== null, hasUnpriced: day.hasUnpriced });
      const chatPart = day.sessionCount > 0 ? ` · ${day.sessionCount} ${day.sessionCount === 1 ? 'chat' : 'chats'}` : '';
      return `<span class="agt-num">${styles.escapeHtml(styles.formatDateShort(day.dateKey))} · ${styles.formatTokensCompact(day.totalTokens)} · ${styles.escapeHtml(costStr)}${styles.escapeHtml(chatPart)}</span>`;
    }

    function renderUsageBody() {
      const report = usageState.data;

      if (usageState.loading && !report) return `<div class="agt-sec agt-muted">Scanning local usage…</div>`;
      if (usageState.error && !report) return `<div class="agt-sec agt-muted">${styles.escapeHtml(usageState.error)}</div>`;
      if (!report) return `<div class="agt-sec agt-muted">No usage data</div>`;

      const sum = report.summary || {};
      const hm = report.heatmap || [];
      const selectedDay = selectedDateKey ? hm.find((d) => d.dateKey === selectedDateKey) : null;

      const ledgerTokens = selectedDay ? selectedDay.totalTokens || 0 : sum.tokens || 0;
      const ledgerEstUsd = selectedDay
        ? selectedDay.totalTokens === 0
          ? 0
          : selectedDay.costUsd !== undefined
            ? selectedDay.costUsd
            : sum.estUsd
        : sum.estUsd;
      const ledgerHasUnpriced = selectedDay ? Boolean(selectedDay.hasUnpriced) : Boolean(sum.hasUnpriced);
      const ledgerCostStr = styles.formatUsd(ledgerEstUsd, {
        isPriced: ledgerEstUsd !== null && ledgerEstUsd !== undefined,
        hasUnpriced: ledgerHasUnpriced
      });
      const isLedgerUnpriced = ledgerCostStr === 'Unpriced';

      const metaBits = [];
      if (selectedDay) {
        metaBits.push(styles.formatDateShort(selectedDay.dateKey));
        if (selectedDay.sessionCount > 0) {
          metaBits.push(`${selectedDay.sessionCount} ${selectedDay.sessionCount === 1 ? 'chat' : 'chats'}`);
        }
        if (selectedDay.modelTimeMs > 0) metaBits.push(styles.formatDurationHm(selectedDay.modelTimeMs));
      } else {
        if (sum.activeChats > 0) metaBits.push(`${sum.activeChats} ${sum.activeChats === 1 ? 'chat' : 'chats'}`);
        if (sum.activeDays > 0) metaBits.push(`${sum.activeDays} active ${sum.activeDays === 1 ? 'day' : 'days'}`);
        if (sum.modelTimeMs > 0) metaBits.push(styles.formatDurationHm(sum.modelTimeMs));
      }
      if (!metaBits.length) metaBits.push(period === 'ALL' ? 'All recorded history' : period === '30D' ? 'Last 30 days' : 'Last 7 days');

      let ledgerHitRate = null;
      let ledgerSplitTip = '';
      if (selectedDay) {
        const dIn = selectedDay.inputTokens || 0;
        const dCache = selectedDay.cacheReadTokens || 0;
        const dOut = selectedDay.outputTokens || 0;
        if (dIn + dCache > 0) ledgerHitRate = dCache / (dIn + dCache);
        if (dIn + dCache + dOut > 0) {
          ledgerSplitTip = `Cache ${styles.formatTokensCompact(dCache)} · Input ${styles.formatTokensCompact(dIn)} · Output ${styles.formatTokensCompact(dOut)}`;
        }
      } else {
        if (sum.cacheHitRate !== null && sum.cacheHitRate !== undefined && Number.isFinite(Number(sum.cacheHitRate))) {
          ledgerHitRate = Number(sum.cacheHitRate);
        }
        if ((sum.cacheReadTokens || 0) + (sum.inputTokens || 0) + (sum.outputTokens || 0) > 0) {
          ledgerSplitTip = `Cache ${styles.formatTokensCompact(sum.cacheReadTokens || 0)} · Input ${styles.formatTokensCompact(sum.inputTokens || 0)} · Output ${styles.formatTokensCompact(sum.outputTokens || 0)}`;
        }
      }
      const hitHtml =
        ledgerHitRate !== null
          ? `<span class="agt-u-hit agt-ice agt-num"${ledgerSplitTip ? ` data-tip="${styles.escapeHtml(ledgerSplitTip)}"` : ''}>Hit ${styles.formatPercent(ledgerHitRate, 1)}</span>`
          : '';

      const todayTok = report.today?.totalTokens ?? 0;
      const todayHasCost = report.today && report.today.costUsd !== undefined && report.today.costUsd !== null && todayTok > 0;
      const todaySub = todayHasCost
        ? `~${styles.formatUsd(report.today.costUsd, { isPriced: true, hasUnpriced: Boolean(report.today.hasUnpriced) })}`
        : 'today';
      const dailyAvgVal = sum.dailyAvgTokens !== undefined ? sum.dailyAvgTokens : sum.avg7dTokens;
      const dailyTimeVal = sum.activeDailyTimeMs !== undefined ? sum.activeDailyTimeMs : sum.dailyTimeMs;
      const dailyAvgSub =
        dailyTimeVal !== null && dailyTimeVal !== undefined && Number(dailyTimeVal) > 0
          ? `${styles.formatDurationHm(dailyTimeVal)} / day`
          : 'per active day';
      const perChatSub =
        sum.activeChats > 0 ? `across ${sum.activeChats} ${sum.activeChats === 1 ? 'chat' : 'chats'}` : 'per session';

      const summaryHtml = `
        <div class="agt-sec agt-u-ledger">
          <div class="agt-u-hero-main">
            <div class="agt-u-hero-tok">
              <span class="agt-u-hero-big agt-num">${styles.formatTokensOneDecimal(ledgerTokens)}</span>
              <span class="agt-u-hero-unit">tokens</span>
            </div>
            <div class="agt-u-hero-cost">
              ${isLedgerUnpriced ? '' : '<span class="agt-est-tag">Est. Cost</span>'}
              <span class="agt-u-hero-usd agt-num"${isLedgerUnpriced ? ' data-unpriced="true"' : ''}>${styles.escapeHtml(ledgerCostStr)}</span>
            </div>
          </div>
          <div class="agt-u-hero-sub">
            <span class="agt-muted agt-num">${styles.escapeHtml(metaBits.join(' · '))}</span>
            ${hitHtml}
          </div>
          <div class="agt-u-rhythm">
            <div class="agt-u-rhythm-col">
              <span class="agt-u-rhythm-lbl">Today</span>
              <span class="agt-u-rhythm-val agt-num">${styles.formatTokensOneDecimal(todayTok)}</span>
              <span class="agt-u-rhythm-sub agt-num">${styles.escapeHtml(todaySub)}</span>
            </div>
            <div class="agt-u-rhythm-col">
              <span class="agt-u-rhythm-lbl">Daily Avg</span>
              <span class="agt-u-rhythm-val agt-num">${styles.formatTokensOneDecimal(dailyAvgVal)}</span>
              <span class="agt-u-rhythm-sub agt-num">${styles.escapeHtml(dailyAvgSub)}</span>
            </div>
            <div class="agt-u-rhythm-col">
              <span class="agt-u-rhythm-lbl">Per Chat</span>
              <span class="agt-u-rhythm-val agt-num">${styles.formatTokensOneDecimal(sum.avgPerChatTokens)}</span>
              <span class="agt-u-rhythm-sub agt-num">${styles.escapeHtml(perChatSub)}</span>
            </div>
          </div>
        </div>
      `;

      const palette = currentPalette;
      const maxDayTok = hm.reduce((m, d) => Math.max(m, d.totalTokens || 0), 0);
      const sevenDayCutoffIdx = Math.max(0, hm.length - 7);
      const dotsHtml = hm
        .map((d, idx) => {
          const color = palette.heatmapRamp[d.level] || palette.heatmapRamp[0];
          const isSel = selectedDateKey === d.dateKey;
          const inPeriod = period === '7D' ? idx >= sevenDayCutoffIdx : true;
          const barH = d.totalTokens > 0 && maxDayTok > 0 ? Math.max(16, Math.round((d.totalTokens / maxDayTok) * 100)) : 8;
          return `<button type="button" class="agt-heat-dot" data-date="${styles.escapeHtml(d.dateKey)}" data-in-period="${String(inPeriod)}" data-selected="${String(isSel)}" title="${styles.escapeHtml(d.dateKey)}"><span class="agt-heat-bar" style="height:${barH}%;background:${color}"></span></button>`;
        })
        .join('');
      const axisHtml =
        hm.length >= 2
          ? `<div class="agt-heat-axis agt-num"><span>${styles.escapeHtml(styles.formatDateShort(hm[0].dateKey))}</span><span>Today</span></div>`
          : '';

      const byModel = report.byModel || [];
      const totalModelTok = byModel.reduce((s, r) => s + (r.totalTokens || 0), 0);
      const modelsHtml = byModel.length
        ? byModel
            .map((m) => {
              const share =
                m.shareRatio !== undefined && Number.isFinite(Number(m.shareRatio))
                  ? Number(m.shareRatio)
                  : totalModelTok > 0
                    ? (m.totalTokens || 0) / totalModelTok
                    : 0;
              const sharePct = Math.round(share * 100);
              const barW = m.totalTokens > 0 ? Math.max(2, sharePct) : 0;
              const usdStr = styles.formatUsd(m.costUsd, { isPriced: m.isPriced });
              const isUnpriced = usdStr === 'Unpriced';
              const tipBits = [];
              if (m.callCount > 0) tipBits.push(`${m.callCount} ${m.callCount === 1 ? 'call' : 'calls'}`);
              if (m.sessionCount > 0) tipBits.push(`${m.sessionCount} ${m.sessionCount === 1 ? 'chat' : 'chats'}`);
              const tipAttr = tipBits.length ? ` data-tip="${styles.escapeHtml(tipBits.join(' · '))}"` : '';
              return `
                <div class="agt-model-row"${tipAttr}>
                  <div class="agt-model-top">
                    <span>${styles.escapeHtml(m.displayName)}</span>
                    <span class="agt-usage-meta agt-num">
                      <span class="agt-u-share">${sharePct}%</span>
                      <span class="agt-u-tok">${styles.formatTokensOneDecimal(m.totalTokens)}</span>
                      <span class="agt-u-usd"${isUnpriced ? ' data-unpriced="true"' : ''}>${styles.escapeHtml(usdStr)}</span>
                    </span>
                  </div>
                  <div class="agt-bar-track"><div class="agt-bar-fill" style="width:${barW}%"></div></div>
                </div>
              `;
            })
            .join('')
        : '<div class="agt-muted">No model activity in selection</div>';

      const nowMs = Date.now();
      const topList = report.topSessions || [];
      const topHtml = topList.length
        ? topList
            .map((t) => {
              const subTag = t.subagentCount > 0 ? ` · ${t.subagentCount} sub` : '';
              const ageStr = t.lastActiveMs ? styles.formatRelativeAge(t.lastActiveMs, nowMs) : '';
              const ageTag = ageStr && ageStr !== '—' ? ` · ${ageStr}` : '';
              const usdStr = styles.formatUsd(t.costUsd, { isPriced: t.isPriced, hasUnpriced: t.hasUnpriced });
              const isUnpriced = usdStr === 'Unpriced';
              return `
                <div class="agt-top-item">
                  <div class="agt-top-main">
                    <div class="agt-top-title" title="${styles.escapeHtml(t.title)}">${styles.escapeHtml(t.title)}</div>
                    <div class="agt-top-sub">${styles.escapeHtml(t.primaryModel?.displayName || 'Unknown')}${styles.escapeHtml(subTag)}${styles.escapeHtml(ageTag)}</div>
                  </div>
                  <div class="agt-top-side agt-num">
                    <div class="agt-top-tok">${styles.formatTokensOneDecimal(t.totalTokens)}</div>
                    <div class="agt-top-cost"${isUnpriced ? ' data-unpriced="true"' : ''}>${styles.escapeHtml(usdStr)}</div>
                  </div>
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
            <span>Daily Activity</span>
            <span class="agt-sec-head-actions"><span class="agt-sec-head-muted" data-slot="heat-detail">${renderHeatmapDetailLine(hm)}</span>${dayFilterPill}</span>
          </div>
          <div class="agt-dots">${dotsHtml}</div>
          ${axisHtml}
        </div>
        <div class="agt-sec">
          <div class="agt-sec-head"><span>Models</span><span class="agt-sec-head-muted agt-num">${byModel.length ? `${byModel.length} used` : ''}</span></div>
          <div class="agt-model-list">${modelsHtml}</div>
        </div>
        <div class="agt-sec">
          <div class="agt-sec-head"><span>Top Sessions</span><span class="agt-sec-head-muted">incl. subagents</span></div>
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
      showTriggerTip();
    }

    btnTrigger.addEventListener('click', () => openPanelNamed(null));
    btnTrigger.addEventListener('pointerenter', handleTriggerPointerHover);
    btnTrigger.addEventListener('pointerover', handleTriggerPointerHover);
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
        tipEl?.removeAttribute?.('data-native-tb');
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
      const tightestPct = resolveTightestPercent(w5, w7);
      const pillTone = getQuotaTone(tightestPct);
      uiKit.setHtml(
        slotRing5h,
        styles.buildDualArcGaugeSvg({
          fraction5h: w5 ? w5.remainingFraction : 0,
          fraction7d: w7 ? w7.remainingFraction : 0,
          tone5h: getQuotaTone(w5?.percent ?? null),
          tone7d: getQuotaTone(w7?.percent ?? null),
          color5h: getQuotaColor(w5?.percent ?? null, palette),
          color7d: getQuotaColor(w7?.percent ?? null, palette),
          hovered: isTriggerHovered && !isPopupBlockingTips()
        })
      );
      if (slotPct) {
        if (tightestPct !== null) {
          slotPct.textContent = `${tightestPct}%`;
          slotPct.hidden = false;
          btnTrigger.setAttribute('data-has-pct', 'true');
        } else {
          slotPct.textContent = '';
          slotPct.hidden = true;
          btnTrigger.setAttribute('data-has-pct', 'false');
        }
      }
      btnTrigger.setAttribute('data-alert', pillTone);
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
