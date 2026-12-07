'use strict';

/**
 * 1:1 Antigravity 2.0 inset workspace shell, rich Markdown conversation column,
 * subagent worker-card/tree, changed-files review bar, turn feedback row,
 * SidePanelV2 (/btw & Subagent), and double-ring .surface-composer styles.
 * Strictly dev-only (never packaged into app.asar).
 */

const { HOST_COMPOSER_CSS } = require('./host-composer-styles');

const HOST_PANE_LAYOUT_CSS = `
  /* === Workspace Body & Inset Sheet (.agy-inset-shell + .agy-sheet[data-sheet-inset]) === */
  .agy-shell-body {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    align-items: stretch;
    background: var(--shell);
    overflow: hidden;
  }

  .host-stage {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    display: flex;
    align-items: stretch;
    justify-content: center;
    gap: 0;
    padding: 0;
    background: transparent;
    overflow-x: auto;
  }

  .host-pane,
  .host-aux-pane {
    --card-gap-left: 0px;
    --card-gap-right: var(--card-gap, 8px);
    position: relative;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: var(--background);
    border-radius: var(--card-radius, 12px);
    overflow: hidden;
  }

  .host-pane {
    flex: 1 1 0%;
    min-width: 220px;
    max-width: 100%;
    margin: 0 var(--card-gap-right) var(--card-gap, 8px) var(--card-gap-left);
  }

  .agy-sheet[data-sidebar-closed] .host-pane,
  .agy-sheet[data-sidebar-closed][data-side-panel-maximized] .host-aux-pane {
    --card-gap-left: var(--card-gap, 8px);
  }

  .host-pane::after,
  .host-aux-pane::after {
    content: '';
    position: absolute;
    z-index: 45;
    inset: 0;
    border-radius: inherit;
    box-shadow: inset 0 0 0 0.5px var(--card-edge);
    pointer-events: none;
  }

  .agy-sheet:is([data-side-panel-docked], [data-side-panel-maximized]) .host-pane {
    --card-gap-right: 0px;
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }

  .agy-sheet:is([data-side-panel-docked], [data-side-panel-maximized]) .host-pane::after {
    right: -1px;
  }

  .host-pane[data-fixed-width="true"] {
    flex: 0 0 auto;
  }

  .host-pane[hidden],
  .host-aux-pane[hidden],
  .agy-overview-float[hidden],
  .agy-bottom-terminal[hidden],
  .agy-diff-drawer[hidden],
  .agy-perm-menu[hidden],
  .agy-step-stream-body[hidden],
  .agy-stop-btn[hidden] {
    display: none !important;
  }

  .host-aux-pane {
    width: var(--aux-pane-w);
    flex-shrink: 0;
    margin: 0 var(--card-gap, 8px) var(--card-gap, 8px) 0;
  }

  .agy-sheet[data-side-panel-docked] .host-aux-pane {
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }

  .agy-sheet[data-side-panel-docked] .host-aux-pane[data-join-right] {
    margin-right: 0;
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }

  .agy-sheet[data-side-panel-docked] .host-aux-pane[data-join-right]::after {
    right: -1px;
  }

  .host-aux-pane[data-maximized] {
    flex: 1 1 0%;
    width: auto;
    margin-left: var(--card-gap-left);
    border-radius: var(--card-radius, 12px);
  }

  /* Floating Overview Card & Bottom Terminal Drawer */
  .agy-overview-float {
    position: absolute;
    top: 10px;
    right: 14px;
    width: 248px;
    z-index: 25;
    padding: 6px;
    border-radius: 12px;
    background: var(--card);
    border: 1px solid var(--card-border);
    box-shadow: var(--glass-shadow);
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: var(--text-compact);
  }

  .agy-ov-head {
    padding: 4px 8px;
    font-size: var(--text-xs);
    font-weight: var(--font-weight-medium);
    color: var(--muted-foreground);
  }

  .agy-ov-row {
    padding: 6px 8px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--secondary-foreground);
    font-size: var(--text-compact);
    display: flex;
    align-items: center;
    justify-content: space-between;
    cursor: pointer;
    text-align: left;
  }

  .agy-ov-row:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-bottom-terminal {
    height: 132px;
    border-top: 1px solid var(--border);
    background: var(--muted);
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
  }

  .agy-term-head {
    height: 28px;
    padding: 0 12px;
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: var(--text-xs);
    color: var(--muted-foreground);
  }

  .agy-term-body {
    flex: 1 1 auto;
    padding: 8px 12px;
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.55;
    color: var(--secondary-foreground);
    overflow-y: auto;
  }

  /* === 1:1 SidePanelV2 Overview Home (Svd: px-6 pt-10 pb-8 max-w-xl gap-4) === */
  .agy-ov-pane-body {
    flex: 1 1 auto;
    min-height: 0;
    padding: 36px 24px 28px;
    display: flex;
    flex-direction: column;
    align-items: center;
    overflow: hidden;
  }

  .agy-ov-inner {
    width: 100%;
    max-width: 576px;
    min-height: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .agy-ov-top-search {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .agy-ov-omnibox-wrap {
    position: relative;
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
  }

  .agy-ov-omnibox-icon {
    position: absolute;
    left: 12px;
    display: inline-flex;
    color: var(--muted-foreground);
    pointer-events: none;
  }

  .agy-ov-omnibox {
    width: 100%;
    height: 34px;
    padding: 0 12px 0 36px;
    border-radius: 9999px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--foreground);
    font-size: var(--text-compact);
    outline: none;
    transition: border-color 140ms ease, background-color 140ms ease;
  }

  .agy-ov-omnibox::placeholder {
    color: var(--muted-foreground);
  }

  .agy-ov-omnibox:focus {
    border-color: var(--primary);
    background: var(--card);
  }

  .agy-ov-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 0 0 8px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .agy-ov-actions-list {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .agy-ov-card-btn {
    width: 100%;
    height: 32px;
    padding: 0 12px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--secondary-foreground);
    font-size: var(--text-compact);
    display: flex;
    align-items: center;
    gap: 9px;
    cursor: pointer;
    text-align: left;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .agy-ov-card-btn:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  .agy-ov-card-ico {
    width: 16px;
    height: 16px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    opacity: 0.78;
    flex-shrink: 0;
  }

  .agy-ov-card-lbl {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .agy-ov-card-chev {
    display: inline-flex;
    opacity: 0.55;
    flex-shrink: 0;
  }

  .agy-ov-sec {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .agy-ov-sec-title {
    padding: 2px 10px 4px;
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--text-xs);
    font-weight: var(--font-weight-medium);
    color: var(--muted-foreground);
  }

  .agy-ov-cnt {
    padding: 0 6px;
    height: 16px;
    border-radius: 999px;
    background: var(--secondary);
    color: var(--muted-foreground);
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .agy-ov-item-row {
    width: 100%;
    min-height: 30px;
    padding: 4px 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--secondary-foreground);
    font-size: var(--text-compact);
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    text-align: left;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .agy-ov-item-row:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  .agy-ov-item-txt {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* 1:1 Collapsible Tool-Step Stream (Analyzed / Ran / Edited) */
  .agy-step-stream {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .agy-step-stream-head {
    align-self: flex-start;
    padding: 3px 6px 3px 0;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--foreground);
    font-size: var(--text-base);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
  }

  .agy-step-stream-dur {
    color: var(--muted-foreground);
    font-size: var(--text-compact);
    font-variant-numeric: tabular-nums;
  }

  .agy-step-stream-chev {
    display: inline-flex;
    color: var(--muted-foreground);
    transition: transform 140ms ease;
  }

  .agy-step-stream[data-expanded="false"] .agy-step-stream-chev {
    transform: rotate(-90deg);
  }

  .agy-step-stream-body {
    padding-left: 14px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .agy-tool-step-row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    font-size: var(--text-compact);
    color: var(--muted-foreground);
    line-height: 1.4;
  }

  .agy-tool-step-target {
    color: var(--secondary-foreground);
  }

  /* === SidePanelV2 Content Sub-header (xvd: height 40px, pl-3 pr-2 py-1 border-b border-border) === */
  .agy-sp-body-wrap {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .agy-sp-subheader {
    height: 40px;
    padding: 4px 8px 4px 12px;
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-shrink: 0;
  }

  .agy-sp-header-title {
    min-width: 0;
    flex: 1 1 auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--text-compact);
    font-weight: var(--font-weight-medium);
    color: var(--foreground);
  }

  .agy-sp-header-prefix {
    color: var(--foreground);
  }

  .agy-sp-header-actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }

  .agy-sp-action-icon {
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    color: var(--secondary-foreground);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .agy-sp-action-icon:hover,
  .agy-sp-action-icon[aria-pressed="true"] {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-sp-content {
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .agy-subagent-split {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: row;
  }

  .agy-subagent-sidebar {
    width: 212px;
    flex-shrink: 0;
    border-right: 1px solid var(--border);
    padding: 8px 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    overflow-y: auto;
    background: var(--background);
  }

  .agy-subagent-sidebar[hidden] {
    display: none !important;
  }

  .agy-subagent-group-lbl {
    padding: 2px 6px 4px;
    font-size: var(--text-xs);
    font-weight: var(--font-weight-medium);
    color: var(--muted-foreground);
  }

  /* === Conversation Scroll Viewport & Centered 768px Prose Column === */
  .agy-transcript-wrap {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .agy-transcript {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 16px 16px 20px;
  }

  .host-aux-pane .agy-transcript {
    padding: 16px 16px 24px;
  }

  .agy-transcript::-webkit-scrollbar,
  .agy-ov-scroll::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }

  .agy-transcript::-webkit-scrollbar-track,
  .agy-ov-scroll::-webkit-scrollbar-track {
    background: transparent;
  }

  .agy-transcript::-webkit-scrollbar-thumb,
  .agy-ov-scroll::-webkit-scrollbar-thumb {
    border-radius: 9999px;
    background: rgb(10 10 12 / 0.14);
  }

  html[data-theme="dark"] .agy-transcript::-webkit-scrollbar-thumb,
  html[data-theme="dark"] .agy-ov-scroll::-webkit-scrollbar-thumb {
    background: rgb(255 255 255 / 0.14);
  }

  .agy-conv-col {
    width: 100%;
    max-width: var(--max-conversation-width);
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .agy-transcript[hidden],
  .agy-sp-empty-state[hidden],
  .agy-thought-body[hidden],
  .agy-subagent-tree[hidden],
  .agy-model-quota-warn[hidden],
  .agy-model-menu[hidden] {
    display: none !important;
  }

  .agy-transcript-fade {
    position: absolute;
    bottom: 0;
    left: 16px;
    right: 16px;
    height: 18px;
    background: linear-gradient(to top, var(--background), transparent);
    pointer-events: none;
  }

  .agy-sp-empty-state {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 24px 16px;
    text-align: center;
    color: var(--muted-foreground);
    font-size: var(--text-compact);
  }

  .agy-side-question-origin {
    width: 100%;
    padding: 5px 10px;
    border: 0;
    border-radius: 6px;
    background: var(--muted);
    color: var(--muted-foreground);
    font-size: var(--text-sm);
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    text-align: left;
    cursor: pointer;
    transition: background-color 120ms ease;
  }

  .agy-side-question-origin > svg,
  .agy-side-question-origin > span:nth-child(2) {
    flex-shrink: 0;
    white-space: nowrap;
  }

  .agy-side-question-origin:hover {
    background: var(--secondary);
  }

  .agy-origin-quote {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--secondary-foreground);
  }

  .agy-origin-show {
    flex-shrink: 0;
    font-weight: var(--font-weight-medium);
    color: var(--secondary-foreground);
  }

  /* 1:1 User Message Card (.agy-user-bubble in compiled_tailwind.css) */
  .agy-user-step {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
  }

  .agy-msg-user {
    max-width: 85%;
    padding: 10px 14px;
    border-radius: var(--nux-composer-radius, 20px);
    background-color: var(--glass);
    border: 0;
    box-shadow: inset 0 1px 0 var(--glass-highlight), 0 0 0 1px var(--glass-border), var(--glass-shadow);
    color: var(--foreground);
    font-size: var(--text-base);
    line-height: 1.5;
    user-select: text;
  }

  /* 1:1 Thought / Worked-for Disclosure */
  .agy-thought-disclosure {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .agy-thought-toggle {
    align-self: flex-start;
    padding: 3px 6px 3px 2px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--muted-foreground);
    font-size: var(--text-compact);
    display: inline-flex;
    align-items: center;
    gap: 5px;
    cursor: pointer;
    transition: color 120ms ease, background-color 120ms ease;
  }

  .agy-thought-toggle:hover {
    color: var(--foreground);
    background: var(--muted);
  }

  .agy-thought-chev {
    display: inline-flex;
    transition: transform 140ms ease;
  }

  .agy-thought-disclosure[data-expanded="true"] .agy-thought-chev {
    transform: rotate(90deg);
  }

  .agy-thought-body {
    margin-left: 7px;
    padding: 2px 0 2px 12px;
    border-left: 1px solid var(--border);
    font-size: var(--text-sm);
    line-height: 1.55;
    color: var(--muted-foreground);
  }

  /* 1:1 Rich Markdown Prose, Inline Code, & File Link Pills */
  .agy-prose {
    display: flex;
    flex-direction: column;
    gap: 10px;
    color: var(--foreground);
    font-size: var(--text-base);
    line-height: 1.62;
    user-select: text;
  }

  .agy-prose p {
    margin: 0;
  }

  .agy-prose strong {
    font-weight: var(--font-weight-semibold);
    color: var(--foreground);
  }

  .agy-prose ol,
  .agy-prose ul {
    margin: 0;
    padding-left: 20px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .agy-prose ul ul {
    margin-top: 5px;
    padding-left: 18px;
    gap: 4px;
  }

  .agy-prose hr {
    width: 100%;
    height: 1px;
    margin: 4px 0;
    border: 0;
    background: var(--border);
  }

  .agy-prose h3 {
    margin: 2px 0 0;
    font-size: var(--text-base);
    font-weight: var(--font-weight-semibold);
    color: var(--foreground);
  }

  .agy-code-inline {
    padding: 1px 5px;
    border-radius: 5px;
    background: var(--muted);
    border: 1px solid var(--border);
    font-family: var(--font-mono);
    font-size: 0.86em;
    color: var(--foreground);
  }

  .agy-file-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0 4px;
    height: 20px;
    border-radius: 5px;
    background: transparent;
    border: 0;
    font-size: 0.92em;
    color: var(--link, var(--primary));
    vertical-align: baseline;
    white-space: nowrap;
    cursor: pointer;
  }

  .agy-file-chip:hover {
    background: var(--muted);
  }

  .agy-file-ext {
    font-family: var(--font-mono);
    font-size: 9px;
    font-weight: var(--font-weight-bold);
    color: #d97706;
    letter-spacing: -0.02em;
  }

  /* 1:1 Coordinator Subagent Card & Tree */
  .agy-worker-card-group {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-width: 420px;
    margin: 2px 0;
  }

  .agy-worker-card {
    width: 100%;
    padding: 8px 12px;
    border-radius: 16px;
    border: 1px solid transparent;
    background: var(--muted);
    display: flex;
    flex-direction: column;
    gap: 2px;
    cursor: pointer;
    outline: none;
    transition: background-color 140ms ease, border-color 140ms ease;
  }

  .agy-worker-card:hover {
    background: var(--sidebar-muted);
    border-color: var(--border);
  }

  .agy-worker-card-head {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 20px;
  }

  .agy-worker-status {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    opacity: 0.55;
    flex-shrink: 0;
  }

  .agy-worker-title {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--text-compact);
    font-weight: var(--font-weight-medium);
    color: var(--foreground);
  }

  .agy-worker-card-sub {
    padding-left: 22px;
    font-size: var(--text-xs);
    color: var(--muted-foreground);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .agy-subagent-expand-btn {
    padding: 2px 5px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--muted-foreground);
    font-size: var(--text-xs);
    display: inline-flex;
    align-items: center;
    gap: 3px;
    cursor: pointer;
    flex-shrink: 0;
  }

  .agy-subagent-expand-btn:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-sub-exp-icon {
    display: inline-flex;
    transition: transform 140ms ease;
  }

  .agy-subagent-expand-btn[aria-expanded="false"] .agy-sub-exp-icon {
    transform: rotate(-90deg);
  }

  .agy-subagent-tree { margin-left: 16px; padding-left: 8px; border-left: 1px solid var(--border); display: flex; flex-direction: column; gap: 2px; }
  .agy-subagent-node { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 5px 8px; border-radius: 8px; cursor: pointer; transition: background-color 120ms ease; }
  .agy-subagent-node .agy-hover-actions { position: absolute; top: 0; bottom: 0; right: 0; display: flex; align-items: center; gap: 2px; padding: 0 8px 0 16px; border-radius: 0 8px 8px 0; opacity: 0; z-index: 10; transition: opacity 120ms ease; }
  .agy-subagent-node.agy-hover-row:is(:hover, :focus-visible, :focus-within) .agy-hover-actions { opacity: 1; }
  .agy-subagent-stop-btn { padding: 4px; border: 0; border-radius: 6px; background: transparent; color: var(--muted-foreground); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  .agy-subagent-stop-btn:hover { color: var(--foreground); background: color-mix(in srgb, var(--border) 50%, transparent); }
  .agy-subagent-node:hover { background: var(--sidebar-muted); }
  .agy-subagent-node[data-selected="true"] { background: var(--secondary); }
  .agy-subagent-node-left { display: inline-flex; align-items: center; gap: 6px; min-width: 0; font-size: var(--text-sm); color: var(--secondary-foreground); }
  .agy-subagent-node-icon { display: inline-flex; opacity: 0.55; flex-shrink: 0; }
  .agy-subagent-node-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* 1:1 Changed Files Review Card & Turn Feedback Row */
  .agy-diff-card { width: 100%; margin-top: 2px; border-radius: 12px; border: 1px solid var(--border); background: transparent; overflow: hidden; }
  .agy-diff-head { padding: 8px 8px 8px 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; transition: background-color 140ms ease; }
  .agy-diff-head:hover { background: var(--muted); }
  .agy-diff-left { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-sm); color: var(--secondary-foreground); }

  .agy-diff-add {
    color: var(--diff-add);
    font-variant-numeric: tabular-nums;
    font-weight: var(--font-weight-medium);
  }

  .agy-diff-del {
    color: var(--diff-del);
    font-variant-numeric: tabular-nums;
    font-weight: var(--font-weight-medium);
  }

  .agy-diff-chev {
    display: inline-flex;
    color: var(--muted-foreground);
    transition: transform 140ms ease;
  }

  .agy-diff-card[data-expanded="true"] .agy-diff-chev {
    transform: rotate(90deg);
  }

  .agy-review-btn {
    height: 24px;
    padding: 0 8px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--muted);
    color: var(--secondary-foreground);
    font-size: var(--text-xs);
    font-weight: var(--font-weight-medium);
    display: inline-flex;
    align-items: center;
    gap: 5px;
    cursor: pointer;
  }

  .agy-review-btn:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-diff-drawer {
    padding: 8px 12px;
    border-top: 1px solid var(--border);
    background: var(--background);
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.55;
    color: var(--secondary-foreground);
  }

  .agy-turn-toolbar {
    display: flex;
    align-items: center;
    gap: 2px;
    padding-top: 2px;
    color: var(--muted-foreground);
    font-size: var(--text-xs);
  }

  .agy-turn-act {
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--muted-foreground);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }

  .agy-turn-act:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-turn-time {
    margin-left: 4px;
    font-variant-numeric: tabular-nums;
  }
`;

const HOST_PANE_CSS = HOST_PANE_LAYOUT_CSS + HOST_COMPOSER_CSS;

module.exports = {
  HOST_PANE_CSS
};
