'use strict';

/**
 * 1:1 Antigravity 2.0 host CSS tokens & core UI control replica styles for local preview.
 * Strictly dev-only (never packaged into app.asar).
 */

const HOST_PREVIEW_CSS = `
  :root {
    --app-font-scale: 1;
    --app-mobile-font-offset: 0rem;
    --font-sans: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    --font-mono: "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
    --text-xs: calc(0.6875rem * var(--app-font-scale, 1));
    --text-sm: calc(0.75rem * var(--app-font-scale, 1));
    --text-compact: calc(0.875rem * var(--app-font-scale, 1) - 0.0625rem);
    --text-base: calc(0.875rem * var(--app-font-scale, 1));
    --font-weight-light: 300;
    --font-weight-normal: 400;
    --font-weight-medium: 500;
    --font-weight-semibold: 600;
    --font-weight-bold: 700;
    --radius-lg: 8px;
    --radius-xl: 12px;
    --radius-2xl: 16px;
    --nux-radius-md: 12px;
    --nux-radius-lg: 16px;
    --nux-radius-xl: 20px;
    --nux-radius-pill: 9999px;
    --nux-composer-radius: var(--nux-radius-xl);
    --nux-composer-frame-radius: calc(var(--nux-composer-radius) + 1px);
  }

  html[data-theme="dark"] {
    color-scheme: dark;
    --background: #0b0b0e;
    --shell: #111114;
    --sidebar: #111114;
    --sidebar-secondary: rgb(255 255 255 / 0.09);
    --sidebar-muted: rgb(255 255 255 / 0.048);
    --foreground: #ffffff;
    --primary: #2f71e3;
    --primary-foreground: #ffffff;
    --secondary: rgb(255 255 255 / 0.075);
    --secondary-foreground: #bcbdc6;
    --muted: rgb(255 255 255 / 0.042);
    --muted-foreground: #87888f;
    --placeholder: #636470;
    --card: #131317;
    --card-border: rgb(255 255 255 / 0.085);
    --border: rgb(255 255 255 / 0.065);
    --glass: #131317;
    --glass-border: rgb(255 255 255 / 0.085);
    --glass-highlight: rgb(255 255 255 / 0.075);
    --glass-shadow: 0 20px 44px -12px rgb(0 0 0 / 0.45), 0 3px 10px -2px rgb(0 0 0 / 0.3);
    --nux-chip-shadow: 0 4px 12px -4px rgb(0 0 0 / 0.5), 0 1px 2px rgb(0 0 0 / 0.3);
    --onyx-raised: #16161b;
    --composer-shadow: inset 0 1px 0 rgb(255 255 255 / 0.06), 0 8px 24px -8px rgb(0 0 0 / 0.45);
  }

  html[data-theme="light"] {
    color-scheme: light;
    --background: #f6f7f9;
    --shell: #eceef2;
    --sidebar: #fafafa;
    --sidebar-secondary: rgb(10 10 12 / 0.075);
    --sidebar-muted: rgb(10 10 12 / 0.042);
    --foreground: #18181b;
    --primary: #2f71e3;
    --primary-foreground: #ffffff;
    --secondary: rgb(10 10 12 / 0.06);
    --secondary-foreground: #3f3f46;
    --muted: rgb(10 10 12 / 0.038);
    --muted-foreground: #71717a;
    --placeholder: #8e8e95;
    --card: #ffffff;
    --card-border: rgb(10 10 12 / 0.075);
    --border: rgb(10 10 12 / 0.065);
    --glass: #ffffff;
    --glass-border: rgb(10 10 12 / 0.065);
    --glass-highlight: #ffffff;
    --glass-shadow: 0 14px 34px -10px rgb(10 10 12 / 0.08), 0 2px 6px -1px rgb(10 10 12 / 0.03);
    --nux-chip-shadow: 0 4px 12px -4px rgb(16 24 40 / 0.16), 0 1px 2px rgb(16 24 40 / 0.06);
    --onyx-raised: #ffffff;
    --composer-shadow: inset 0 1px 0 #ffffff, 0 0 0 1px rgb(10 10 12 / 0.06), 0 4px 12px -2px rgb(10 10 12 / 0.04);
  }

  html[data-accent="violet"] {
    --primary: #8b6ef6;
  }

  html[data-accent="terracotta"] {
    --primary: #c25525;
  }

  html[data-theme="light"][data-accent="terracotta"] {
    --background: #faf9f5;
    --shell: #f2efe8;
    --glass: #fffefb;
    --card: #fffefb;
  }

  body[data-agy-font="google-sans"] {
    --font-sans: "Google Sans Flex", "Google Sans", "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    --font-weight-light: 250;
    --font-weight-normal: 350;
    --font-weight-medium: 450;
    --font-weight-semibold: 550;
    --font-weight-bold: 650;
    font-variation-settings: "ROND" 0, "slnt" 0, "wdth" 92;
    font-variant-ligatures: no-contextual;
  }

  body[data-agy-font="inter"] {
    --font-sans: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    --font-weight-light: 300;
    --font-weight-normal: 400;
    --font-weight-medium: 500;
    --font-weight-semibold: 600;
    --font-weight-bold: 700;
    font-variation-settings: normal;
    font-variant-ligatures: normal;
  }

  body[data-agy-font="system"] {
    --font-sans: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    --font-weight-normal: 400;
    --font-weight-medium: 500;
    --font-weight-semibold: 600;
    --font-weight-bold: 700;
    font-variation-settings: normal;
    font-variant-ligatures: normal;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  body {
    margin: 0;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--shell);
    color: var(--foreground);
    font-family: var(--font-sans);
    font-size: var(--text-base);
    font-weight: var(--font-weight-normal);
    user-select: none;
  }

  button, select, input {
    font-family: inherit;
    font-feature-settings: inherit;
    font-variation-settings: inherit;
    font-variant-ligatures: inherit;
  }

  /* === 1:1 Antigravity Topbar Shell (wxd + k6 + jnd) === */
  .agy-shell-header {
    display: flex;
    flex-direction: column;
    background: var(--shell);
    flex-shrink: 0;
  }

  .host-topbar {
    height: 40px;
    min-height: 40px;
    padding: 0 8px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    overflow: hidden;
  }

  .agy-topbar-left-region {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1 1 auto;
    overflow: hidden;
  }

  .agy-nav-left-outer {
    display: flex;
    align-items: center;
    flex-shrink: 0;
  }

  .agy-app-logo-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 28px;
    padding: 0 6px 0 8px;
    margin-right: 4px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--secondary-foreground);
    cursor: pointer;
    flex-shrink: 0;
    transition: color 140ms ease;
  }

  .agy-app-logo-btn:hover {
    color: var(--foreground);
  }

  .agy-nav-cluster,
  .agy-nav-arrows,
  .agy-topbar-right-shell,
  .agy-pane-toolbar,
  .agy-pane-toolbar-inner,
  .agy-static-right-cluster {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  .agy-header-icon-btn {
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--nux-radius-pill);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    color: var(--secondary-foreground);
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .agy-header-icon-btn[hidden],
  .agy-open-ide-btn[hidden] {
    display: none !important;
  }

  .agy-header-icon-btn:hover:not(:disabled),
  .agy-header-icon-btn[data-active="true"] {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-header-icon-btn:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .agy-header-icon-btn .agy-icon-when-closed,
  .agy-header-icon-btn .agy-icon-when-open {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
  }

  .agy-header-icon-btn .agy-icon-when-open {
    display: none;
  }

  .agy-header-icon-btn[aria-expanded="true"] .agy-icon-when-closed,
  .agy-header-icon-btn[data-active="true"] .agy-icon-when-closed {
    display: none;
  }

  .agy-header-icon-btn[aria-expanded="true"] .agy-icon-when-open,
  .agy-header-icon-btn[data-active="true"] .agy-icon-when-open {
    display: inline-flex;
  }

  .agy-topbar-breadcrumb {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 0 4px;
    overflow: hidden;
    white-space: nowrap;
    font-size: var(--text-compact);
    color: var(--secondary-foreground);
  }

  .agy-breadcrumb-seg {
    color: var(--muted-foreground);
    overflow: hidden;
    text-overflow: ellipsis;
    flex-shrink: 2;
  }

  .agy-breadcrumb-sep {
    color: var(--muted-foreground);
    opacity: 0.65;
    font-weight: var(--font-weight-light);
    flex-shrink: 0;
  }

  .agy-breadcrumb-cur {
    color: var(--secondary-foreground);
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
  }

  .agy-open-ide-btn {
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--nux-radius-pill);
    background: transparent;
    color: var(--secondary-foreground);
    font-size: var(--text-compact);
    font-weight: var(--font-weight-normal);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    white-space: nowrap;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .agy-open-ide-btn:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  /* Native Antigravity Tooltip Replica (for visual alignment comparison) */
  .agy-host-tooltip {
    position: fixed;
    z-index: 2147482000;
    height: 26px;
    padding: 0 11px;
    border-radius: 9999px;
    background: var(--glass);
    border: 1px solid var(--glass-border);
    box-shadow: inset 0 1px 0 var(--glass-highlight), var(--nux-chip-shadow);
    color: var(--secondary-foreground);
    font-size: var(--text-sm);
    font-weight: var(--font-weight-normal);
    line-height: 1;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    pointer-events: none;
  }

  .agy-host-tooltip[hidden] {
    display: none !important;
  }

  .agy-host-tooltip-kbd {
    color: var(--muted-foreground);
  }

  /* === Workspace Stage & Split Panes (agy-inset-shell) === */
  .host-stage {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    align-items: stretch;
    justify-content: center;
    gap: 8px;
    padding: 0 8px 8px;
    background: var(--shell);
    overflow-x: auto;
  }

  .host-pane {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    min-width: 200px;
    max-width: 100%;
    background: var(--background);
    border: 1px solid var(--card-border);
    border-radius: 12px;
    position: relative;
  }

  .host-pane[hidden] {
    display: none !important;
  }

  .host-aux-pane {
    width: 430px;
    flex-shrink: 0;
    border: 1px solid var(--card-border);
    background: var(--background);
    border-radius: 12px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .host-aux-pane[data-maximized="true"] {
    flex: 1 1 auto;
    width: auto;
    max-width: 920px;
  }

  .host-aux-pane[hidden] {
    display: none !important;
  }

  .agy-aux-header {
    height: 36px;
    padding: 0 10px 0 12px;
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-shrink: 0;
  }

  .agy-aux-title-group {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-size: var(--text-sm);
    font-weight: var(--font-weight-medium);
    color: var(--secondary-foreground);
  }

  .agy-aux-pill {
    height: 19px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--secondary);
    color: var(--muted-foreground);
    font-size: var(--text-xs);
    font-weight: var(--font-weight-medium);
    display: inline-flex;
    align-items: center;
  }

  /* === Conversation Transcript & Subagent Timeline Node === */
  .agy-transcript {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    gap: 10px;
    padding: 12px 14px 14px;
    min-height: 160px;
  }

  .agy-msg-user {
    align-self: flex-end;
    max-width: 85%;
    padding: 8px 13px;
    border-radius: 16px 16px 4px 16px;
    background: var(--secondary);
    color: var(--foreground);
    font-size: var(--text-compact);
    line-height: 1.45;
  }

  .agy-msg-agent {
    color: var(--secondary-foreground);
    font-size: var(--text-compact);
    line-height: 1.5;
    padding: 0 2px;
  }

  .agy-subagent-callout {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    border-radius: 10px;
    padding: 6px 8px;
    border: 1px solid var(--border);
    background: var(--muted);
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease;
  }

  .agy-subagent-callout:hover {
    background: var(--sidebar-muted);
    border-color: var(--card-border);
  }

  .agy-subagent-callout-left {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-size: var(--text-sm);
    color: var(--secondary-foreground);
  }

  .agy-subagent-callout-left > span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* === 1:1 Antigravity Composer Card (Main, /btw, & Subagent) === */
  .agy-composer-wrap {
    padding: 0 12px 12px;
    width: 100%;
    flex-shrink: 0;
  }

  .host-pane > [data-testid="agent-input-box"] {
    padding: 0;
  }

  .agy-composer-frame {
    display: flex;
    flex-direction: column;
    padding: 1px;
    border-radius: var(--nux-composer-frame-radius);
    background: var(--card-border);
    transition: background-color 160ms ease;
  }

  .agy-composer-frame:focus-within {
    background: color-mix(in srgb, var(--primary) 42%, var(--card-border));
  }

  .surface-composer-card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 6px 4px;
    border-radius: var(--nux-composer-radius);
    background: var(--onyx-raised);
    box-shadow: var(--composer-shadow);
  }

  .agy-composer-editor {
    min-height: 36px;
    padding: 5px 8px 6px;
    outline: none;
    color: var(--foreground);
    font-size: var(--text-base);
    line-height: 1.45;
    user-select: text;
  }

  .agy-composer-editor:empty::before {
    content: attr(data-placeholder);
    color: var(--placeholder);
    pointer-events: none;
  }

  .agy-composer-footer {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    padding: 2px;
    min-height: 32px;
  }

  .agy-footer-left-outer {
    display: flex;
    min-width: 0;
    flex: 1 1 auto;
    align-items: center;
    gap: 2px;
  }

  .agy-footer-left-inner {
    display: flex;
    min-width: 0;
    flex: 1 1 auto;
    align-items: center;
    gap: 4px;
  }

  .agy-footer-model-wrap {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 4px;
  }

  .agy-footer-right {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    gap: 4px;
  }

  .agy-plus-btn,
  .agy-mic-btn {
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--nux-radius-pill);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    color: var(--muted-foreground);
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .agy-plus-btn:hover,
  .agy-mic-btn:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-model-selector-btn {
    height: 28px;
    padding: 0 6px 0 9px;
    border: 0;
    border-radius: var(--nux-radius-pill);
    background: transparent;
    color: var(--secondary-foreground);
    font-size: var(--text-sm);
    font-weight: var(--font-weight-normal);
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    max-width: 100%;
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .agy-model-selector-btn:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-model-label-txt {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .agy-model-effort {
    opacity: 0.68;
  }

  .agy-subagent-script-badge {
    height: 26px;
    padding: 0 8px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--secondary-foreground);
    font-size: var(--text-sm);
    font-weight: var(--font-weight-normal);
    white-space: nowrap;
    flex-shrink: 0;
  }

  .agy-send-btn {
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--nux-radius-pill);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--primary);
    color: var(--primary-foreground);
    cursor: pointer;
    flex-shrink: 0;
    transition: filter 140ms ease, transform 100ms ease;
  }

  .agy-send-btn:hover {
    filter: brightness(1.08);
  }

  /* === Bottom Workbench Control Dock === */
  .wb-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 14px;
    padding: 8px 14px;
    background: var(--shell);
    border-top: 1px solid var(--border);
    font-size: 12px;
    color: var(--secondary-foreground);
    flex-shrink: 0;
  }

  .wb-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }

  .wb-brand {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: var(--font-weight-semibold);
    color: var(--foreground);
    white-space: nowrap;
  }

  .wb-tag {
    font-size: 10px;
    padding: 2px 6px;
    border-radius: 999px;
    background: var(--secondary);
    color: var(--muted-foreground);
    font-weight: var(--font-weight-medium);
  }

  .wb-toolbar label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
    color: var(--muted-foreground);
  }

  .wb-toolbar select {
    height: 24px;
    padding: 0 6px;
    border-radius: 6px;
    border: 1px solid var(--card-border);
    background: var(--card);
    color: var(--foreground);
    font-size: 11.5px;
    outline: none;
    cursor: pointer;
  }

  .wb-toolbar input[type="range"] {
    width: 92px;
    accent-color: var(--primary);
    cursor: pointer;
  }

  .wb-width-val {
    min-width: 38px;
    font-variant-numeric: tabular-nums;
    color: var(--secondary-foreground);
  }
`;

module.exports = {
  HOST_PREVIEW_CSS
};
