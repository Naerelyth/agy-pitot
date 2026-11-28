(function (root, factory) {
  const mod =
    typeof module === 'object' && module.exports
      ? { theme: require('./theme') }
      : { theme: root.__AgyPitotModules.theme };
  const api = factory(mod.theme);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.cssShared = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (theme) {
  'use strict';

  const { THEMES } = theme;

  const SHARED_CSS = `
    :host {
      all: initial;
      color-scheme: dark;
      --agt-text: var(--foreground, rgba(242, 244, 248, 0.92));
      --agt-text-strong: var(--foreground, rgba(242, 244, 248, 0.96));
      --agt-text-val: var(--foreground, rgba(242, 244, 248, 0.88));
      --agt-trigger-text: var(--muted-foreground, rgba(242, 244, 248, 0.68));
      --agt-icon-text: var(--muted-foreground, rgba(242, 244, 248, 0.68));
      --agt-icon-hover: var(--foreground, #fff);
      --agt-text-muted: var(--muted-foreground, rgba(242, 244, 248, 0.56));
      --agt-text-subtle: var(--muted-foreground, rgba(242, 244, 248, 0.46));
      --agt-text-dim: var(--placeholder, color-mix(in srgb, var(--foreground, #f2f4f8) 38%, transparent));
      --agt-ice: ${THEMES.dark.iceBlue};
      --agt-ice-soft: ${THEMES.dark.iceBlueSoft};
      --agt-ice-border: ${THEMES.dark.iceBlueBorder};
      --agt-ok: ${THEMES.dark.contextLevels.green};
      --agt-warn: ${THEMES.dark.contextLevels.orange};
      --agt-risk: ${THEMES.dark.contextLevels.red};
      --agt-popover-bg: var(--glass, var(--card, #131317));
      --agt-popover-border: var(--glass-border, var(--border, rgb(255 255 255 / 0.085)));
      --agt-popover-highlight: var(--glass-highlight, transparent);
      --agt-popover-shadow: inset 0 1px 0 var(--agt-popover-highlight), var(--glass-shadow, 0 20px 44px -12px rgb(0 0 0 / 0.375), 0 3px 10px -2px rgb(0 0 0 / 0.275));
      --agt-popover-radius: var(--nux-radius-md, 10px);
      --agt-overview-bg: var(--card, #131317);
      --agt-overview-border: var(--border, rgb(255 255 255 / 0.06));
      --agt-overview-shadow: var(--glass-shadow, 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1));
      --agt-overview-radius: var(--radius-xl, 12px);
      --agt-tip-bg: var(--glass, var(--card, #131317));
      --agt-tip-fg: var(--secondary-foreground, var(--foreground, rgba(242, 244, 248, 0.94)));
      --agt-tip-border: var(--glass-border, var(--border, rgb(255 255 255 / 0.085)));
      --agt-tip-shadow: inset 0 1px 0 var(--glass-highlight, transparent), var(--nux-chip-shadow, 0 4px 12px -4px rgb(0 0 0 / 0.5), 0 1px 2px rgb(0 0 0 / 0.3));
      --agt-est-border: color-mix(in srgb, var(--foreground, #f2f4f8) 14%, transparent);
      --agt-bar-track: color-mix(in srgb, var(--foreground, #f2f4f8) 10%, transparent);
      --agt-stack-track: color-mix(in srgb, var(--foreground, #f2f4f8) 9%, transparent);
      --agt-divider: var(--border, rgb(255 255 255 / 0.06));
      --agt-trigger-hover-bg: var(--secondary, color-mix(in srgb, var(--foreground, #f2f4f8) 8%, transparent));
      --agt-compact-bg: color-mix(in srgb, var(--agt-ice) 12%, transparent);
      --agt-compact-border: color-mix(in srgb, var(--agt-ice) 30%, transparent);
      --agt-seg-bg: color-mix(in srgb, var(--foreground, #f2f4f8) 6%, transparent);
      --agt-seg-border: color-mix(in srgb, var(--foreground, #f2f4f8) 8%, transparent);
      --agt-metric-pill-bg: color-mix(in srgb, var(--foreground, #f2f4f8) 6%, transparent);
      --agt-metric-pill-border: color-mix(in srgb, var(--foreground, #f2f4f8) 7.5%, transparent);
      --agt-seg-active-bg: color-mix(in srgb, var(--agt-ice) 22%, transparent);
      --agt-seg-active-text: var(--foreground, #fff);
      --agt-seg-active-shadow: inset 0 0 0 1px color-mix(in srgb, var(--agt-ice) 32%, transparent);
      --agt-scroll-thumb: color-mix(in srgb, var(--foreground, #ffffff) 16%, transparent);
      --agt-scroll-thumb-hover: color-mix(in srgb, var(--foreground, #ffffff) 32%, transparent);
      --agt-heat-selected: #fff;
      --agt-font-scale: var(--app-font-scale, 1);
      --agt-fs-10: calc(10px * var(--agt-font-scale));
      --agt-fs-11: var(--text-xs, calc(11px * var(--agt-font-scale)));
      --agt-fs-12: var(--text-sm, calc(12px * var(--agt-font-scale)));
      --agt-fs-13: calc(13px * var(--agt-font-scale));
      --agt-fs-15: calc(15px * var(--agt-font-scale));
      --agt-lh-14: calc(14px * var(--agt-font-scale));
      --agt-lh-15: calc(15px * var(--agt-font-scale));
      --agt-lh-16: calc(16px * var(--agt-font-scale));
      --agt-lh-17: calc(17px * var(--agt-font-scale));
      --agt-lh-18: calc(18px * var(--agt-font-scale));
      --agt-fw-normal: var(--font-weight-normal, 400);
      --agt-fw-medium: var(--font-weight-medium, 500);
      --agt-fw-semibold: var(--font-weight-semibold, 600);
      --agt-fw-bold: var(--font-weight-bold, 700);
      font-family: var(--agt-font-family, inherit);
      font-weight: var(--agt-fw-normal);
      font-feature-settings: inherit;
      font-variation-settings: inherit;
      font-variant-ligatures: inherit;
      font-optical-sizing: inherit;
      font-kerning: inherit;
      color: var(--agt-text);
      -webkit-font-smoothing: inherit;
      -moz-osx-font-smoothing: inherit;
      user-select: none;
    }
    :host([data-theme="light"]) {
      color-scheme: light;
      --agt-text: var(--foreground, #1f2328);
      --agt-text-strong: var(--foreground, #111418);
      --agt-text-val: var(--foreground, #1f2328);
      --agt-trigger-text: var(--muted-foreground, #424a53);
      --agt-icon-text: var(--muted-foreground, #59636e);
      --agt-icon-hover: var(--foreground, #1f2328);
      --agt-text-muted: var(--muted-foreground, #59636e);
      --agt-text-subtle: var(--muted-foreground, #656d76);
      --agt-text-dim: var(--placeholder, color-mix(in srgb, var(--foreground, #1f2328) 42%, transparent));
      --agt-ice: ${THEMES.light.iceBlue};
      --agt-ice-soft: ${THEMES.light.iceBlueSoft};
      --agt-ice-border: ${THEMES.light.iceBlueBorder};
      --agt-ok: ${THEMES.light.contextLevels.green};
      --agt-warn: ${THEMES.light.contextLevels.orange};
      --agt-risk: ${THEMES.light.contextLevels.red};
      --agt-popover-bg: var(--glass, var(--card, #ffffff));
      --agt-popover-border: var(--glass-border, var(--border, rgb(10 10 12 / 0.065)));
      --agt-popover-highlight: var(--glass-highlight, transparent);
      --agt-popover-shadow: inset 0 1px 0 var(--agt-popover-highlight), var(--glass-shadow, 0 14px 34px -10px rgb(10 10 12 / 0.06), 0 2px 6px -1px rgb(10 10 12 / 0.025));
      --agt-popover-radius: var(--nux-radius-md, 10px);
      --agt-overview-bg: var(--card, #ffffff);
      --agt-overview-border: var(--border, rgb(10 10 12 / 0.06));
      --agt-overview-shadow: var(--glass-shadow, 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1));
      --agt-overview-radius: var(--radius-xl, 12px);
      --agt-tip-bg: var(--glass, var(--card, #ffffff));
      --agt-tip-fg: var(--secondary-foreground, var(--foreground, #1f2328));
      --agt-tip-border: var(--glass-border, var(--border, rgb(10 10 12 / 0.065)));
      --agt-tip-shadow: inset 0 1px 0 var(--glass-highlight, transparent), var(--nux-chip-shadow, 0 4px 12px -4px rgb(16 24 40 / 0.16), 0 1px 2px rgb(16 24 40 / 0.06));
      --agt-est-border: color-mix(in srgb, var(--foreground, #1f2328) 14%, transparent);
      --agt-bar-track: color-mix(in srgb, var(--foreground, #1f2328) 9%, transparent);
      --agt-stack-track: color-mix(in srgb, var(--foreground, #1f2328) 8%, transparent);
      --agt-divider: var(--border, rgb(10 10 12 / 0.06));
      --agt-trigger-hover-bg: var(--secondary, color-mix(in srgb, var(--foreground, #1f2328) 6%, transparent));
      --agt-compact-bg: color-mix(in srgb, var(--agt-ice) 9%, transparent);
      --agt-compact-border: color-mix(in srgb, var(--agt-ice) 22%, transparent);
      --agt-seg-bg: color-mix(in srgb, var(--foreground, #1f2328) 5.5%, transparent);
      --agt-seg-border: color-mix(in srgb, var(--foreground, #1f2328) 7%, transparent);
      --agt-metric-pill-bg: color-mix(in srgb, var(--foreground, #1f2328) 5%, transparent);
      --agt-metric-pill-border: color-mix(in srgb, var(--foreground, #1f2328) 7%, transparent);
      --agt-seg-active-bg: color-mix(in srgb, var(--agt-ice) 13%, var(--card, #ffffff));
      --agt-seg-active-text: var(--agt-ice);
      --agt-seg-active-shadow: 0 1px 2px color-mix(in srgb, var(--agt-ice) 12%, rgba(15, 23, 42, 0.06)), inset 0 0 0 1px color-mix(in srgb, var(--agt-ice) 24%, transparent);
      --agt-scroll-thumb: color-mix(in srgb, var(--foreground, #0f172a) 18%, transparent);
      --agt-scroll-thumb-hover: color-mix(in srgb, var(--foreground, #0f172a) 34%, transparent);
      --agt-heat-selected: #1b5a94;
    }
    *, *::before, *::after { box-sizing: border-box; }
    button {
      font-family: inherit;
      font-weight: inherit;
      font-feature-settings: inherit;
      font-variation-settings: inherit;
      font-variant-ligatures: inherit;
      letter-spacing: inherit;
      color: inherit;
      border: none;
      background: transparent;
      padding: 0;
      margin: 0;
      cursor: pointer;
      outline: none;
    }
    .agt-num { font-variant-numeric: tabular-nums; }
    .agt-muted { color: var(--agt-text-muted); }
    .agt-dim { color: var(--agt-text-dim); }
    .agt-ice { color: var(--agt-ice); }
    .agt-ok { color: var(--agt-ok); }
    .agt-warn { color: var(--agt-warn); }
    .agt-risk { color: var(--agt-risk); }
    .agt-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      height: 18px;
      padding: 0 6px;
      border-radius: 999px;
      font-size: var(--agt-fs-10);
      font-weight: var(--agt-fw-semibold);
      line-height: 1;
      letter-spacing: 0.02em;
      background: var(--agt-ice-soft);
      color: var(--agt-ice);
      border: 1px solid var(--agt-ice-border);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-badge-close {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: var(--agt-fs-11);
      line-height: 1;
      color: inherit;
      opacity: 0.75;
    }
    .agt-badge-close:hover { opacity: 1; }
    .agt-est-tag,
    .agt-ctx-compact,
    .agt-orch-compact,
    .agt-sub-compact,
    .agt-plan-mult,
    .agt-ctx-pct,
    .agt-kv-model-pct,
    .agt-u-usd,
    .agt-q-pct,
    .agt-pu-cost,
    .agt-pu-empty,
    .agt-sub-cost,
    .agt-sub-count:not([data-active="true"]) {
      display: inline-block;
      font-size: var(--agt-fs-10);
      line-height: 1;
      padding: 3px 6px;
      border-radius: 5px;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-ctx-pct,
    .agt-kv-model-pct,
    .agt-u-usd,
    .agt-q-pct,
    .agt-pu-cost,
    .agt-sub-cost {
      background: var(--agt-metric-pill-bg);
      border: 1px solid var(--agt-metric-pill-border);
      text-align: right;
    }
    .agt-u-usd[data-unpriced="true"],
    .agt-pu-cost[data-unpriced="true"],
    .agt-sub-cost[data-unpriced="true"],
    .agt-pu-empty {
      background: transparent;
      border: 1px dashed var(--agt-est-border);
      color: var(--agt-text-subtle);
      font-weight: var(--agt-fw-normal);
    }
    .agt-ctx-tok,
    .agt-kv-model-tok,
    .agt-pu-tok,
    .agt-u-tok,
    .agt-orch-tok,
    .agt-sub-tok {
      text-align: right;
      font-size: var(--agt-fs-11);
      font-weight: var(--agt-fw-medium);
      line-height: var(--agt-lh-16);
      letter-spacing: -0.01em;
    }
    .agt-ctx-compact,
    .agt-orch-compact,
    .agt-sub-compact {
      padding-left: 7px;
      padding-right: 7px;
      border-radius: 999px;
      background: var(--agt-compact-bg);
      border: 1px solid var(--agt-compact-border);
      color: var(--agt-ice);
      font-weight: var(--agt-fw-semibold);
    }
    .agt-est-tag {
      font-weight: var(--agt-fw-medium);
      color: var(--agt-text-subtle);
      background: var(--agt-metric-pill-bg);
      border: 1px solid var(--agt-metric-pill-border);
    }
    @supports (text-box-trim: trim-both) {
      .agt-trigger-val,
      .agt-plan-name,
      .agt-plan-mult,
      .agt-est-tag,
      .agt-ctx-compact,
      .agt-orch-compact,
      .agt-sub-compact,
      .agt-ctx-pct,
      .agt-kv-model-pct,
      .agt-u-usd,
      .agt-q-pct,
      .agt-pu-cost,
      .agt-pu-empty,
      .agt-sub-cost,
      .agt-badge > span,
      .agt-sub-count:not([data-active="true"]),
      .agt-sub-count[data-active="true"] > span:last-child,
      .agt-card-title,
      .agt-sec-head > span:first-child,
      .agt-hero-cost .agt-hero-val,
      .agt-ctx-tok,
      .agt-orch-tok,
      .agt-kv-model-tok,
      .agt-sub-head-tok,
      .agt-sub-tok,
      .agt-sub-status > span:last-child,
      .agt-q-word,
      .agt-q-time,
      .agt-pu-tok,
      .agt-u-tok {
        text-box-trim: trim-both;
        text-box-edge: cap alphabetic;
      }
    }
    @supports not (text-box-trim: trim-both) {
      .agt-est-tag,
      .agt-plan-mult,
      .agt-ctx-compact,
      .agt-ctx-pct,
      .agt-kv-model-pct,
      .agt-u-usd,
      .agt-q-pct,
      .agt-pu-cost,
      .agt-pu-empty,
      .agt-sub-cost,
      .agt-orch-compact,
      .agt-sub-count:not([data-active="true"]),
      .agt-sub-compact {
        padding-top: 4px;
        padding-bottom: 3px;
      }
      .agt-tab-btn,
      .agt-seg-btn,
      .agt-tip:not([data-multiline="true"]) {
        padding-top: 1px;
      }
    }
    .agt-popover {
      position: fixed;
      inset: auto;
      margin: 0;
      padding: 0;
      overflow-x: hidden;
      z-index: 2147483000;
      background: var(--agt-popover-bg);
      -webkit-backdrop-filter: blur(20px) saturate(1.6);
      backdrop-filter: blur(20px) saturate(1.6);
      border: 1px solid var(--agt-popover-border);
      border-radius: var(--agt-popover-radius);
      box-shadow: var(--agt-popover-shadow);
      color: var(--agt-text);
      font-family: inherit;
      font-size: var(--agt-fs-12);
      line-height: var(--agt-lh-16);
      overflow-y: auto;
      max-height: calc(100vh - 72px);
    }
    .agt-popover[hidden],
    .agt-popover:not([data-open="true"]) {
      display: none !important;
      animation: none !important;
    }
    .agt-popover::-webkit-scrollbar,
    .agt-panel-body::-webkit-scrollbar,
    .agt-sub-list::-webkit-scrollbar {
      width: 5px;
      height: 5px;
    }
    .agt-popover::-webkit-scrollbar-track,
    .agt-panel-body::-webkit-scrollbar-track,
    .agt-sub-list::-webkit-scrollbar-track {
      background: transparent;
    }
    .agt-popover::-webkit-scrollbar-thumb,
    .agt-panel-body::-webkit-scrollbar-thumb,
    .agt-sub-list::-webkit-scrollbar-thumb {
      background: var(--agt-scroll-thumb);
      border-radius: 999px;
    }
    .agt-popover::-webkit-scrollbar-thumb:hover,
    .agt-sub-list::-webkit-scrollbar-thumb:hover {
      background: var(--agt-scroll-thumb-hover);
    }
    .agt-tip {
      position: fixed;
      inset: auto;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin: 0;
      height: 26px;
      padding: 0 11px;
      z-index: 2147483100;
      width: max-content;
      max-width: min(360px, calc(100vw - 16px));
      border-radius: 999px;
      background: var(--agt-tip-bg);
      -webkit-backdrop-filter: blur(20px) saturate(1.6);
      backdrop-filter: blur(20px) saturate(1.6);
      border: 1px solid var(--agt-tip-border);
      box-shadow: var(--agt-tip-shadow);
      color: var(--agt-tip-fg);
      font-family: inherit;
      font-size: var(--agt-fs-12);
      font-weight: var(--agt-fw-normal);
      line-height: 1;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      overflow: hidden;
      pointer-events: none;
    }
    .agt-tip[data-multiline="true"] {
      display: block;
      height: auto;
      width: max-content;
      border-radius: 10px;
      padding: 6px 10px;
      line-height: var(--agt-lh-16);
      white-space: pre-line;
      overflow-wrap: break-word;
    }
    .agt-tip[data-rich="true"] {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      justify-content: flex-start;
      height: auto;
      min-width: 216px;
      max-width: min(248px, calc(100vw - 16px));
      border-radius: 10px;
      padding: 8px 10px;
      line-height: var(--agt-lh-16);
      white-space: normal;
    }
    .agt-tip-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 5px;
      margin-bottom: 5px;
      border-bottom: 1px solid var(--agt-divider);
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-15);
    }
    .agt-tip-head-main {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
    }
    .agt-tip-cat {
      font-weight: var(--agt-fw-semibold);
      color: var(--agt-text-strong);
      white-space: nowrap;
    }
    .agt-tip-cnt {
      color: var(--agt-text-muted);
      white-space: nowrap;
    }
    .agt-tip-est {
      font-size: var(--agt-fs-10);
      line-height: var(--agt-lh-14);
      font-weight: var(--agt-fw-medium);
      color: var(--agt-text-dim);
      flex-shrink: 0;
    }
    .agt-tip-rows {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .agt-tip-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
    }
    .agt-tip-lbl {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--agt-text);
    }
    .agt-tip-val {
      flex-shrink: 0;
      font-weight: var(--agt-fw-medium);
      color: var(--agt-text-val);
      white-space: nowrap;
    }
    .agt-tip-more {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-top: 4px;
      padding-top: 4px;
      border-top: 1px dashed var(--agt-divider);
      font-size: var(--agt-fs-10);
      line-height: var(--agt-lh-15);
      color: var(--agt-text-muted);
    }
    .agt-tip-more-val {
      flex-shrink: 0;
      font-size: var(--agt-fs-11);
      white-space: nowrap;
    }
    .agt-tip[hidden],
    .agt-tip:not([data-open="true"]) {
      display: none !important;
      animation: none !important;
    }
    .agt-bar-track,
    .agt-sub-bar {
      height: 4px;
      border-radius: 999px;
      background: var(--agt-bar-track);
      overflow: hidden;
    }
    .agt-bar-fill,
    .agt-sub-bar-fill {
      height: 100%;
      border-radius: 999px;
      background: var(--agt-ice);
    }
    .agt-ring-svg { display: block; flex-shrink: 0; }
    .agt-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      display: inline-block;
      flex-shrink: 0;
    }
    .agt-sec {
      padding: 9px 0;
      border-top: 1px solid var(--agt-divider);
    }
    .agt-sec-tight {
      padding: 7px 0;
      border-top: 1px solid var(--agt-divider);
    }
    .agt-sec-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      font-weight: var(--agt-fw-semibold);
      margin-bottom: 6px;
    }
    .agt-sec-head-muted {
      font-weight: var(--agt-fw-normal);
      color: var(--agt-text-muted);
    }
    .agt-sec-head-actions {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .agt-tri-cell,
    .agt-stat-cell {
      min-width: 0;
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      gap: 2px;
      padding: 7px 8px;
      border-radius: 8px;
      background: var(--agt-seg-bg);
      border: 1px solid var(--agt-seg-border);
      text-align: left;
      transition: background-color 120ms ease, border-color 120ms ease;
    }
    .agt-tri-cell[data-tip]:hover,
    .agt-stat-cell[data-tip]:hover {
      background: var(--agt-trigger-hover-bg);
    }
    .agt-tri-lbl,
    .agt-stat-lbl {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 5px;
      font-size: var(--agt-fs-10);
      font-weight: var(--agt-fw-medium);
      line-height: var(--agt-lh-14);
      color: var(--agt-text-muted);
      white-space: nowrap;
      min-width: 0;
    }
    .agt-tri-lbl > span:last-child {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .agt-tri-val,
    .agt-stat-val {
      font-size: var(--agt-fs-13);
      font-weight: var(--agt-fw-semibold);
      line-height: var(--agt-lh-18);
      color: var(--agt-text-val);
      white-space: nowrap;
      letter-spacing: -0.01em;
    }
    .agt-card > .agt-sec:last-child,
    .agt-card > .agt-sec-tight:last-child,
    .agt-panel-body > .agt-sec:last-child,
    .agt-panel-body > .agt-sec-tight:last-child {
      padding-bottom: 0;
    }
    @supports not (backdrop-filter: blur(1px)) {
      .agt-popover,
      .agt-tip {
        background: var(--agt-overview-bg);
      }
    }
    @media (prefers-reduced-transparency: reduce) {
      .agt-popover,
      .agt-tip {
        background: var(--agt-overview-bg);
        -webkit-backdrop-filter: none;
        backdrop-filter: none;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { transition: none !important; }
    }
  `;

  const SUBAGENT_BADGE_CSS = `
    :host {
      display: inline-flex;
      align-items: center;
      margin-left: auto;
      flex-shrink: 0;
      vertical-align: middle;
    }
    .agt-tl-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 18px;
      padding: 0 6px;
      border-radius: 999px;
      background: var(--agt-seg-bg);
      border: 1px solid var(--agt-seg-border);
      font-size: var(--agt-fs-11);
      line-height: 1;
      color: var(--agt-text-muted);
      white-space: nowrap;
      pointer-events: none;
    }
    .agt-tl-pct { font-weight: var(--agt-fw-semibold); color: var(--agt-text); }
    .agt-tl-model {
      color: var(--agt-text-muted);
      max-width: 84px;
      overflow: hidden;
      text-overflow: ellipsis;
      padding: 3px 0;
      margin: -3px 0;
    }
  `;

  return {
    SHARED_CSS,
    SUBAGENT_BADGE_CSS
  };
});
