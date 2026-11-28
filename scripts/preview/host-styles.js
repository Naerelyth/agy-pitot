'use strict';

/**
 * 1:1 Antigravity 2.0 host CSS tokens, Linux/Win menu bar, unified 40px inset shell header,
 * and collapsible 236px left project/conversation sidebar for local preview.
 * Strictly dev-only (never packaged into app.asar).
 */

const { HOST_PANE_CSS } = require('./host-pane-styles');

const HOST_SHELL_CSS = `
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
    --max-conversation-width: 768px;
    --sidebar-w: 232px;
    --aux-pane-w: 440px;
    --card-gap: 8px;
    --card-radius: 12px;
  }

  html[data-theme="dark"] {
    color-scheme: dark;
    --background: #171717;
    --shell: color-mix(in srgb, #ffffff 4%, #171717);
    --sidebar: color-mix(in srgb, #ffffff 4%, #171717);
    --sidebar-secondary: rgb(255 255 255 / 0.09);
    --sidebar-muted: rgb(255 255 255 / 0.048);
    --foreground: #ededed;
    --primary: #2f71e3;
    --primary-foreground: #ffffff;
    --link: #8ab4f8;
    --secondary: rgb(255 255 255 / 0.075);
    --secondary-foreground: color-mix(in srgb, #ededed 73%, #171717);
    --muted: rgb(255 255 255 / 0.042);
    --muted-foreground: color-mix(in srgb, #ededed 51%, #171717);
    --placeholder: color-mix(in srgb, #ededed 37%, #171717);
    --card: color-mix(in srgb, #ffffff 4.8%, #171717);
    --card-border: rgb(255 255 255 / 0.08);
    --card-edge: rgb(255 255 255 / 0.1);
    --border: rgb(255 255 255 / 0.065);
    --glass: color-mix(in srgb, #ffffff 4.8%, #171717);
    --glass-border: rgb(255 255 255 / 0.085);
    --glass-highlight: rgb(255 255 255 / 0.085);
    --glass-shadow: 0 20px 44px -12px rgb(0 0 0 / 0.375), 0 3px 10px -2px rgb(0 0 0 / 0.275);
    --nux-chip-shadow: 0 4px 12px -4px rgb(0 0 0 / 0.5), 0 1px 2px rgb(0 0 0 / 0.3);
    --onyx-frame: color-mix(in srgb, #ffffff 2.4%, #171717);
    --onyx-well: color-mix(in srgb, #ffffff 4%, #171717);
    --onyx-raised: color-mix(in srgb, #ffffff 5.6%, #171717);
    --onyx-selected: color-mix(in srgb, #ffffff 9.6%, #171717);
    --onyx-key: color-mix(in srgb, #ffffff 11.4%, #171717);
    --surface-composer-shadow: inset 0 1px 2px rgb(0 0 0 / 0.275), 0 0 0 4px var(--onyx-frame), 0 0 0 5px rgb(255 255 255 / 0.065), 0 18px 40px -12px rgb(0 0 0 / 0.36), 0 2px 8px -2px rgb(0 0 0 / 0.25);
    --composer-card-shadow: inset 0 1px 0 rgb(255 255 255 / 0.08), 0 0 0 1px rgb(255 255 255 / 0.075), 0 3px 10px -2px rgb(0 0 0 / 0.275), 0 1px 3px rgb(0 0 0 / 0.225);
    --diff-add: #4ade80;
    --diff-del: #f87171;
  }

  html[data-theme="dark"][data-accent="onyx"] {
    --background: #070708;
    --shell: #111114;
    --sidebar: #111114;
    --foreground: #ffffff;
    --secondary-foreground: #bcbdc6;
    --muted-foreground: #87888f;
    --placeholder: #636470;
    --card: #131317;
    --glass: #131317;
    --onyx-frame: #0d0d11;
    --onyx-well: #111115;
    --onyx-raised: #15151a;
    --onyx-selected: #1f1f24;
    --onyx-key: #24252a;
  }

  html[data-theme="light"] {
    color-scheme: light;
    --background: #ffffff;
    --shell: #fafafa;
    --sidebar: #fafafa;
    --sidebar-secondary: rgb(10 10 12 / 0.075);
    --sidebar-muted: rgb(10 10 12 / 0.042);
    --foreground: #0a0a0c;
    --primary: #2f75c3;
    --primary-foreground: #ffffff;
    --secondary: rgb(10 10 12 / 0.06);
    --secondary-foreground: #3f3f46;
    --muted: rgb(10 10 12 / 0.038);
    --muted-foreground: #71717a;
    --placeholder: #8e8e95;
    --card: #ffffff;
    --card-border: rgb(10 10 12 / 0.07);
    --card-edge: rgb(0 0 0 / 0.12);
    --border: rgb(10 10 12 / 0.06);
    --glass: #ffffff;
    --glass-border: rgb(10 10 12 / 0.065);
    --glass-highlight: #ffffff;
    --glass-shadow: 0 14px 34px -10px rgb(10 10 12 / 0.06), 0 2px 6px -1px rgb(10 10 12 / 0.025);
    --nux-chip-shadow: 0 4px 12px -4px rgb(16 24 40 / 0.16), 0 1px 2px rgb(16 24 40 / 0.06);
    --onyx-frame: #f9f9f9;
    --onyx-well: rgb(10 10 12 / 0.055);
    --onyx-raised: #ffffff;
    --onyx-selected: color-mix(in srgb, var(--foreground) 6.5%, var(--sidebar));
    --onyx-key: #ffffff;
    --surface-composer-shadow: inset 0 1px 2px rgb(10 10 12 / 0.015), 0 0 0 4px var(--onyx-frame), 0 0 0 5px rgb(10 10 12 / 0.065), 0 12px 28px -10px rgb(10 10 12 / 0.04), 0 2px 6px -1px rgb(10 10 12 / 0.02);
    --composer-card-shadow: inset 0 1px 0 #ffffff, 0 0 0 1px rgb(10 10 12 / 0.06), 0 2px 6px -1px rgb(10 10 12 / 0.03), 0 1px 2px rgb(10 10 12 / 0.02);
    --diff-add: #16a34a;
    --diff-del: #dc2626;
  }

  html[data-accent="violet"] {
    --primary: #8b6ef6;
  }

  html[data-accent="terracotta"] {
    --primary: #c95b2c;
  }

  html[data-theme="light"][data-accent="terracotta"] {
    --background: #f9f8f4;
    --shell: #efede6;
    --sidebar: #efede6;
    --sidebar-secondary: rgb(42 34 24 / 0.078);
    --sidebar-muted: rgb(42 34 24 / 0.044);
    --secondary: rgb(42 34 24 / 0.058);
    --muted: rgb(42 34 24 / 0.04);
    --card: #fdfcf9;
    --glass: #fdfcf9;
    --onyx-frame: #f3f1eb;
    --onyx-raised: #ffffff;
    --card-border: rgb(42 34 24 / 0.085);
    --card-edge: rgb(42 34 24 / 0.09);
    --border: rgb(42 34 24 / 0.072);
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

  html, body {
    margin: 0;
    height: 100vh;
    overflow: hidden;
  }

  body {
    display: flex;
    flex-direction: column;
    background: var(--shell);
    color: var(--foreground);
    font-family: var(--font-sans);
    font-size: var(--text-base);
    font-weight: var(--font-weight-normal);
    user-select: none;
    -webkit-font-smoothing: antialiased;
  }

  button, select, input {
    font-family: inherit;
    font-feature-settings: inherit;
    font-variation-settings: inherit;
    font-variant-ligatures: inherit;
  }

  /* === 1. Authentic 30px Linux/Win Title Menu Bar === */
  .agy-title-menubar {
    height: 30px;
    padding: 0 10px 0 11px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: var(--shell);
    flex-shrink: 0;
  }

  .agy-menubar-items {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }

  .agy-menubar-btn {
    height: 22px;
    padding: 0 8px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--muted-foreground);
    font-size: var(--text-compact);
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .agy-menubar-btn:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-win-controls {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 100%;
  }

  .agy-win-btn {
    width: 22px;
    height: 22px;
    border: 0;
    border-radius: 9999px;
    background: var(--secondary);
    color: var(--muted-foreground);
    font-size: 11px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: default;
  }

  .agy-win-btn:hover {
    background: var(--sidebar-secondary);
    color: var(--foreground);
  }

  /* === 2. Unified 40px Inset Shell Header (@container/titlebar + [data-side-panel-strip]) === */
  .agy-title-menubar[hidden] {
    display: none !important;
  }

  .agy-shell-header {
    display: flex;
    flex-direction: column;
    background: var(--shell);
    flex-shrink: 0;
  }

  .host-topbar {
    height: 40px;
    min-height: 40px;
    padding: 0;
    display: flex;
    align-items: center;
    gap: 0;
    overflow: hidden;
  }

  .agy-nav-left-outer {
    width: var(--sidebar-w);
    min-width: var(--sidebar-w);
    padding: 0 8px;
    display: flex;
    align-items: center;
    flex-shrink: 0;
    transition: width 160ms cubic-bezier(0.2, 0, 0, 1), min-width 160ms cubic-bezier(0.2, 0, 0, 1);
  }

  body[data-sidebar-collapsed="true"] .agy-nav-left-outer {
    width: auto;
    min-width: 0;
    padding: 0 4px 0 8px;
  }

  .agy-topbar-main-track {
    flex: 1 1 0%;
    min-width: 0;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 8px 0 6px;
    overflow: hidden;
    background: transparent;
  }

  .agy-topbar-left-region {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex: 1 1 auto;
    overflow: hidden;
  }

  /* 1:1 [data-side-panel-strip] aligned exactly over [data-side-panel-body] */
  .agy-topbar-aux-track {
    position: relative;
    height: 40px;
    padding: 0 8px 0 2px;
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    flex-shrink: 0;
    background: transparent;
  }

  .agy-topbar-aux-track[data-has-aux="true"] {
    width: calc(var(--aux-pane-w) + var(--card-gap));
    padding: 0 8px 0 6px;
    justify-content: space-between;
  }

  .agy-topbar-aux-track[data-aux-count="2"] {
    width: calc(var(--aux-pane-w) * 2 + var(--card-gap));
  }

  .agy-topbar-aux-track[data-aux-maximized] {
    flex: 1 1 0%;
    width: auto;
    padding: 0 8px 0 6px;
    justify-content: space-between;
  }

  .agy-topbar-aux-track[data-has-aux="true"]:not([data-active-tab-id="newTab__empty"]):not([data-aux-maximized])::before {
    content: '';
    position: absolute;
    z-index: 2;
    top: 10px;
    left: 0;
    width: 1px;
    height: 20px;
    box-shadow: inset 0.5px 0 0 var(--card-edge);
    pointer-events: none;
  }

  .agy-hoisted-tabs {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 2px;
    overflow: hidden;
  }

  .agy-hoisted-tabs[hidden] {
    display: none !important;
  }

  .agy-aux-tab {
    max-width: 224px;
    min-width: 48px;
    height: 28px;
    padding: 0 6px 0 10px;
    border: 0;
    border-radius: var(--nux-radius-pill);
    background: var(--secondary);
    color: var(--foreground);
    font-size: var(--text-sm);
    font-weight: var(--font-weight-normal);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .agy-aux-tab[data-active="false"] {
    background: transparent;
    color: var(--secondary-foreground);
  }

  .agy-aux-tab[data-active="false"]:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  .agy-aux-tab-lbl {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .agy-aux-tab-close {
    width: 18px;
    height: 18px;
    border-radius: 9999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--muted-foreground);
    font-size: 13px;
    line-height: 1;
    flex-shrink: 0;
  }

  .agy-aux-tab-close:hover {
    background: var(--border);
    color: var(--foreground);
  }

  .agy-aux-new-tab-btn {
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--nux-radius-pill);
    background: transparent;
    color: var(--secondary-foreground);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .agy-aux-new-tab-btn:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-app-logo-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 28px;
    padding: 0 5px 0 4px;
    margin-right: 2px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--foreground);
    cursor: pointer;
    flex-shrink: 0;
    transition: color 140ms ease, background-color 140ms ease;
  }

  .agy-app-logo-btn:hover {
    background: var(--secondary);
  }

  .agy-nav-cluster,
  .agy-nav-arrows,
  .agy-topbar-right-shell,
  .agy-pane-toolbar,
  .agy-pane-toolbar-inner,
  .agy-static-right-cluster {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    flex-shrink: 0;
  }

  .agy-static-right-cluster {
    margin-left: auto;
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

  .agy-topbar-right-shell[hidden],
  .agy-pane-toolbar[hidden],
  .agy-header-icon-btn[hidden],
  .agy-open-ide-btn[hidden],
  .agy-topbar-main-track[hidden] {
    display: none !important;
  }

  .agy-header-icon-btn:hover:not(:disabled),
  .agy-header-icon-btn[data-active] {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-header-icon-btn:disabled {
    opacity: 0.45;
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
  .agy-header-icon-btn[data-active] .agy-icon-when-closed {
    display: none;
  }

  .agy-header-icon-btn[aria-expanded="true"] .agy-icon-when-open,
  .agy-header-icon-btn[data-active] .agy-icon-when-open {
    display: inline-flex;
  }

  .agy-topbar-breadcrumb {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 5px;
    overflow: hidden;
    white-space: nowrap;
    font-size: var(--text-compact);
  }

  .agy-breadcrumb-seg {
    color: var(--muted-foreground);
    overflow: hidden;
    text-overflow: ellipsis;
    flex-shrink: 2;
  }

  .agy-breadcrumb-sep {
    color: var(--muted-foreground);
    opacity: 0.55;
    flex-shrink: 0;
  }

  .agy-breadcrumb-cur {
    color: var(--foreground);
    font-weight: var(--font-weight-medium);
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
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    cursor: pointer;
    flex-shrink: 0;
  }

  .agy-open-ide-btn:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  /* === 3. Authentic 232px Left Workspace & Conversation Sidebar === */
  .agy-left-sidebar {
    width: var(--sidebar-w);
    min-width: var(--sidebar-w);
    padding: 2px 8px 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    background: var(--sidebar);
    flex-shrink: 0;
    overflow: hidden;
    transition: width 160ms cubic-bezier(0.2, 0, 0, 1), min-width 160ms cubic-bezier(0.2, 0, 0, 1), padding 160ms ease;
  }

  body[data-sidebar-collapsed="true"] .agy-left-sidebar {
    width: 0;
    min-width: 0;
    padding-left: 0;
    padding-right: 0;
  }

  .agy-sb-nav {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex-shrink: 0;
  }

  .agy-sb-item {
    width: 100%;
    height: 30px;
    padding: 0 10px;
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
    transition: background-color 120ms ease, color 120ms ease, box-shadow 150ms ease;
  }

  .agy-sb-item:hover {
    background: var(--sidebar-muted);
    color: var(--foreground);
  }

  .agy-sb-item.agy-sidebar-raised {
    height: 32px;
    margin-bottom: 2px;
    background: var(--onyx-selected, #ffffff);
    color: var(--foreground);
    box-shadow: inset 0 1px 0 #ffffff, inset 0 0 0 1px rgb(10 10 12 / 0.07), 0 1px 2px rgb(10 10 12 / 0.06);
  }

  html[data-theme="dark"] .agy-sb-item.agy-sidebar-raised {
    background: var(--onyx-selected, #2f2f2f);
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.065), inset 0 0 0 1px rgb(255 255 255 / 0.06), 0 1px 2px rgb(0 0 0 / 0.3);
  }

  html[data-theme="dark"] .agy-sb-item.agy-sidebar-raised:hover {
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.09), inset 0 0 0 1px rgb(255 255 255 / 0.1), 0 1px 3px rgb(0 0 0 / 0.4);
  }

  .agy-sb-sep {
    height: 1px;
    margin: 4px 6px;
    background: var(--border);
    flex-shrink: 0;
  }

  .agy-sb-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
    scrollbar-width: none;
  }

  .agy-sb-scroll::-webkit-scrollbar {
    display: none;
  }

  .agy-sb-sec-head {
    padding: 4px 8px 2px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: var(--text-xs);
    color: var(--muted-foreground);
  }

  .agy-sb-sec-icons {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    opacity: 0.75;
  }

  .agy-sb-proj-head {
    padding: 5px 8px 3px;
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    font-size: var(--text-compact);
    color: var(--secondary-foreground);
    cursor: pointer;
  }

  .agy-sb-proj-head[data-open="true"] {
    color: var(--foreground);
    font-weight: var(--font-weight-medium);
  }

  .agy-sb-proj-head:hover {
    background: var(--sidebar-muted);
  }

  .agy-sb-proj-left {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    overflow: hidden;
  }

  .agy-sb-proj-left > span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .agy-sb-conv-row {
    width: 100%;
    padding: 5px 8px 5px 22px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--secondary-foreground);
    font-size: var(--text-sm);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    cursor: pointer;
    text-align: left;
  }

  .agy-sb-conv-row[data-flat="true"] {
    padding-left: 8px;
  }

  .agy-sb-conv-row:hover {
    background: var(--sidebar-muted);
    color: var(--foreground);
  }

  .agy-sb-conv-row[data-selected="true"] {
    background: var(--onyx-selected, var(--sidebar-secondary));
    color: var(--foreground);
    font-weight: var(--font-weight-medium);
    box-shadow: inset 0 0 0 1px rgb(10 10 12 / 0.055);
  }

  html[data-theme="dark"] .agy-sb-conv-row[data-selected="true"] {
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.065), inset 0 0 0 1px rgb(255 255 255 / 0.06);
  }

  .agy-sb-conv-title {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .agy-sb-conv-age {
    flex-shrink: 0;
    font-size: var(--text-xs);
    color: var(--muted-foreground);
    font-variant-numeric: tabular-nums;
  }

  .agy-sb-footer {
    padding-top: 4px;
    border-top: 1px solid var(--border);
    flex-shrink: 0;
  }

  /* Native Antigravity CompactTooltipBaseUi (.compact-tooltip) Replica */
  .agy-host-tooltip {
    position: fixed;
    z-index: 2147482000;
    height: auto;
    padding: 4px 8px;
    max-width: 320px;
    border-radius: var(--nux-radius-lg, 16px);
    background: var(--glass);
    border: 1px solid var(--glass-border);
    box-shadow: inset 0 1px 0 var(--glass-highlight), var(--nux-chip-shadow);
    color: var(--secondary-foreground);
    font-size: var(--text-sm);
    font-weight: var(--font-weight-normal);
    line-height: 1.4;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
    pointer-events: none;
  }

  .agy-host-tooltip[hidden] {
    display: none !important;
  }

  .agy-host-tooltip-kbd {
    color: var(--muted-foreground);
  }
`;

const HOST_PREVIEW_CSS = HOST_SHELL_CSS + HOST_PANE_CSS;

module.exports = {
  HOST_PREVIEW_CSS
};
