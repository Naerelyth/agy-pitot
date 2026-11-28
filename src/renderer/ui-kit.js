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

  function parseScale2d(transformStr) {
    if (!transformStr || transformStr === 'none') return null;
    const m2d = String(transformStr).match(
      /^matrix\(\s*([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s*,\s*([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s*,\s*([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s*,\s*([+-]?\d*\.?\d+(?:e[+-]?\d+)?)/i
    );
    if (m2d) {
      const sx = Math.hypot(Number(m2d[1]), Number(m2d[2]));
      const sy = Math.hypot(Number(m2d[3]), Number(m2d[4]));
      if (sx > 0 && sy > 0) return { sx, sy };
    }
    const mScale = String(transformStr).match(
      /^scale\(\s*([+-]?\d*\.?\d+(?:e[+-]?\d+)?)(?:\s*,\s*([+-]?\d*\.?\d+(?:e[+-]?\d+)?))?\s*\)/i
    );
    if (mScale) {
      const sx = Math.abs(Number(mScale[1]));
      const sy = mScale[2] !== undefined ? Math.abs(Number(mScale[2])) : sx;
      if (sx > 0 && sy > 0) return { sx, sy };
    }
    return null;
  }

  function getUnscaledRect(el, win) {
    const rect = el?.getBoundingClientRect?.();
    if (!rect || (rect.width === 0 && rect.height === 0)) return rect || null;
    let w = rect.width;
    let h = rect.height;
    let unscaled = false;
    try {
      const tf = win?.getComputedStyle?.(el)?.transform || '';
      const sc = parseScale2d(tf);
      if (sc && (Math.abs(sc.sx - 1) > 1e-4 || Math.abs(sc.sy - 1) > 1e-4)) {
        w = rect.width / sc.sx;
        h = rect.height / sc.sy;
        unscaled = true;
      }
    } catch {}
    if (!unscaled) {
      const ow = Number(el?.offsetWidth) || 0;
      const oh = Number(el?.offsetHeight) || 0;
      if (ow > 0 && oh > 0 && (Math.abs(ow - rect.width) > 0.75 || Math.abs(oh - rect.height) > 0.75)) {
        w = ow;
        h = oh;
        unscaled = true;
      }
    }
    if (!unscaled) return rect;
    const cx = (rect.left + rect.right) / 2;
    const cy = (rect.top + rect.bottom) / 2;
    return {
      left: cx - w / 2,
      right: cx + w / 2,
      top: cy - h / 2,
      bottom: cy + h / 2,
      width: w,
      height: h
    };
  }

  function roundByDevicePixel(value, win, enabled) {
    if (!enabled) return Math.round(value);
    const dpr = Number(win?.devicePixelRatio);
    if (!Number.isFinite(dpr) || dpr <= 0) return Math.round(value);
    return Math.round(value * dpr) / dpr;
  }

  function showAnchoredTooltip(
    tipEl,
    targetEl,
    content,
    win,
    {
      topThreshold = 48,
      side = null,
      align = 'center',
      sideOffset = 6,
      edgePad = 8,
      roundByDpr = false,
      anchorRect = null,
      maxEstWidth = 360,
      isHtml = false,
      preferSide = false,
      containerEl = null,
      estWidth = 232,
      estHeight = 148
    } = {}
  ) {
    if (!tipEl || (!targetEl && !anchorRect) || !content) return;
    const vw = win?.innerWidth || 1200;
    const vh = win?.innerHeight || 800;
    const clampPad = Number.isFinite(Number(edgePad)) ? Math.max(0, Number(edgePad)) : 8;
    const effMaxW = Math.max(120, Math.min(maxEstWidth, vw - clampPad * 2));

    if (isHtml) {
      if (tipEl.style) tipEl.style.maxWidth = '';
      setHtml(tipEl, content);
      tipEl.setAttribute('data-rich', 'true');
      tipEl.setAttribute('data-multiline', 'false');
    } else {
      tipEl.removeAttribute?.('data-rich');
      if (tipEl.style) tipEl.style.maxWidth = `${Math.round(effMaxW)}px`;
      tipEl.textContent = content;
      const maxLineLen = content
        .split('\n')
        .reduce((max, line) => Math.max(max, line.length), 0);
      const estSingleLineW = maxLineLen * 5.9 + 22;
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

    const rect = anchorRect || getUnscaledRect(targetEl, win);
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
          tipEl.style.left = `${roundByDevicePixel(left, win, roundByDpr)}px`;
          tipEl.style.right = 'auto';
          tipEl.style.top = `${roundByDevicePixel(top, win, roundByDpr)}px`;
          tipEl.style.bottom = 'auto';
          placedSide = true;
        }
      }

      if (!placedSide) {
        const vOffset = Number.isFinite(Number(sideOffset)) ? Number(sideOffset) : 6;
        let minLeft = clampPad;
        let maxLeft = Math.max(clampPad, vw - tipW - clampPad);
        if (!preferSide && hasContainerRect) {
          const cMin = Math.max(minLeft, cRect.left + clampPad);
          const cMax = Math.min(maxLeft, cRect.right - tipW - clampPad);
          if (cMax >= cMin) {
            minLeft = cMin;
            maxLeft = cMax;
          }
        }
        const desiredLeft =
          align === 'end'
            ? rect.right - tipW
            : align === 'start'
              ? rect.left
              : rect.left + (rect.width - tipW) / 2;
        const left = Math.max(minLeft, Math.min(maxLeft, desiredLeft));
        tipEl.style.left = `${roundByDevicePixel(left, win, roundByDpr)}px`;
        tipEl.style.right = 'auto';
        const placeAbove = side === 'top' ? true : side === 'bottom' ? false : rect.top > topThreshold;
        if (placeAbove) {
          tipEl.style.bottom = `${roundByDevicePixel(Math.max(6, vh - rect.top + vOffset), win, roundByDpr)}px`;
          tipEl.style.top = 'auto';
        } else {
          tipEl.style.top = `${roundByDevicePixel(Math.max(6, rect.bottom + vOffset), win, roundByDpr)}px`;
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
    getUnscaledRect,
    hideTooltipEl,
    showAnchoredTooltip,
    syncHostThemeVars,
    lruSet
  };
});
