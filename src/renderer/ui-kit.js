(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.uiKit = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EDITABLE_SELECTOR = 'input, textarea, select, option, label, [contenteditable]';
  let cachedHtmlPolicy = undefined;

  function getTrustedHtmlPolicy() {
    if (cachedHtmlPolicy !== undefined) return cachedHtmlPolicy;
    cachedHtmlPolicy = null;
    try {
      const tt = typeof globalThis !== 'undefined' ? globalThis.trustedTypes : null;
      if (tt && typeof tt.createPolicy === 'function') {
        cachedHtmlPolicy = tt.createPolicy('agy-pitot#html', {
          createHTML: (input) => String(input ?? '')
        });
      }
    } catch {
      cachedHtmlPolicy = null;
    }
    return cachedHtmlPolicy;
  }

  function setHtml(el, html) {
    if (!el) return;
    const str = String(html ?? '');
    const policy = getTrustedHtmlPolicy();
    el.innerHTML = policy ? policy.createHTML(str) : str;
  }

  function attachShadowIsolation(shadow) {
    if (!shadow || typeof shadow.addEventListener !== 'function') return;
    shadow.addEventListener('mousedown', (e) => {
      const t = e?.target;
      const el = t && typeof t.closest === 'function' ? t : t?.parentElement;
      if (!el?.closest?.(EDITABLE_SELECTOR)) e?.preventDefault?.();
      e?.stopPropagation?.();
    });
    shadow.addEventListener('pointerdown', (e) => e?.stopPropagation?.());
    shadow.addEventListener('click', (e) => e?.stopPropagation?.());
  }

  function isPopoverOpen(el) {
    try {
      return Boolean(el && typeof el.matches === 'function' && el.matches(':popover-open'));
    } catch {
      return false;
    }
  }

  function syncPopoverLayer(el, shouldOpen) {
    if (!el) return;
    if (shouldOpen) {
      if (typeof el.showPopover === 'function' && el.isConnected && !isPopoverOpen(el)) {
        try {
          el.showPopover();
        } catch {}
      }
      return;
    }
    if (typeof el.hidePopover === 'function' && isPopoverOpen(el)) {
      try {
        el.hidePopover();
      } catch {}
    }
  }

  function hideTooltipEl(tipEl) {
    if (!tipEl) return;
    syncPopoverLayer(tipEl, false);
    tipEl.setAttribute('data-open', 'false');
    tipEl.setAttribute('data-multiline', 'false');
    tipEl.removeAttribute?.('data-rich');
    if (tipEl.style) tipEl.style.maxWidth = '';
    tipEl.hidden = true;
    setHtml(tipEl, '');
    tipEl.textContent = '';
  }

  function showAnchoredTooltip(
    tipEl,
    targetEl,
    content,
    win,
    {
      topThreshold = 48,
      sideOffset = 6,
      maxEstWidth = 360,
      isHtml = false,
      preferSide = false,
      containerEl = null,
      estWidth = 232,
      estHeight = 148
    } = {}
  ) {
    if (!tipEl || !targetEl || !content) return;
    const vw = win?.innerWidth || 1200;
    const vh = win?.innerHeight || 800;
    const effMaxW = Math.max(120, Math.min(maxEstWidth, vw - 16));

    if (isHtml) {
      if (tipEl.style) tipEl.style.maxWidth = '';
      setHtml(tipEl, content);
      tipEl.setAttribute('data-rich', 'true');
      tipEl.setAttribute('data-multiline', 'false');
    } else {
      tipEl.removeAttribute?.('data-rich');
      if (tipEl.style) tipEl.style.maxWidth = `${Math.round(effMaxW)}px`;
      tipEl.textContent = content;
      const estSingleLineW = content.length * 6.4 + 22;
      const needsWrap = content.includes('\n') || estSingleLineW > effMaxW;
      tipEl.setAttribute('data-multiline', String(needsWrap));
    }

    tipEl.hidden = false;
    tipEl.setAttribute('data-open', 'true');
    if (tipEl.style) tipEl.style.transform = '';
    syncPopoverLayer(tipEl, true);

    if (!isHtml && tipEl.getAttribute('data-multiline') === 'false') {
      const sw = Number(tipEl.scrollWidth) || 0;
      const cw = Number(tipEl.clientWidth) || 0;
      if (cw > 0 && sw > cw + 1) {
        tipEl.setAttribute('data-multiline', 'true');
      }
    }

    const rect = targetEl.getBoundingClientRect?.();
    if (rect && (rect.width > 0 || rect.height > 0)) {
      const tipRect = tipEl.getBoundingClientRect?.();
      const isMultiline = tipEl.getAttribute('data-multiline') === 'true';
      const fallbackW = isHtml
        ? estWidth
        : Math.min(effMaxW, Math.max(48, content.length * 6.4 + 22));
      const estLines = isMultiline
        ? Math.max(content.split('\n').length, Math.ceil((content.length * 6.2) / Math.max(80, effMaxW - 20)))
        : 1;
      const fallbackH = isHtml ? estHeight : isMultiline ? 12 + estLines * 16 : 26;
      const tipW =
        tipRect && tipRect.width > 0
          ? isHtml
            ? tipRect.width
            : Math.min(effMaxW, tipRect.width)
          : fallbackW;
      const tipH = tipRect && tipRect.height > 0 ? tipRect.height : fallbackH;

      const cRect = containerEl?.getBoundingClientRect?.();
      const hasContainerRect = Boolean(cRect && (cRect.width > 0 || cRect.height > 0));

      let placedSide = false;
      if (preferSide) {
        const refRect = hasContainerRect ? cRect : rect;
        const spaceRight = vw - refRect.right - 16;
        const spaceLeft = refRect.left - 16;
        if (spaceRight >= tipW || spaceLeft >= tipW) {
          const left = spaceRight >= tipW ? refRect.right + 8 : refRect.left - tipW - 8;
          const top = Math.max(8, Math.min(Math.max(8, vh - tipH - 8), rect.top - 6));
          tipEl.style.left = `${Math.round(left)}px`;
          tipEl.style.right = 'auto';
          tipEl.style.top = `${Math.round(top)}px`;
          tipEl.style.bottom = 'auto';
          placedSide = true;
        }
      }

      if (!placedSide) {
        const vOffset = Number.isFinite(Number(sideOffset)) ? Number(sideOffset) : 6;
        let minLeft = 8;
        let maxLeft = Math.max(8, vw - tipW - 8);
        if (!preferSide && hasContainerRect) {
          const cMin = Math.max(minLeft, cRect.left + 8);
          const cMax = Math.min(maxLeft, cRect.right - tipW - 8);
          if (cMax >= cMin) {
            minLeft = cMin;
            maxLeft = cMax;
          }
        }
        const left = Math.max(minLeft, Math.min(maxLeft, rect.left + (rect.width - tipW) / 2));
        tipEl.style.left = `${Math.round(left)}px`;
        tipEl.style.right = 'auto';
        if (rect.top > topThreshold) {
          tipEl.style.bottom = `${Math.round(Math.max(6, vh - rect.top + vOffset))}px`;
          tipEl.style.top = 'auto';
        } else {
          tipEl.style.top = `${Math.round(Math.max(6, rect.bottom + vOffset))}px`;
          tipEl.style.bottom = 'auto';
        }
      }
    }
  }

  function syncHostThemeVars(host, currentTheme, currentPalette, nextTheme, nextPalette, styles) {
    const theme = styles.normalizeTheme(nextTheme);
    const palette = nextPalette || styles.getThemeColors(theme);
    const changed =
      theme !== currentTheme ||
      styles.getPaletteKey(palette) !== styles.getPaletteKey(currentPalette);
    if (!changed) return { changed: false, theme: currentTheme, palette: currentPalette };
    host.setAttribute('data-theme', theme);
    styles.applyPaletteCssVars(host, theme, palette);
    return { changed: true, theme, palette };
  }

  function lruSet(map, key, val, maxEntries) {
    map.delete(key);
    map.set(key, val);
    if (map.size > maxEntries) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
  }

  return {
    attachShadowIsolation,
    setHtml,
    isPopoverOpen,
    syncPopoverLayer,
    hideTooltipEl,
    showAnchoredTooltip,
    syncHostThemeVars,
    lruSet
  };
});
