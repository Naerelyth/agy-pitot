(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.theme = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const THEMES = {
    dark: {
      iceBlue: '#7db8e8',
      iceBlueSoft: 'rgba(125, 184, 232, 0.16)',
      iceBlueBorder: 'rgba(125, 184, 232, 0.34)',
      track: 'rgba(255, 255, 255, 0.12)',
      centerText: 'rgba(242, 244, 248, 0.92)',
      inputSegment: 'rgba(214, 234, 250, 0.88)',
      inputDot: 'rgba(214, 234, 250, 0.90)',
      perfDot: 'rgba(125, 184, 232, 0.58)',
      contextLevels: {
        green: '#68c28c',
        orange: '#e0a054',
        red: '#e06c6c',
        unknown: 'rgba(255, 255, 255, 0.38)'
      },
      contextCategories: {
        messages_outputs: '#7db8e8',
        system_prompt: '#d98a5f',
        builtin_tools: '#4fb3a2',
        mcp_tools: '#58b68d',
        skills: '#e0a054',
        rules: '#a78bfa',
        subagents: '#818cf8',
        plugins: '#f472b6',
        memories: '#38bdf8',
        other: '#8b949e'
      },
      statusColors: {
        Running: '#7db8e8',
        Done: '#68c28c',
        Error: '#e06c6c'
      },
      heatmapRamp: [
        '#343944',
        '#1b466e',
        '#2c70ad',
        '#52a3e8',
        '#b5dcff'
      ]
    },
    light: {
      iceBlue: '#256fb3',
      iceBlueSoft: 'rgba(37, 111, 179, 0.09)',
      iceBlueBorder: 'rgba(37, 111, 179, 0.22)',
      track: 'rgba(15, 23, 42, 0.10)',
      centerText: '#1f2328',
      inputSegment: '#7eb4e0',
      inputDot: '#7eb4e0',
      perfDot: 'rgba(37, 111, 179, 0.55)',
      contextLevels: {
        green: '#1f883d',
        orange: '#bf6a0b',
        red: '#cf222e',
        unknown: 'rgba(31, 35, 40, 0.30)'
      },
      contextCategories: {
        messages_outputs: '#256fb3',
        system_prompt: '#c26a36',
        builtin_tools: '#1e8777',
        mcp_tools: '#1b8a5a',
        skills: '#bf6a0b',
        rules: '#7c3aed',
        subagents: '#4f46e5',
        plugins: '#db2777',
        memories: '#0284c7',
        other: '#6e7781'
      },
      statusColors: {
        Running: '#256fb3',
        Done: '#1f883d',
        Error: '#cf222e'
      },
      heatmapRamp: [
        '#eaeef2',
        '#c6e2f8',
        '#7bb7e8',
        '#3a86c8',
        '#1b5a94'
      ]
    }
  };

  const COLORS = THEMES.dark;

  function normalizeTheme(theme) {
    return String(theme || '').toLowerCase() === 'light' ? 'light' : 'dark';
  }

  function getThemeColors(theme) {
    return THEMES[normalizeTheme(theme)];
  }

  const COLOR_RESOLVE_CACHE = new Map();
  const MAX_COLOR_CACHE_ENTRIES = 64;

  function hslToRgb(h, s, l, a = 1) {
    const hue = ((Number(h) % 360) + 360) % 360;
    const sat = Math.max(0, Math.min(1, Number(s) / 100));
    const lit = Math.max(0, Math.min(1, Number(l) / 100));
    const c = (1 - Math.abs(2 * lit - 1)) * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = lit - c / 2;
    let r1 = 0;
    let g1 = 0;
    let b1 = 0;
    if (hue < 60) {
      r1 = c; g1 = x;
    } else if (hue < 120) {
      r1 = x; g1 = c;
    } else if (hue < 180) {
      g1 = c; b1 = x;
    } else if (hue < 240) {
      g1 = x; b1 = c;
    } else if (hue < 300) {
      r1 = x; b1 = c;
    } else {
      r1 = c; b1 = x;
    }
    return {
      r: Math.round((r1 + m) * 255),
      g: Math.round((g1 + m) * 255),
      b: Math.round((b1 + m) * 255),
      a: Number.isFinite(a) ? a : 1
    };
  }

  function parseAlphaToken(rawAlpha) {
    if (rawAlpha === undefined) return 1;
    const a = String(rawAlpha).endsWith('%') ? parseFloat(rawAlpha) / 100 : parseFloat(rawAlpha);
    return Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1;
  }

  function parseRgbColor(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const s = raw.trim().toLowerCase();
    if (!s || s === 'transparent' || s === 'none') return null;
    const hex3 = s.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
    if (hex3) {
      return {
        r: parseInt(hex3[1] + hex3[1], 16),
        g: parseInt(hex3[2] + hex3[2], 16),
        b: parseInt(hex3[3] + hex3[3], 16),
        a: 1
      };
    }
    const hex6 = s.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i);
    if (hex6) {
      return {
        r: parseInt(hex6[1], 16),
        g: parseInt(hex6[2], 16),
        b: parseInt(hex6[3], 16),
        a: hex6[4] ? parseInt(hex6[4], 16) / 255 : 1
      };
    }
    const rgb = s.match(
      /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
    );
    if (rgb) {
      return {
        r: Number(rgb[1]),
        g: Number(rgb[2]),
        b: Number(rgb[3]),
        a: parseAlphaToken(rgb[4])
      };
    }
    const hsl = s.match(
      /^hsla?\(\s*(-?[\d.]+)(?:deg)?\s*[,\s]\s*([\d.]+)%\s*[,\s]\s*([\d.]+)%(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
    );
    if (hsl) {
      return hslToRgb(hsl[1], hsl[2], hsl[3], parseAlphaToken(hsl[4]));
    }
    return null;
  }

  function parseCssColor(raw, doc = null) {
    if (!raw || typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;

    if (COLOR_RESOLVE_CACHE.has(trimmed)) {
      const cached = COLOR_RESOLVE_CACHE.get(trimmed);
      COLOR_RESOLVE_CACHE.delete(trimmed);
      COLOR_RESOLVE_CACHE.set(trimmed, cached);
      return cached;
    }

    let parsed = parseRgbColor(trimmed);
    if (!parsed) {
      const bareHsl = trimmed.match(/^(-?[\d.]+)\s+([\d.]+)%\s+([\d.]+)%(?:\s*\/\s*([\d.]+%?))?$/);
      if (bareHsl) {
        parsed = hslToRgb(bareHsl[1], bareHsl[2], bareHsl[3], parseAlphaToken(bareHsl[4]));
      }
    }
    if (!parsed && doc && typeof doc.createElement === 'function') {
      try {
        const canvas = doc.createElement('canvas');
        const ctx = typeof canvas?.getContext === 'function' ? canvas.getContext('2d') : null;
        if (ctx) {
          ctx.fillStyle = '#010203';
          ctx.fillStyle = trimmed;
          const out = String(ctx.fillStyle || '').trim();
          if (out && (out !== '#010203' || /^#010203$/i.test(trimmed))) {
            parsed = parseRgbColor(out);
          }
        }
      } catch {}
    }

    if (COLOR_RESOLVE_CACHE.size >= MAX_COLOR_CACHE_ENTRIES) {
      const oldest = COLOR_RESOLVE_CACHE.keys().next().value;
      if (oldest !== undefined) COLOR_RESOLVE_CACHE.delete(oldest);
    }
    COLOR_RESOLVE_CACHE.set(trimmed, parsed || null);
    return parsed || null;
  }

  function splitCssVarBody(inner) {
    let depth = 0;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        return { name: inner.slice(0, i).trim(), fallback: inner.slice(i + 1).trim() };
      }
    }
    return { name: inner.trim(), fallback: '' };
  }

  function readRawCssProp(varName, stylesList) {
    for (const cs of stylesList) {
      try {
        const val = cs?.getPropertyValue?.(varName)?.trim();
        if (val) return val;
      } catch {}
    }
    return '';
  }

  function resolveCssVarValue(rawVal, stylesList, depth = 0) {
    const val = String(rawVal || '').trim();
    if (!val || depth >= 4) return val;
    if (!val.toLowerCase().startsWith('var(') || !val.endsWith(')')) return val;
    const inner = val.slice(4, -1);
    const { name, fallback } = splitCssVarBody(inner);
    if (name.startsWith('--')) {
      const next = readRawCssProp(name, stylesList);
      if (next) return resolveCssVarValue(next, stylesList, depth + 1);
    }
    return fallback ? resolveCssVarValue(fallback, stylesList, depth + 1) : '';
  }

  function readResolvedCssVar(varName, stylesList) {
    const raw = readRawCssProp(varName, stylesList);
    if (!raw) return '';
    return resolveCssVarValue(raw, stylesList, 0);
  }

  function colorToHex(c) {
    const hex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${hex(c.r)}${hex(c.g)}${hex(c.b)}`;
  }

  function rgbaString(c, alpha) {
    const a = Math.max(0, Math.min(1, Number(alpha)));
    return `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${a.toFixed(2).replace(/0$/, '')})`;
  }

  function mixRgb(c1, c2, t) {
    const ratio = Math.max(0, Math.min(1, Number(t)));
    return {
      r: Math.round(c1.r + (c2.r - c1.r) * ratio),
      g: Math.round(c1.g + (c2.g - c1.g) * ratio),
      b: Math.round(c1.b + (c2.b - c1.b) * ratio),
      a: 1
    };
  }

  function srgbChannel(v) {
    const n = Math.max(0, Math.min(255, v)) / 255;
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance(c) {
    return 0.2126 * srgbChannel(c.r) + 0.7152 * srgbChannel(c.g) + 0.0722 * srgbChannel(c.b);
  }

  function contrastRatio(c1, c2) {
    const l1 = relativeLuminance(c1);
    const l2 = relativeLuminance(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function ensureContrastColor(fg, bg, minRatio = 2.8) {
    if (!fg || !bg) return fg;
    if (contrastRatio(fg, bg) >= minRatio) return fg;
    const target = relativeLuminance(bg) >= 0.4 ? { r: 15, g: 23, b: 42 } : { r: 245, g: 248, b: 252 };
    for (let step = 1; step <= 8; step++) {
      const mixed = mixRgb(fg, target, step * 0.12);
      if (contrastRatio(mixed, bg) >= minRatio) return mixed;
    }
    return mixRgb(fg, target, 0.72);
  }

  function getComputedStylesList(doc, win) {
    const roots = [doc?.documentElement, doc?.body].filter(Boolean);
    const getCS =
      typeof win?.getComputedStyle === 'function'
        ? win.getComputedStyle.bind(win)
        : typeof globalThis?.getComputedStyle === 'function'
          ? globalThis.getComputedStyle.bind(globalThis)
          : null;
    if (!getCS || !roots.length) return { roots, stylesList: [] };
    const stylesList = [];
    for (const el of roots) {
      try {
        const cs = getCS(el);
        if (cs) stylesList.push(cs);
      } catch {}
    }
    return { roots, stylesList };
  }

  function classifyThemeToken(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const lower = raw.trim().toLowerCase();
    if (!lower) return null;
    const tokens = lower.split(/\s+/);
    const hasLight = tokens.some(
      (t) => t === 'light' || t === 'theme-light' || t === 'vscode-light' || t === 'hc-light' || t.endsWith('-light')
    );
    const hasDark = tokens.some(
      (t) =>
        t === 'dark' ||
        t === 'theme-dark' ||
        t === 'vscode-dark' ||
        t === 'hc-black' ||
        t === 'hc-dark' ||
        t.endsWith('-dark')
    );
    if (hasLight && !hasDark) return 'light';
    if (hasDark && !hasLight) return 'dark';
    return null;
  }

  function detectHostTheme(doc, win) {
    const { roots, stylesList } = getComputedStylesList(doc, win);

    for (const el of roots) {
      for (const attrName of ['data-theme', 'data-color-scheme', 'data-mode']) {
        const byAttr = classifyThemeToken(el.getAttribute?.(attrName));
        if (byAttr) return byAttr;
      }
    }

    for (const el of roots) {
      const cls = el.className || el.getAttribute?.('class') || '';
      const byCls = classifyThemeToken(typeof cls === 'string' ? cls : '');
      if (byCls) return byCls;
    }

    if (stylesList.length > 0) {
      for (const cs of stylesList) {
        try {
          const scheme = String(cs?.colorScheme || cs?.getPropertyValue?.('color-scheme') || '')
            .trim()
            .toLowerCase();
          if (scheme === 'light') return 'light';
          if (scheme === 'dark') return 'dark';
        } catch {}
      }

      const bgCandidates = [];
      const bgVar = readResolvedCssVar('--background', stylesList);
      if (bgVar) bgCandidates.push(bgVar);
      for (const cs of stylesList) {
        try {
          const bg = cs?.backgroundColor || cs?.getPropertyValue?.('background-color');
          if (bg) bgCandidates.push(bg);
        } catch {}
      }
      for (const rawColor of bgCandidates) {
        const parsed = parseCssColor(rawColor, doc);
        if (parsed && parsed.a >= 0.1) {
          const lum = (0.299 * parsed.r + 0.587 * parsed.g + 0.114 * parsed.b) / 255;
          return lum >= 0.55 ? 'light' : 'dark';
        }
      }
    }

    try {
      if (typeof win?.matchMedia === 'function') {
        if (win.matchMedia('(prefers-color-scheme: light)')?.matches) return 'light';
        if (win.matchMedia('(prefers-color-scheme: dark)')?.matches) return 'dark';
      }
    } catch {}

    return 'dark';
  }

  const GENERIC_FONT_TOKENS = new Set([
    'sans-serif',
    'serif',
    'monospace',
    'system-ui',
    'ui-sans-serif',
    'ui-serif',
    'ui-monospace',
    'cursive',
    'fantasy',
    'emoji',
    'math',
    'fangsong',
    '-apple-system',
    'blinkmacsystemfont',
    'apple color emoji',
    'segoe ui emoji',
    'segoe ui symbol',
    'noto color emoji'
  ]);

  function cleanFontFamilyValue(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed || /^(inherit|initial|unset|revert|revert-layer|normal|none)$/i.test(trimmed)) {
      return '';
    }
    return trimmed;
  }

  function isGenericOnlyFontFamily(fontFamily) {
    const clean = cleanFontFamilyValue(fontFamily);
    if (!clean) return true;
    const parts = clean
      .split(',')
      .map((p) => p.trim().replace(/^['"]|['"]$/g, '').trim().toLowerCase())
      .filter(Boolean);
    return !parts.length || parts.every((token) => GENERIC_FONT_TOKENS.has(token));
  }

  function isTelemetryHostEl(el) {
    if (!el || typeof el.getAttribute !== 'function') return false;
    return Boolean(
      el.id === 'agy-pitot-topbar' ||
      el.id === 'agy-pitot-composer' ||
      el.getAttribute('data-agy-pitot-composer') === 'true' ||
      el.getAttribute('data-agy-pitot-tl-badge') === 'true'
    );
  }

  function resolveHostFontFamily(doc, win, stylesList) {
    let firstComputed = '';
    if (win && typeof win.getComputedStyle === 'function') {
      const probeEls = [
        doc?.querySelector?.('[data-testid="model-selector-trigger"]'),
        doc?.querySelector?.('.agy-composer-footer button'),
        doc?.querySelector?.('.agy-composer-footer'),
        doc?.querySelector?.('[class*="@container/titlebar"] button'),
        doc?.querySelector?.('[class*="@container/titlebar"]'),
        doc?.querySelector?.('[data-testid="titlebar-more-actions"]'),
        doc?.querySelector?.('[data-testid="agent-input-box"]'),
        doc?.querySelector?.('.surface-composer-card'),
        doc?.querySelector?.('[data-testid="conversation-view"]'),
        doc?.querySelector?.('#root > *'),
        doc?.querySelector?.('#root'),
        doc?.body,
        doc?.documentElement
      ];
      const seen = new Set();
      for (const el of probeEls) {
        if (!el || seen.has(el) || isTelemetryHostEl(el)) continue;
        seen.add(el);
        try {
          const ff = cleanFontFamilyValue(win.getComputedStyle(el)?.fontFamily);
          if (!ff) continue;
          if (!isGenericOnlyFontFamily(ff)) return ff;
          if (!firstComputed) firstComputed = ff;
        } catch {}
      }
    }
    if (firstComputed) return firstComputed;

    const varNames = [
      '--ui-font-family',
      '--antigravity-font-family',
      '--app-font-family',
      '--font-family',
      '--vscode-font-family',
      '--font-ui',
      '--font-body',
      '--font-sans'
    ];
    let firstGenericVar = '';
    for (const v of varNames) {
      const raw = cleanFontFamilyValue(readResolvedCssVar(v, stylesList));
      if (!raw) continue;
      if (!isGenericOnlyFontFamily(raw)) return raw;
      if (!firstGenericVar) firstGenericVar = raw;
    }
    return firstGenericVar;
  }

  function getPaletteColorKey(palette) {
    if (!palette) return '';
    return [
      palette.iceBlue,
      palette.contextLevels?.green,
      palette.contextLevels?.orange,
      palette.contextLevels?.red,
      palette.heatmapRamp?.[0],
      palette.heatmapRamp?.[3]
    ].join('|');
  }

  function getPaletteKey(palette) {
    if (!palette) return '';
    return `${getPaletteColorKey(palette)}|${palette.fontFamily || ''}`;
  }

  function resolveHostThemeState(doc, win) {
    const theme = detectHostTheme(doc, win);
    const base = THEMES[theme];
    const { stylesList } = getComputedStylesList(doc, win);
    if (!stylesList.length) {
      return { theme, palette: base, paletteKey: theme };
    }

    const fontFamily = resolveHostFontFamily(doc, win, stylesList);
    const primaryParsed = parseCssColor(readResolvedCssVar('--primary', stylesList), doc);
    const successParsed = parseCssColor(readResolvedCssVar('--success', stylesList), doc);
    const warningParsed = parseCssColor(readResolvedCssVar('--warning', stylesList), doc);
    const errorParsed = parseCssColor(
      readResolvedCssVar('--error', stylesList) || readResolvedCssVar('--destructive', stylesList),
      doc
    );

    if (!primaryParsed && !successParsed && !warningParsed && !errorParsed) {
      if (!fontFamily) return { theme, palette: base, paletteKey: theme };
      const fontPalette = { ...base, fontFamily };
      return { theme, palette: fontPalette, paletteKey: `${theme}:${getPaletteKey(fontPalette)}` };
    }

    const bgParsed =
      parseCssColor(readResolvedCssVar('--background', stylesList), doc) ||
      (theme === 'light' ? { r: 244, g: 245, b: 247, a: 1 } : { r: 26, g: 28, b: 34, a: 1 });
    const surfaceParsed =
      parseCssColor(readResolvedCssVar('--glass', stylesList), doc) ||
      parseCssColor(readResolvedCssVar('--card', stylesList), doc) ||
      bgParsed;

    const ensureDualContrast = (fg, minRatio = 4.5) => {
      if (!fg) return null;
      const againstBg = ensureContrastColor(fg, bgParsed, minRatio);
      return contrastRatio(againstBg, surfaceParsed) >= minRatio
        ? againstBg
        : ensureContrastColor(againstBg, surfaceParsed, minRatio);
    };

    const accentRgb = ensureDualContrast(primaryParsed, 4.5);
    const iceBlue = accentRgb ? colorToHex(accentRgb) : base.iceBlue;
    const iceBlueSoft = accentRgb
      ? rgbaString(accentRgb, theme === 'light' ? 0.11 : 0.16)
      : base.iceBlueSoft;
    const iceBlueBorder = accentRgb
      ? rgbaString(accentRgb, theme === 'light' ? 0.24 : 0.34)
      : base.iceBlueBorder;
    const inputSegmentRgb = accentRgb
      ? mixRgb(accentRgb, theme === 'light' ? { r: 255, g: 255, b: 255 } : { r: 235, g: 242, b: 250 }, theme === 'light' ? 0.42 : 0.6)
      : null;
    const inputSegment = inputSegmentRgb ? rgbaString(inputSegmentRgb, 0.9) : base.inputSegment;
    const perfDot = accentRgb ? rgbaString(accentRgb, theme === 'light' ? 0.55 : 0.58) : base.perfDot;

    const okRgb = ensureDualContrast(successParsed, 4.5);
    const warnRgb = ensureDualContrast(warningParsed, 4.5);
    const errRgb = ensureDualContrast(errorParsed, 4.5);

    const greenHex = okRgb ? colorToHex(okRgb) : base.contextLevels.green;
    const orangeHex = warnRgb ? colorToHex(warnRgb) : base.contextLevels.orange;
    const redHex = errRgb ? colorToHex(errRgb) : base.contextLevels.red;

    let heatmapRamp = base.heatmapRamp;
    if (accentRgb) {
      const cardParsed = parseCssColor(readResolvedCssVar('--card', stylesList), doc);
      const emptyRgb =
        parseCssColor(base.heatmapRamp[0], doc) ||
        cardParsed ||
        (theme === 'light' ? { r: 234, g: 238, b: 242 } : { r: 52, g: 57, b: 68 });
      const peakTarget = theme === 'light' ? { r: 15, g: 23, b: 42 } : { r: 245, g: 248, b: 255 };
      heatmapRamp = [
        base.heatmapRamp[0],
        colorToHex(mixRgb(emptyRgb, accentRgb, 0.32)),
        colorToHex(mixRgb(emptyRgb, accentRgb, 0.62)),
        iceBlue,
        colorToHex(mixRgb(accentRgb, peakTarget, 0.32))
      ];
    }

    const sysPromptRgb = parseRgbColor(base.contextCategories.system_prompt);
    const sysPromptColor =
      accentRgb &&
      sysPromptRgb &&
      Math.hypot(accentRgb.r - sysPromptRgb.r, accentRgb.g - sysPromptRgb.g, accentRgb.b - sysPromptRgb.b) < 96
        ? base.iceBlue
        : base.contextCategories.system_prompt;

    const palette = {
      ...base,
      fontFamily,
      iceBlue,
      iceBlueSoft,
      iceBlueBorder,
      inputSegment,
      inputDot: inputSegment,
      perfDot,
      contextLevels: { ...base.contextLevels, green: greenHex, orange: orangeHex, red: redHex },
      contextCategories: { ...base.contextCategories, messages_outputs: iceBlue, system_prompt: sysPromptColor },
      statusColors: { Running: iceBlue, Done: greenHex, Error: redHex },
      heatmapRamp
    };

    const isDefault = getPaletteKey(palette) === getPaletteKey(base);
    return {
      theme,
      palette: isDefault ? base : palette,
      paletteKey: isDefault ? theme : `${theme}:${getPaletteKey(palette)}`
    };
  }

  function applyPaletteCssVars(hostEl, theme, palette) {
    if (!hostEl || !hostEl.style) return;
    const base = getThemeColors(theme);
    const props = [
      '--agt-ice',
      '--agt-ice-soft',
      '--agt-ice-border',
      '--agt-ok',
      '--agt-warn',
      '--agt-risk',
      '--agt-compact-bg',
      '--agt-compact-border',
      '--agt-seg-active-bg'
    ];
    if (palette?.fontFamily) {
      hostEl.style.setProperty?.('--agt-font-family', palette.fontFamily);
    } else {
      hostEl.style.removeProperty?.('--agt-font-family');
    }
    if (!palette || getPaletteColorKey(palette) === getPaletteColorKey(base)) {
      for (const p of props) hostEl.style.removeProperty?.(p);
      return;
    }
    const isLight = normalizeTheme(theme) === 'light';
    const accent = parseRgbColor(palette.iceBlue);
    hostEl.style.setProperty?.('--agt-ice', palette.iceBlue);
    hostEl.style.setProperty?.('--agt-ice-soft', palette.iceBlueSoft);
    hostEl.style.setProperty?.('--agt-ice-border', palette.iceBlueBorder);
    hostEl.style.setProperty?.('--agt-ok', palette.contextLevels.green);
    hostEl.style.setProperty?.('--agt-warn', palette.contextLevels.orange);
    hostEl.style.setProperty?.('--agt-risk', palette.contextLevels.red);
    if (accent) {
      hostEl.style.setProperty?.('--agt-compact-bg', rgbaString(accent, isLight ? 0.08 : 0.11));
      hostEl.style.setProperty?.('--agt-compact-border', rgbaString(accent, isLight ? 0.22 : 0.28));
      hostEl.style.setProperty?.('--agt-seg-active-bg', rgbaString(accent, isLight ? 0.13 : 0.22));
    } else {
      hostEl.style.removeProperty?.('--agt-compact-bg');
      hostEl.style.removeProperty?.('--agt-compact-border');
      hostEl.style.removeProperty?.('--agt-seg-active-bg');
    }
  }

  return {
    THEMES,
    COLORS,
    normalizeTheme,
    getThemeColors,
    parseRgbColor,
    parseCssColor,
    readResolvedCssVar,
    detectHostTheme,
    getPaletteKey,
    resolveHostThemeState,
    applyPaletteCssVars
  };
});
