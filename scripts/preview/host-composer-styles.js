'use strict';

/**
 * 1:1 Antigravity 2.0 double-ring .surface-composer, model/permissions popover menus,
 * and compact bottom workbench dock styles for local preview.
 * Strictly dev-only (never packaged into app.asar).
 */

const HOST_COMPOSER_CSS = `
  /* === 1:1 Double-Ring .surface-composer & .surface-composer-card (Fnd: px-4 pb-4 + max-w-[768px]) === */
  .agy-composer-wrap {
    width: 100%;
    padding: 4px 16px 16px;
    flex-shrink: 0;
    position: relative;
  }

  .host-aux-pane .agy-composer-wrap {
    padding: 4px 16px 16px;
  }

  .agy-composer-frame {
    width: 100%;
    max-width: var(--max-conversation-width);
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    border-radius: var(--nux-composer-frame-radius);
    background: var(--onyx-frame);
    box-shadow: var(--surface-composer-shadow);
    transition: box-shadow 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .surface-composer-card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 6px 4px;
    border-radius: var(--nux-composer-radius);
    background: var(--onyx-raised);
    box-shadow: var(--composer-card-shadow);
  }

  .agy-composer-editor {
    min-height: 36px;
    max-height: 120px;
    overflow-y: auto;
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
    gap: 0;
  }

  .agy-footer-left-inner,
  .agy-footer-model-wrap {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 4px;
  }

  .agy-footer-left-inner {
    flex: 1 1 auto;
  }

  .agy-footer-right {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    gap: 2px;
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
    color: var(--secondary-foreground);
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .agy-plus-btn:hover,
  .agy-mic-btn:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-model-selector-btn,
  .agy-perm-btn {
    height: 28px;
    padding: 0 5px 0 8px;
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

  .agy-perm-btn {
    padding: 0 6px 0 7px;
    flex-shrink: 0;
    white-space: nowrap;
  }

  .agy-model-selector-btn:hover,
  .agy-model-selector-btn[aria-expanded="true"],
  .agy-perm-btn:hover,
  .agy-perm-btn[aria-expanded="true"] {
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
    opacity: 0.72;
  }

  .agy-model-quota-warn {
    display: inline-flex;
    align-items: center;
    padding-top: 1px;
    color: #eab308;
    flex-shrink: 0;
  }

  .agy-subagent-script-badge {
    padding: 4px 8px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--secondary-foreground);
    font-size: var(--text-sm);
    white-space: nowrap;
    flex-shrink: 0;
  }

  /* Stateful Submit / Voice Circle (Waveform when empty, Right-Arrow when draft present) */
  .agy-send-btn {
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--nux-radius-pill);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--foreground);
    color: var(--background);
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 140ms ease, color 140ms ease, filter 140ms ease;
  }

  .agy-send-btn[data-has-text="true"] {
    background: var(--primary);
    color: var(--primary-foreground);
  }

  .agy-send-btn .agy-send-arrow {
    display: none;
  }

  .agy-send-btn .agy-send-wave {
    display: inline-flex;
  }

  .agy-send-btn[data-has-text="true"] .agy-send-arrow {
    display: inline-flex;
  }

  .agy-send-btn[data-has-text="true"] .agy-send-wave {
    display: none;
  }

  .agy-send-btn:hover {
    filter: brightness(1.08);
  }

  .agy-stop-btn {
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--nux-radius-pill);
    background: var(--secondary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 140ms ease;
  }

  .agy-stop-btn:hover {
    background: var(--sidebar-secondary);
  }

  /* Interactive Model & Permissions Popover Menus */
  .agy-model-menu,
  .agy-perm-menu {
    position: fixed;
    z-index: 2147481500;
    width: 244px;
    padding: 5px;
    border-radius: 12px;
    background: var(--glass);
    border: 1px solid var(--glass-border);
    box-shadow: inset 0 1px 0 var(--glass-highlight), var(--glass-shadow);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .agy-perm-menu {
    width: 248px;
  }

  .agy-model-menu-sec {
    padding: 4px 8px 2px;
    font-size: var(--text-xs);
    font-weight: var(--font-weight-medium);
    color: var(--muted-foreground);
  }

  .agy-model-menu-sep {
    height: 1px;
    margin: 3px 4px;
    background: var(--border);
  }

  .agy-model-menu-family {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding-bottom: 3px;
  }

  .agy-model-menu-item {
    width: 100%;
    padding: 6px 8px;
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

  .agy-model-menu-item:hover,
  .agy-model-menu-item[data-active="true"] {
    background: var(--secondary);
    color: var(--foreground);
  }

  .agy-model-menu-sub {
    font-size: var(--text-xs);
    color: var(--muted-foreground);
  }

  .agy-effort-seg {
    margin: 0 6px;
    padding: 2px;
    border-radius: 7px;
    background: var(--muted);
    border: 1px solid var(--border);
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 2px;
  }

  .agy-effort-seg > button {
    height: 21px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--muted-foreground);
    font-size: var(--text-xs);
    cursor: pointer;
  }

  .agy-effort-seg > button[data-active="true"] {
    background: var(--secondary);
    color: var(--foreground);
    font-weight: var(--font-weight-medium);
  }

  /* === Compact Bottom Workbench Control Dock === */
  .wb-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    padding: 6px 12px;
    background: var(--shell);
    border-top: 1px solid var(--border);
    font-size: 11.5px;
    color: var(--secondary-foreground);
    flex-shrink: 0;
  }

  .wb-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 7px 11px;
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
    height: 23px;
    padding: 0 6px;
    border-radius: 6px;
    border: 1px solid var(--card-border);
    background: var(--card);
    color: var(--foreground);
    font-size: 11px;
    outline: none;
    cursor: pointer;
  }

  .wb-toolbar input[type="range"] {
    width: 84px;
    accent-color: var(--primary);
    cursor: pointer;
  }

  .wb-width-val {
    min-width: 36px;
    font-variant-numeric: tabular-nums;
    color: var(--secondary-foreground);
  }
`;

module.exports = {
  HOST_COMPOSER_CSS
};
