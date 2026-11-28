(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.cssTopbar = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TOPBAR_CSS = `
    :host {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
      vertical-align: middle;
      -webkit-app-region: no-drag;
    }
    .agt-topbar-group {
      display: inline-flex;
      align-items: center;
      position: relative;
      height: 28px;
      white-space: nowrap;
    }
    .agt-topbar-trigger {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      padding: 0;
      border-radius: 8px;
      contain: paint;
      overflow: hidden;
      color: var(--secondary-foreground, var(--agt-trigger-text));
      background: transparent;
      transition: background-color 120ms ease, color 120ms ease;
    }
    .agt-topbar-trigger:hover,
    .agt-topbar-trigger[aria-expanded="true"] {
      background: var(--agt-trigger-hover-bg);
      color: var(--agt-text-strong);
    }
    .agt-ring-slot,
    .agt-gauge-stage {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      flex-shrink: 0;
      pointer-events: none;
    }
    .agt-dual-gauge {
      position: absolute;
      inset: 0;
      overflow: hidden;
    }
    .agt-gauge-symbol {
      position: relative;
      display: block;
      flex-shrink: 0;
    }
    .agt-arc-seg > path {
      transition: d 180ms cubic-bezier(0.2, 0, 0, 1), stroke-width 180ms cubic-bezier(0.2, 0, 0, 1);
    }
    .agt-arc-seg[data-arc="5h"] > path {
      d: path("M 4.34 5.57 A 10 10 0 0 1 19.66 5.57");
    }
    .agt-arc-seg[data-arc="5h"][data-hovered="true"] > path {
      d: path("M 3.57 4.93 A 11 11 0 0 1 20.43 4.93");
      stroke-width: 2.25;
    }
    .agt-arc-seg[data-arc="7d"] > path {
      d: path("M 2.15 10.26 A 10 10 0 1 0 21.85 10.26");
    }
    .agt-arc-seg[data-arc="7d"][data-hovered="true"] > path {
      d: path("M 1.17 10.09 A 11 11 0 1 0 22.83 10.09");
      stroke-width: 2.25;
    }
    .agt-arc-seg[data-muted="true"] > path {
      stroke-width: 1.4;
    }
    .agt-popover {
      overflow-y: hidden;
      background: var(--agt-overview-bg);
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
      border-color: var(--agt-overview-border);
      border-radius: var(--agt-overview-radius);
      box-shadow: var(--agt-overview-shadow);
    }
    .agt-panel {
      width: 388px;
      max-height: calc(100vh - 72px);
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0;
      overflow: hidden;
    }
    .agt-account-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 14px;
      border-bottom: 1px solid var(--agt-divider);
      flex-shrink: 0;
    }
    .agt-plan-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      height: 26px;
      padding: 0 10px;
      border-radius: 9999px;
      font-size: var(--agt-fs-11);
      font-weight: var(--agt-fw-semibold);
      line-height: 1;
      letter-spacing: -0.005em;
      white-space: nowrap;
      flex-shrink: 0;
      border: 1px solid var(--agt-seg-border);
      background: var(--agt-seg-bg);
      color: var(--agt-text-muted);
    }
    .agt-plan-badge[data-has-icon="true"] {
      padding: 0 10px 0 8px;
    }
    .agt-plan-badge[data-has-mult="true"] {
      padding: 0 5px 0 9px;
    }
    .agt-plan-symbol {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .agt-plan-name { white-space: nowrap; }
    .agt-plan-mult {
      border-radius: 9999px;
      font-weight: var(--agt-fw-bold);
      letter-spacing: 0.01em;
      background: color-mix(in srgb, currentColor 14%, transparent);
      border: 1px solid color-mix(in srgb, currentColor 24%, transparent);
      color: inherit;
    }
    .agt-plan-badge[data-plan^="ultra"] {
      color: #f8f9fa;
      background: #202124;
      border-color: #5f6368;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
    }
    .agt-plan-badge[data-plan^="ultra"] .agt-plan-symbol { color: #f3d28f; }
    .agt-plan-badge[data-plan^="ultra"] .agt-plan-mult {
      background: rgba(243, 210, 143, 0.14);
      border-color: rgba(243, 210, 143, 0.34);
      color: #f3d28f;
    }
    .agt-plan-badge[data-plan="ultra5"] {
      background: #202124;
      border-color: #ad905b;
      box-shadow: inset 0 1px 0 rgba(238, 219, 184, 0.27);
    }
    .agt-plan-badge[data-plan="ultra5"] .agt-plan-mult {
      background: rgba(243, 210, 143, 0.15);
      border-color: rgba(173, 144, 91, 0.48);
      color: #f3d28f;
    }
    .agt-plan-badge[data-plan="ultra20"] {
      background: linear-gradient(110deg, #171819, #303033 60%, #24211a);
      border-color: #e7c37b;
      box-shadow: 0 0 0 1px rgba(215, 182, 110, 0.14), 0 2px 10px rgba(185, 152, 76, 0.16), inset 0 1px 0 rgba(255, 240, 201, 0.34);
    }
    .agt-plan-badge[data-plan="ultra20"] .agt-plan-symbol { color: #f9df9b; }
    .agt-plan-badge[data-plan="ultra20"] .agt-plan-mult {
      background: rgba(249, 223, 155, 0.16);
      border-color: rgba(231, 195, 123, 0.46);
      color: #f9df9b;
    }
    .agt-plan-badge[data-plan="pro"] {
      background: linear-gradient(110deg, #1c3b54, #204539);
      color: #d6f1ff;
      border-color: #426b79;
    }
    .agt-plan-badge[data-plan="pro"] .agt-plan-symbol { color: #8ad8ff; }
    .agt-plan-badge[data-plan="plus"] {
      background: linear-gradient(110deg, #4a3521, #453d27);
      color: #ffedcf;
      border-color: #79633f;
    }
    .agt-plan-badge[data-plan="plus"] .agt-plan-symbol { color: #f7cd82; }
    .agt-plan-badge[data-plan="team"] {
      background: linear-gradient(110deg, #3c2854, #4d2c47);
      color: #f3e1ff;
      border-color: #795689;
    }
    .agt-plan-badge[data-plan="team"] .agt-plan-symbol { color: #dfb8ff; }
    :host([data-theme="light"]) .agt-plan-badge[data-plan="pro"] {
      background: linear-gradient(115deg, #e0edff, #e0faf4);
      color: #155b69;
      border-color: #bbd9f3;
      box-shadow: 0 1px 6px rgba(57, 124, 189, 0.08);
    }
    :host([data-theme="light"]) .agt-plan-badge[data-plan="pro"] .agt-plan-symbol { color: #0f6cbd; }
    :host([data-theme="light"]) .agt-plan-badge[data-plan="plus"] {
      background: linear-gradient(110deg, #fff0d7, #fff8ed);
      color: #815013;
      border-color: #ecd3a7;
    }
    :host([data-theme="light"]) .agt-plan-badge[data-plan="plus"] .agt-plan-symbol { color: #b0650e; }
    :host([data-theme="light"]) .agt-plan-badge[data-plan="team"] {
      background: linear-gradient(110deg, #efe3ff, #fae9f4);
      color: #643785;
      border-color: #dec7ee;
    }
    :host([data-theme="light"]) .agt-plan-badge[data-plan="team"] .agt-plan-symbol { color: #6e3996; }
    .agt-panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 14px;
      border-bottom: 1px solid var(--agt-divider);
      flex-shrink: 0;
    }
    .agt-panel-body {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      padding: 0 14px 10px;
    }
    .agt-panel-body > .agt-sec:first-child { border-top: none; }
    .agt-head-left { display: flex; align-items: center; gap: 7px; min-width: 0; }
    .agt-head-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .agt-updated-lbl { font-size: var(--agt-fs-11); line-height: var(--agt-lh-16); }
    .agt-tab-seg,
    .agt-seg {
      display: inline-flex;
      align-items: center;
      gap: 1px;
      padding: 2px;
      border-radius: 7px;
      background: var(--agt-seg-bg);
      border: 1px solid var(--agt-seg-border);
      flex-shrink: 0;
    }
    .agt-tab-btn,
    .agt-seg-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 22px;
      padding: 0 9px;
      border-radius: 5px;
      font-size: var(--agt-fs-11);
      font-weight: var(--agt-fw-semibold);
      line-height: 1;
      color: var(--agt-text-muted);
      white-space: nowrap;
      transition: background-color 120ms ease, color 120ms ease, box-shadow 120ms ease;
    }
    .agt-tab-btn:hover,
    .agt-seg-btn:hover { color: var(--agt-text-strong); }
    .agt-tab-btn[data-active="true"],
    .agt-seg-btn[data-active="true"] {
      background: var(--agt-seg-active-bg);
      color: var(--agt-seg-active-text);
      box-shadow: var(--agt-seg-active-shadow);
    }
    .agt-icon-btn {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--agt-icon-text);
      transition: background-color 120ms ease, color 120ms ease;
    }
    .agt-icon-btn:hover { background: var(--agt-trigger-hover-bg); color: var(--agt-icon-hover); }
    .agt-pool-sec { display: flex; flex-direction: column; gap: 7px; }
    .agt-pool-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 18px;
    }
    .agt-pool-title {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: var(--agt-fs-12);
      line-height: var(--agt-lh-16);
      font-weight: var(--agt-fw-semibold);
    }
    .agt-win-row { display: flex; flex-direction: column; gap: 4px; }
    .agt-win-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      min-height: 20px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
    }
    .agt-win-lbl {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      color: var(--agt-text-muted);
      min-width: 0;
    }
    .agt-win-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      opacity: 0.85;
    }
    .agt-quota-meta {
      display: inline-grid;
      grid-template-columns: minmax(0, auto) 42px;
      column-gap: 7px;
      align-items: center;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-q-pct {
      width: 42px;
      font-weight: var(--agt-fw-semibold);
      color: var(--agt-text-val);
    }
    .agt-q-pct[data-tone="warn"] {
      color: var(--agt-warn);
      border-color: color-mix(in srgb, var(--agt-warn) 28%, transparent);
      background: color-mix(in srgb, var(--agt-warn) 10%, transparent);
    }
    .agt-q-pct[data-tone="risk"] {
      color: var(--agt-risk);
      border-color: color-mix(in srgb, var(--agt-risk) 30%, transparent);
      background: color-mix(in srgb, var(--agt-risk) 11%, transparent);
    }
    .agt-q-phrase {
      display: inline-flex;
      align-items: center;
      justify-content: flex-end;
      gap: 4px;
      white-space: nowrap;
    }
    .agt-q-word { color: var(--agt-text-subtle); }
    .agt-q-time { color: var(--agt-text-muted); font-weight: var(--agt-fw-medium); }
    .agt-pool-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 20px;
      padding-top: 2px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      white-space: nowrap;
    }
    .agt-pool-usage {
      display: inline-grid;
      grid-template-columns: minmax(48px, auto) 62px;
      column-gap: 7px;
      align-items: center;
      white-space: nowrap;
      flex-shrink: 0;
      color: var(--agt-text-muted);
    }
    .agt-pu-tok { color: var(--agt-text-muted); }
    .agt-pu-cost {
      width: 62px;
      font-weight: var(--agt-fw-semibold);
      color: var(--agt-text-val);
      letter-spacing: -0.01em;
    }
    .agt-pu-empty { padding-left: 7px; padding-right: 7px; }
    .agt-profile {
      display: flex;
      align-items: center;
      gap: 9px;
      flex: 1 1 auto;
      min-width: 0;
    }
    .agt-avatar {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      flex-shrink: 0;
      object-fit: cover;
      background: var(--agt-ice-soft);
      border: 1px solid var(--agt-ice-border);
      color: var(--agt-ice);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: var(--agt-fs-11);
      font-weight: var(--agt-fw-semibold);
    }
    .agt-profile-info { min-width: 0; flex: 1; }
    .agt-profile-name {
      font-size: var(--agt-fs-13);
      font-weight: var(--agt-fw-semibold);
      line-height: var(--agt-lh-17);
      color: var(--agt-text-strong);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .agt-profile-mail {
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-15);
      color: var(--agt-text-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .agt-summary-5 { display: flex; flex-direction: column; gap: 6px; }
    .agt-kpi-row-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
    .agt-kpi-row-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    .agt-stat-cell[data-hero="true"] { padding: 8px 10px; }
    .agt-stat-cell[data-hero="true"] .agt-stat-val {
      font-size: var(--agt-fs-15);
      line-height: var(--agt-lh-18);
      letter-spacing: -0.015em;
    }
    .agt-dots {
      display: grid;
      grid-template-columns: repeat(30, 10px);
      justify-content: space-between;
      align-items: center;
    }
    .agt-heat-dot {
      width: 10px;
      height: 10px;
      border-radius: 2.5px;
      transition: transform 100ms ease, box-shadow 100ms ease;
    }
    .agt-heat-dot:hover { transform: scale(1.18); }
    .agt-heat-dot[data-selected="true"] { box-shadow: 0 0 0 1.5px var(--agt-heat-selected); }
    .agt-model-list { display: flex; flex-direction: column; gap: 8px; }
    .agt-top-list { display: flex; flex-direction: column; gap: 2px; }
    .agt-model-row { display: flex; flex-direction: column; gap: 4px; }
    .agt-model-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 20px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
    }
    .agt-model-top > span:first-child {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: var(--agt-fw-medium);
      color: var(--agt-text-val);
    }
    .agt-usage-meta {
      display: inline-grid;
      grid-template-columns: minmax(48px, auto) 60px;
      column-gap: 7px;
      align-items: center;
      white-space: nowrap;
      flex-shrink: 0;
      color: var(--agt-text-muted);
    }
    .agt-u-tok { color: var(--agt-text-muted); }
    .agt-u-usd {
      width: 60px;
      font-weight: var(--agt-fw-semibold);
      color: var(--agt-text-val);
      letter-spacing: -0.01em;
    }
    .agt-top-item {
      margin: 0 -7px;
      padding: 5px 7px;
      border-radius: 7px;
      background: transparent;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      transition: background-color 120ms ease;
    }
    .agt-top-item:hover { background: var(--agt-trigger-hover-bg); }
    .agt-top-main {
      min-width: 0;
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .agt-top-title {
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      font-weight: var(--agt-fw-medium);
      color: var(--agt-text-val);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .agt-top-sub {
      font-size: var(--agt-fs-10);
      line-height: var(--agt-lh-14);
      color: var(--agt-text-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `;

  return { TOPBAR_CSS };
});
