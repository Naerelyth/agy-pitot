(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.cssComposer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const COMPOSER_CSS = `
    :host {
      display: inline-flex;
      align-items: center;
      vertical-align: middle;
      min-width: 0;
    }
    .agt-comp-row {
      display: inline-flex;
      align-items: center;
      position: relative;
      height: 26px;
      white-space: nowrap;
      gap: 2px;
      padding: 0;
      margin: 0 2px 0 6px;
      min-width: 0;
    }
    .agt-comp-row[data-compact="true"],
    .agt-comp-row[data-density="compact"] {
      gap: 1px;
      margin: 0 1px 0 4px;
    }
    .agt-comp-row[data-density="tight"],
    .agt-comp-row[data-density="icons"] {
      gap: 1px;
      margin: 0 1px 0 3px;
    }
    .agt-comp-row[data-fallback="true"] {
      width: 100%;
      margin: 0;
      padding: 4px 6px 0;
      height: auto;
      justify-content: flex-start;
      overflow: hidden;
    }
    .agt-model-pill {
      display: inline-flex;
      align-items: center;
      max-width: 110px;
      height: 20px;
      padding: 0 8px;
      margin-right: 2px;
      border-radius: 999px;
      font-size: var(--agt-fs-11);
      font-weight: var(--agt-fw-normal);
      line-height: 1;
      color: var(--agt-trigger-text);
      background: var(--agt-seg-bg);
      border: 1px solid var(--agt-seg-border);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex-shrink: 1;
    }
    .agt-model-pill[hidden] { display: none !important; }
    .agt-trigger {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      height: 26px;
      padding: 0 8px;
      border-radius: 999px;
      font-size: var(--agt-fs-12);
      font-weight: var(--agt-fw-normal);
      line-height: 1;
      color: var(--agt-trigger-text);
      transition: background-color 120ms ease, color 120ms ease;
      flex-shrink: 0;
    }
    .agt-comp-row[data-compact="true"] .agt-trigger,
    .agt-comp-row[data-density="compact"] .agt-trigger {
      padding: 0 6px;
      gap: 3px;
    }
    .agt-trigger[data-empty="true"] {
      width: 26px;
      padding: 0;
      gap: 0;
    }
    .agt-trigger[data-empty="true"] .agt-trigger-val { display: none; }
    .agt-trigger[data-hidden="true"],
    .agt-trigger[hidden] { display: none !important; }
    .agt-comp-row[data-density="tight"] [data-slot="session-val"] { display: none; }
    .agt-comp-row[data-density="tight"] [data-trigger="session"] {
      width: 26px;
      padding: 0;
      gap: 0;
    }
    .agt-comp-row[data-density="icons"] .agt-trigger {
      width: 24px;
      height: 24px;
      padding: 0;
      gap: 0;
    }
    .agt-comp-row[data-density="icons"] .agt-trigger-val,
    .agt-comp-row[data-density="icons"] .agt-model-pill { display: none; }
    .agt-comp-row[data-density="minimal"] .agt-trigger {
      width: 24px;
      height: 24px;
      padding: 0;
      gap: 0;
    }
    .agt-comp-row[data-density="minimal"] [data-trigger="session"],
    .agt-comp-row[data-density="minimal"] [data-trigger="subagents"],
    .agt-comp-row[data-density="minimal"] .agt-model-pill,
    .agt-comp-row[data-density="minimal"] [data-slot="ctx-pct"] { display: none !important; }
    .agt-trigger:hover,
    .agt-trigger[aria-expanded="true"] {
      background: var(--agt-trigger-hover-bg);
      color: var(--agt-text-strong);
    }
    .agt-trigger[data-dim="true"] { color: var(--agt-text-dim); }
    .agt-trigger[data-highlight="true"] { color: var(--agt-ice); }
    .agt-card {
      width: 296px;
      max-width: calc(100vw - 16px);
      padding: 10px 13px;
      display: flex;
      flex-direction: column;
      gap: 0;
    }
    .agt-card.agt-card-ctx { width: 308px; max-width: calc(100vw - 16px); }
    .agt-card.agt-card-sub { width: 348px; max-width: calc(100vw - 16px); }
    .agt-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 24px;
      line-height: var(--agt-lh-16);
      padding: 0 0 8px;
    }
    .agt-card-title { font-size: var(--agt-fs-12); font-weight: var(--agt-fw-semibold); line-height: var(--agt-lh-16); }
    .agt-card-sub {
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      color: var(--agt-text-muted);
      white-space: nowrap;
      flex-shrink: 0;
      text-align: right;
    }
    .agt-hero-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .agt-hero-tok { display: inline-flex; align-items: baseline; }
    .agt-hero-val {
      font-size: var(--agt-fs-15);
      font-weight: var(--agt-fw-semibold);
      color: var(--agt-text-val);
      line-height: var(--agt-lh-18);
      letter-spacing: -0.01em;
    }
    .agt-hero-unit {
      font-size: var(--agt-fs-11);
      font-weight: var(--agt-fw-normal);
      line-height: var(--agt-lh-16);
      color: var(--agt-text-subtle);
      margin-left: 3px;
    }
    .agt-hero-cost { display: inline-flex; align-items: center; gap: 6px; }
    .agt-hero-bot {
      margin-top: 5px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
    }
    .agt-hero-turns { white-space: nowrap; flex-shrink: 0; }
    .agt-hero-split {
      color: var(--agt-text-muted);
      font-weight: var(--agt-fw-medium);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: right;
      min-width: 0;
    }
    .agt-head-live {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: var(--agt-fs-11);
      font-weight: var(--agt-fw-medium);
      line-height: var(--agt-lh-16);
      color: var(--agt-ice);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-head-age {
      font-size: var(--agt-fs-11);
      font-weight: var(--agt-fw-normal);
      line-height: var(--agt-lh-16);
      color: var(--agt-text-muted);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-model-chip {
      color: var(--agt-ice);
      font-size: var(--agt-fs-11);
      font-weight: var(--agt-fw-medium);
      line-height: var(--agt-lh-16);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: right;
      max-width: 168px;
      min-width: 0;
      flex-shrink: 1;
    }
    .agt-sec-head-meta {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-hit-val { font-weight: var(--agt-fw-semibold); }
    .agt-cache-win-inline { font-weight: var(--agt-fw-medium); }
    .agt-stack-bar {
      height: 6px;
      border-radius: 999px;
      background: var(--agt-stack-track);
      overflow: hidden;
      display: flex;
      gap: 1px;
    }
    .agt-tok-mix {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      margin-top: 8px;
    }
    .agt-tok-col {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .agt-tok-lbl {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: var(--agt-fs-10);
      font-weight: var(--agt-fw-medium);
      line-height: var(--agt-lh-14);
      color: var(--agt-text-muted);
      white-space: nowrap;
      min-width: 0;
    }
    .agt-tok-val {
      font-size: var(--agt-fs-13);
      font-weight: var(--agt-fw-semibold);
      line-height: var(--agt-lh-18);
      color: var(--agt-text-val);
      white-space: nowrap;
      letter-spacing: -0.01em;
    }
    .agt-tok-sub,
    .agt-tri-sub {
      font-size: var(--agt-fs-10);
      font-weight: var(--agt-fw-normal);
      line-height: var(--agt-lh-14);
      color: var(--agt-text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .agt-tri-row {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
    }
    .agt-models-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .agt-sub-detail-row,
    .agt-kv-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      min-width: 0;
    }
    .agt-sub-detail-lbl,
    .agt-kv-lbl {
      color: var(--agt-text-muted);
      flex-shrink: 0;
    }
    .agt-sub-detail-val,
    .agt-kv-val {
      color: var(--agt-text-val);
      font-weight: var(--agt-fw-medium);
      text-align: right;
      min-width: 0;
    }
    .agt-kv-val {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .agt-sub-detail-val {
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .agt-kv-models {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-bottom: 7px;
      margin-bottom: 2px;
      border-bottom: 1px solid var(--agt-divider);
    }
    .agt-kv-model-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 20px;
      padding-left: 8px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      min-width: 0;
    }
    .agt-kv-model-name {
      color: var(--agt-text-val);
      font-weight: var(--agt-fw-medium);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .agt-kv-model-meta {
      color: var(--agt-text-muted);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-kv-model-meta-grid {
      display: inline-grid;
      grid-template-columns: minmax(46px, auto) 40px;
      column-gap: 7px;
      align-items: center;
      color: var(--agt-text-muted);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-kv-model-tok { color: var(--agt-text-muted); }
    .agt-kv-model-pct {
      width: 40px;
      font-weight: var(--agt-fw-medium);
      color: var(--agt-text-val);
    }
    .agt-kv-model-more {
      padding-left: 8px;
      font-size: var(--agt-fs-10);
      line-height: var(--agt-lh-14);
      color: var(--agt-text-muted);
    }
    .agt-ctx-list { display: flex; flex-direction: column; gap: 3px; }
    .agt-ctx-bar {
      height: 6px;
      border-radius: 999px;
      background: var(--agt-bar-track);
      overflow: hidden;
      display: flex;
      gap: 1px;
      margin-bottom: 4px;
    }
    .agt-ctx-seg {
      height: 100%;
      min-width: 2px;
      border-radius: 1px;
      transition: opacity 120ms ease, filter 120ms ease;
    }
    .agt-ctx-seg:first-child { border-top-left-radius: 999px; border-bottom-left-radius: 999px; }
    .agt-ctx-seg:last-child { border-top-right-radius: 999px; border-bottom-right-radius: 999px; }
    .agt-ctx-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      min-height: 20px;
      margin: 0 -5px;
      padding: 2px 5px;
      border-radius: 6px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      transition: background-color 120ms ease, opacity 120ms ease;
    }
    .agt-ctx-row[data-cat]:hover,
    .agt-ctx-row[data-cat][data-cat-active="true"] {
      background: var(--agt-trigger-hover-bg);
    }
    .agt-ctx-list[data-has-hover="true"] .agt-ctx-seg:not([data-cat-active="true"]),
    .agt-ctx-list[data-has-hover="true"] .agt-ctx-row[data-cat]:not([data-cat-active="true"]) {
      opacity: 0.28;
    }
    .agt-ctx-list[data-has-hover="true"] .agt-ctx-seg[data-cat-active="true"] {
      filter: brightness(1.16);
    }
    .agt-ctx-lbl {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .agt-ctx-lbl > span:last-child {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .agt-swatch {
      width: 8px;
      height: 8px;
      border-radius: 2px;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14);
      display: inline-block;
      flex-shrink: 0;
    }
    :host([data-theme="light"]) .agt-swatch {
      box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.12);
    }
    .agt-swatch-hollow {
      width: 8px;
      height: 8px;
      border-radius: 2px;
      border: 1px solid var(--agt-text-dim);
      background: transparent;
      display: inline-block;
      flex-shrink: 0;
    }
    .agt-ctx-meta {
      display: inline-grid;
      grid-template-columns: minmax(46px, auto) 46px;
      column-gap: 7px;
      align-items: center;
      flex-shrink: 0;
      color: var(--agt-text-muted);
    }
    .agt-ctx-tok { color: var(--agt-text-val); }
    .agt-ctx-pct {
      width: 46px;
      background: var(--agt-metric-pill-bg);
      border: 1px solid var(--agt-metric-pill-border);
      text-align: right;
      font-weight: var(--agt-fw-medium);
      color: var(--agt-text-muted);
      transition: color 120ms ease, border-color 120ms ease;
    }
    .agt-ctx-row[data-cat]:hover .agt-ctx-pct,
    .agt-ctx-row[data-cat][data-cat-active="true"] .agt-ctx-pct {
      color: var(--agt-text-strong);
      border-color: var(--agt-est-border);
    }
    .agt-ctx-row.agt-muted .agt-ctx-tok {
      color: var(--agt-text-muted);
      font-weight: var(--agt-fw-normal);
    }
    .agt-ctx-row.agt-muted .agt-ctx-pct {
      background: transparent;
      border: 1px dashed var(--agt-est-border);
      color: var(--agt-text-subtle);
      font-weight: var(--agt-fw-normal);
    }
    .agt-ctx-sublist {
      display: flex;
      flex-direction: column;
      gap: 3px;
      margin-top: 4px;
      padding-top: 7px;
      border-top: 1px solid var(--agt-divider);
    }
    .agt-trend-wrap {
      margin-top: 4px;
      padding-top: 7px;
      border-top: 1px solid var(--agt-divider);
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .agt-trend-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      white-space: nowrap;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      color: var(--agt-text-muted);
    }
    .agt-trend-svg {
      display: block;
      width: 100%;
      height: 30px;
      overflow: visible;
    }
    .agt-card-title-wrap {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .agt-sub-count {
      border-radius: 999px;
      font-weight: var(--agt-fw-semibold);
      color: var(--agt-text-muted);
      background: var(--agt-seg-bg);
      border: 1px solid var(--agt-seg-border);
    }
    .agt-sub-count[data-active="true"] {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      height: 18px;
      padding: 0 6px;
      font-size: var(--agt-fs-10);
      line-height: 1;
      color: var(--agt-ice);
      background: var(--agt-ice-soft);
      border-color: var(--agt-ice-border);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-sub-head-meta {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-sub-list {
      display: flex;
      flex-direction: column;
      gap: 0;
      max-height: 380px;
      overflow-y: auto;
      padding-top: 4px;
      border-top: 1px solid var(--agt-divider);
    }
    .agt-orch-list {
      display: flex;
      flex-direction: column;
      gap: 7px;
      margin-top: 3px;
      padding-top: 8px;
      border-top: 1px solid var(--agt-divider);
    }
    .agt-orch-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      min-height: 20px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      margin-bottom: 3px;
    }
    .agt-orch-role {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-weight: var(--agt-fw-semibold);
      color: var(--agt-text-strong);
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .agt-orch-model {
      font-weight: var(--agt-fw-normal);
      color: var(--agt-text-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .agt-orch-meta {
      display: inline-grid;
      grid-template-columns: minmax(48px, auto) 46px;
      column-gap: 7px;
      align-items: center;
      white-space: nowrap;
      flex-shrink: 0;
      color: var(--agt-text-muted);
    }
    .agt-orch-tok { color: var(--agt-text-muted); }
    .agt-sub-card {
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
      padding: 3px 0;
    }
    .agt-sub-card + .agt-sub-card { border-top: 1px solid var(--agt-divider); }
    .agt-sub-card[data-expanded="true"] {
      margin: 4px 0;
      padding: 0;
      border-radius: 8px;
      background: var(--agt-seg-bg);
      border: 1px solid var(--agt-seg-border);
    }
    .agt-sub-card[data-expanded="true"] + .agt-sub-card { border-top-color: transparent; }
    .agt-sub-item {
      display: flex;
      flex-direction: column;
      gap: 5px;
      width: 100%;
      text-align: left;
      padding: 7px 8px;
      border-radius: 7px;
      background: transparent;
      border: none;
      cursor: pointer;
      transition: background-color 120ms ease;
    }
    .agt-sub-card:not([data-expanded="true"]) .agt-sub-item:hover { background: var(--agt-trigger-hover-bg); }
    .agt-sub-card[data-expanded="true"] .agt-sub-item:hover {
      background: color-mix(in srgb, var(--foreground, #fff) 3%, transparent);
      border-bottom-left-radius: 0;
      border-bottom-right-radius: 0;
    }
    .agt-sub-chev {
      font-size: var(--agt-fs-10);
      color: var(--agt-text-dim);
      margin-left: 2px;
      line-height: 1;
    }
    .agt-sub-details {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 8px 8px 9px;
      border-top: 1px solid var(--agt-divider);
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
    }
    .agt-sub-tok-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 5px;
    }
    .agt-sub-tok-grid[data-cols="4"] {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .agt-sub-tok-grid[data-cols="4"] .agt-sub-tok-cell {
      padding: 5px 6px;
    }
    .agt-sub-tok-cell {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 5px 7px;
      border-radius: 6px;
      background: var(--agt-popover-bg);
      border: 1px solid var(--agt-seg-border);
    }
    .agt-sub-tok-lbl {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: var(--agt-fs-10);
      font-weight: var(--agt-fw-medium);
      line-height: var(--agt-lh-14);
      color: var(--agt-text-muted);
      white-space: nowrap;
    }
    .agt-sub-tok-val {
      font-size: var(--agt-fs-12);
      font-weight: var(--agt-fw-semibold);
      line-height: var(--agt-lh-16);
      color: var(--agt-text-val);
      white-space: nowrap;
      letter-spacing: -0.01em;
    }
    .agt-sub-detail-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .agt-sub-open-btn {
      align-self: flex-end;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-top: 2px;
      padding: 3px 8px;
      border-radius: 6px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-14);
      font-weight: var(--agt-fw-medium);
      color: var(--agt-ice);
      background: var(--agt-ice-soft);
      border: 1px solid var(--agt-ice-border);
      transition: background-color 120ms ease, color 120ms ease;
    }
    .agt-sub-open-btn:hover {
      background: var(--agt-trigger-hover-bg);
      color: var(--agt-text-strong);
    }
    .agt-sub-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-width: 0;
    }
    .agt-sub-title-wrap {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
      flex: 1 1 auto;
    }
    .agt-sub-title {
      font-size: var(--agt-fs-12);
      line-height: var(--agt-lh-16);
      font-weight: var(--agt-fw-semibold);
      color: var(--agt-text-strong);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }
    .agt-sub-role {
      font-size: var(--agt-fs-10);
      line-height: var(--agt-lh-14);
      font-weight: var(--agt-fw-medium);
      color: var(--agt-text-muted);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-sub-badges {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      flex-shrink: 0;
      white-space: nowrap;
    }
    .agt-sub-status {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--agt-text-muted);
    }
    .agt-sub-model-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 18px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      min-width: 0;
    }
    .agt-sub-model {
      color: var(--agt-ice);
      font-weight: var(--agt-fw-medium);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .agt-sub-meta {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-sub-tok { color: var(--agt-text-muted); }
    .agt-sub-activity {
      color: var(--agt-text-muted);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .agt-sub-ctx-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 16px;
      font-size: var(--agt-fs-11);
      line-height: var(--agt-lh-16);
      color: var(--agt-text-muted);
      white-space: nowrap;
    }
    .agt-sub-ctx {
      color: var(--agt-text-val);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .agt-sub-cost {
      font-weight: var(--agt-fw-semibold);
      color: var(--agt-text-val);
      letter-spacing: -0.01em;
    }
  `;

  return { COMPOSER_CSS };
});
