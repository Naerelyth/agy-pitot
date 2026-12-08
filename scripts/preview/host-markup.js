'use strict';

/**
 * 1:1 Antigravity 2.0 host DOM markup for local preview workbench:
 * - 30px title-menu-bar + 40px unified @container/titlebar with hoisted SidePanelV2 tab strip
 * - 232px collapsible project/conversation left sidebar
 * - Full-height inset main conversation pane (768px prose column, file chips, worker tree, diff review bar, feedback row)
 * - Double-ring .surface-composer with Turbo permissions pill & stateful voice/send button
 * Strictly dev-only (never packaged into app.asar).
 */

const { HOST_PREVIEW_CSS } = require('./host-styles');
const { ICONS } = require('./host-icons');

function buildFileChip(name, ext = 'TS') {
  return `<span class="agy-file-chip"><span class="agy-file-ext">${ext}</span><span>${name}</span></span>`;
}

function buildPreviewHtml() {
  return `<!doctype html>
<html lang="en" data-theme="dark" data-accent="default">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>agy-pitot · Antigravity 2.0 Local HUD Workbench</title>
  <style>${HOST_PREVIEW_CSS}</style>
</head>
<body class="dark" data-agy-theme data-agy-font="google-sans">
  <!-- 1. Authentic 30px Linux/Win Menu Bar (shown on Linux host, hidden on macOS) -->
  <div class="agy-title-menubar" id="host-title-menubar" data-testid="title-menu-bar">
    <div class="agy-menubar-items">
      <button type="button" class="agy-menubar-btn">Antigravity</button>
      <button type="button" class="agy-menubar-btn">Workspace</button>
      <button type="button" class="agy-menubar-btn">View</button>
      <button type="button" class="agy-menubar-btn">Window</button>
    </div>
    <div class="agy-win-controls" aria-hidden="true">
      <span class="agy-win-btn">&#x2013;</span>
      <span class="agy-win-btn">&#x25A1;</span>
      <span class="agy-win-btn">&#x2715;</span>
    </div>
  </div>

  <!-- 2. Authentic 40px Unified Shell Header (@container/titlebar) -->
  <div class="agy-shell-header">
    <header class="host-topbar @container/titlebar">
      <div id="host-left-nav-wrap" class="agy-nav-left-outer">
        <button type="button" class="agy-app-logo-btn" data-testid="app-icon-new-conversation-button" aria-label="New Conversation" data-host-tip="New Conversation">
          ${ICONS.antigravityArch}
        </button>
        <div id="host-left-nav-cluster" class="agy-nav-cluster flex items-center gap-1">
          <button type="button" class="agy-header-icon-btn" data-testid="sidebar-toggle" aria-expanded="true" aria-label="Toggle Sidebar" data-host-tip="Toggle Sidebar|Ctrl+B">
            <span class="agy-icon-when-closed">${ICONS.sidebarClosed}</span>
            <span class="agy-icon-when-open">${ICONS.sidebarOpen}</span>
          </button>
          <div class="agy-nav-arrows flex items-center gap-1">
            <button type="button" class="agy-header-icon-btn" aria-label="Go Back" data-host-tip="Go Back|Alt+Left">
              ${ICONS.arrowBack}
            </button>
            <button type="button" class="agy-header-icon-btn" aria-label="Go Forward" disabled data-host-tip="Go Forward|Alt+Right">
              ${ICONS.arrowForward}
            </button>
          </div>
          <button type="button" class="agy-header-icon-btn" data-testid="sidebar-search-button" aria-label="Search Conversations" data-host-tip="Search Conversations|Ctrl+K">
            ${ICONS.search}
          </button>
        </div>
      </div>

      <div id="host-topbar-main-track" class="agy-topbar-main-track" data-main-content-header="true">
        <div class="agy-topbar-left-region min-w-0 flex items-center">
          <nav class="agy-topbar-breadcrumb" aria-label="Breadcrumb">
            <span class="agy-breadcrumb-seg">acme-web</span>
            <span class="agy-breadcrumb-sep" aria-hidden="true">/</span>
            <span id="host-conv-title" class="agy-breadcrumb-cur">Refactor Auth Token Cache &amp; Rate Limiter</span>
          </nav>
        </div>

        <div class="agy-topbar-right-shell shrink-0 flex items-center">
          <div class="agy-pane-toolbar flex items-center justify-end shrink-0" data-testid="pane-titlebar-toolbar">
            <div id="host-pane-toolbar-inner" class="agy-pane-toolbar-inner flex items-center gap-1">
              <button type="button" class="agy-header-icon-btn" data-testid="titlebar-more-actions" aria-label="More actions" data-host-tip="More actions">
                ${ICONS.moreVert}
              </button>
              <button type="button" class="agy-open-ide-btn" data-testid="open-editor-single" data-host-tip="Open in Antigravity IDE" hidden>
                <span>Open IDE</span>
              </button>
              <button type="button" class="agy-header-icon-btn" data-testid="toggle-overview-panel" data-overview-panel-toggle="" aria-pressed="false" aria-label="Toggle Overview Panel" data-host-tip="Toggle Overview Panel|Ctrl+Shift+O">
                ${ICONS.overviewPanel}
              </button>
              <button type="button" class="agy-header-icon-btn" data-testid="toggle-bottom-terminal-panel" aria-pressed="false" aria-label="Toggle Terminal Panel" data-host-tip="Toggle Terminal Panel|Ctrl+\`" hidden>
                ${ICONS.terminal}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div id="host-topbar-aux-track" class="agy-topbar-aux-track" data-side-panel-strip="true" data-active-tab-id="newTab__empty" data-has-aux="false">
        <div id="host-hoisted-tabs" class="agy-hoisted-tabs" hidden></div>
        <div id="host-static-right-cluster" class="agy-static-right-cluster flex items-center gap-1">
          <button type="button" class="agy-header-icon-btn" data-testid="toggle-maximize-pane" aria-expanded="false" aria-label="Maximize Pane" data-host-tip="Maximize Pane" hidden>
            <span class="agy-icon-when-closed">${ICONS.fullscreen}</span>
            <span class="agy-icon-when-open">${ICONS.fullscreenExit}</span>
          </button>
          <button type="button" class="agy-header-icon-btn" data-testid="toggle-aux-sidebar" aria-expanded="false" aria-label="Toggle Side Panel" data-host-tip="Toggle Side Panel|Ctrl+Alt+B">
            <span class="agy-icon-when-closed">${ICONS.auxSidebarClosed}</span>
            <span class="agy-icon-when-open">${ICONS.auxSidebarOpen}</span>
          </button>
        </div>
      </div>
    </header>
  </div>

  <!-- 3. Authentic Sidebar + Docked .agy-inset-shell / .agy-sheet Stage -->
  <div class="agy-shell-body agy-inset-shell">
    <aside id="host-left-sidebar" class="agy-left-sidebar" aria-label="Workspace navigation">
      <div class="agy-sb-nav">
        <button type="button" class="agy-sb-item agy-sidebar-raised" data-testid="new-conversation-button">
          ${ICONS.plusSm}<span>New Conversation</span>
        </button>
        <button type="button" class="agy-sb-item">
          ${ICONS.automations}<span>Automations</span>
        </button>
        <button type="button" class="agy-sb-item">
          ${ICONS.customizations}<span>Customizations</span>
        </button>
      </div>

      <div class="agy-sb-sep"></div>

      <div class="agy-sb-scroll">
        <div class="agy-sb-sec-head">
          <span>Projects</span>
          <span class="agy-sb-sec-icons">${ICONS.filterLines}${ICONS.plusSm}</span>
        </div>

        <div class="agy-sb-proj-head" data-open="true">
          <span class="agy-sb-proj-left">${ICONS.folder}<span>acme-web</span></span>
          <span class="agy-sb-conv-age">+</span>
        </div>
        <button type="button" class="agy-sb-conv-row" data-selected="true" data-sidebar-row-id="11111111-2222-4333-8444-555555555555">
          <span class="agy-sb-conv-title">Refactor Auth Token Cache...</span>
          <span class="agy-sb-conv-age">now</span>
        </button>

        <div class="agy-sb-proj-head">
          <span class="agy-sb-proj-left">${ICONS.folder}<span>api-gateway</span></span>
        </div>
        <button type="button" class="agy-sb-conv-row" data-sidebar-row-id="22222222-3333-4444-8555-666666666666">
          <span class="agy-sb-conv-title">Add Circuit Breaker Retry...</span>
          <span class="agy-sb-conv-age">1d</span>
        </button>

        <div class="agy-sb-proj-head"><span class="agy-sb-proj-left">${ICONS.folder}<span>core-sdk</span></span></div>
        <div class="agy-sb-proj-head"><span class="agy-sb-proj-left">${ICONS.folder}<span>design-system</span></span></div>
        <div class="agy-sb-proj-head"><span class="agy-sb-proj-left">${ICONS.folder}<span>cli-toolkit</span></span></div>
        <div class="agy-sb-proj-head"><span class="agy-sb-proj-left">${ICONS.folder}<span>docs-site</span></span></div>

        <div class="agy-sb-sep"></div>
        <div class="agy-sb-sec-head">
          <span>Conversations</span>
          <span class="agy-sb-sec-icons">${ICONS.plusSm}</span>
        </div>
        <button type="button" class="agy-sb-conv-row" data-flat="true">
          <span class="agy-sb-conv-title">Fix WebSocket Reconnect Backoff</span>
          <span class="agy-sb-conv-age">2h</span>
        </button>
        <button type="button" class="agy-sb-conv-row" data-flat="true">
          <span class="agy-sb-conv-title">Configure E2E Test Matrix</span>
          <span class="agy-sb-conv-age">5d</span>
        </button>
      </div>

      <div class="agy-sb-footer">
        <button type="button" class="agy-sb-item">
          ${ICONS.settings}<span>Settings</span>
        </button>
      </div>
    </aside>

    <main id="host-sheet" class="host-stage agy-sheet" data-sheet-inset="true">
      <!-- Primary Conversation Pane -->
      <section id="main-pane" class="host-pane" data-main-content-body="true" data-pane-id="pane-main">
        <div id="host-overview-float" class="agy-overview-float" hidden>
          <div class="agy-ov-head">Overview</div>
          <button type="button" class="agy-ov-row"><span>Review</span><span class="agy-sb-conv-age">3 files</span></button>
          <button type="button" class="agy-ov-row"><span>Files</span><span class="agy-sb-conv-age">31</span></button>
          <button type="button" class="agy-ov-row"><span>Subagents</span><span class="agy-sb-conv-age">2</span></button>
        </div>

        <div data-testid="conversation-view" id="main-conv-view" data-cascade-id="11111111-2222-4333-8444-555555555555" style="display:flex;flex-direction:column;height:100%;min-height:0">
          <div class="agy-transcript-wrap">
            <div class="agy-transcript">
              <div class="agy-conv-col">
                <div class="agy-user-step" data-testid="user-message">
                  <div class="agy-msg-user" id="main-user-msg">Refactor the auth token cache layer and verify rate-limiter retry behavior across gateway routes.</div>
                </div>

                <div class="agy-thought-disclosure" id="main-thought-block" data-expanded="false">
                  <button type="button" class="agy-thought-toggle" id="main-thought-toggle" aria-expanded="false">
                    <span class="agy-thought-chev">${ICONS.chevronRight}</span>
                    <span>Thought for 4s</span>
                  </button>
                  <div class="agy-thought-body" id="main-thought-body" hidden>
                    Checked token refresh stampede guard, Redis TTL eviction paths, and downstream retry headers across 18 gateway modules.
                  </div>
                </div>

                <div class="agy-prose" data-markdown-root="">
                  <p id="main-agent-msg">Token refresh coalescing and sliding-window rate limits are updated across the gateway pipeline:</p>
                  <ol>
                    <li>
                      <strong>Single-flight token refresh &amp; cache TTL:</strong>
                      <ul>
                        <li><span class="agy-code-inline">refreshAccessToken()</span> deduplicates concurrent cache misses in ${buildFileChip('token-cache.ts')}, falling back cleanly when ${buildFileChip('redis-store.ts')} reports a transient timeout.</li>
                        <li>Stale-while-revalidate grace window stays capped at <span class="agy-code-inline">30s</span> with jittered <span class="agy-code-inline">5m</span> TTLs in ${buildFileChip('auth-middleware.ts')}.</li>
                      </ul>
                    </li>
                  </ol>
                </div>

                <div class="agy-step-stream" id="main-step-stream" data-expanded="true">
                  <button type="button" class="agy-step-stream-head" id="main-step-stream-toggle" aria-expanded="true">
                    <span>Refactoring auth token cache &amp; rate-limit headers</span>
                    <span class="agy-step-stream-dur">14s</span>
                    <span class="agy-step-stream-chev">${ICONS.chevronDown}</span>
                  </button>
                  <div class="agy-step-stream-body" id="main-step-stream-body">
                    <div class="agy-tool-step-row"><span>Analyzed</span>${buildFileChip('token-cache.ts')}<span class="agy-tool-step-target">#L1-148</span></div>
                    <div class="agy-tool-step-row"><span>Analyzed</span>${buildFileChip('auth-middleware.ts')}<span class="agy-tool-step-target">#L32-116</span></div>
                    <div class="agy-tool-step-row"><span>Ran</span><span class="agy-tool-step-target">Verify single-flight stampede &amp; TTL eviction ›</span></div>
                    <div class="agy-tool-step-row"><span>Edited</span>${buildFileChip('token-cache.ts')}<span class="agy-diff-add">+42</span><span class="agy-diff-del">-8</span></div>
                    <div class="agy-tool-step-row"><span>Edited</span>${buildFileChip('auth-middleware.ts')}<span class="agy-diff-add">+26</span><span class="agy-diff-del">-11</span></div>
                    <div class="agy-tool-step-row"><span>Edited</span>${buildFileChip('auth-cache.test.ts')}<span class="agy-diff-add">+16</span><span class="agy-diff-del">-0</span></div>
                  </div>
                </div>

                <div class="agy-worker-card-group">
                  <div role="button" tabindex="0" id="main-worker-card" data-testid="coordinator-worker-card" class="agy-worker-card">
                    <div class="agy-worker-card-head">
                      <span class="agy-worker-status" id="main-worker-status">${ICONS.checkCircle}</span>
                      <span class="agy-worker-title" data-testid="coordinator-card-title">Gateway Architecture Verifier</span>
                      <button type="button" class="agy-subagent-expand-btn" id="main-subagent-tree-toggle" data-testid="subagent-expand" aria-expanded="true" aria-label="Collapse subagents" title="Collapse subagents">
                        <span class="agy-sub-exp-count">(4 subagents)</span>
                        <span class="agy-sub-exp-icon">${ICONS.chevronDown}</span>
                      </button>
                    </div>
                    <div class="agy-worker-card-sub" id="main-worker-sub">Checked 18 modules across src/auth/ and src/gateway/ · Completed</div>
                  </div>

                  <div class="agy-subagent-tree" id="main-subagent-tree">
                    <div class="agy-subagent-node" data-testid="subagent-node" data-cascade-id="55555555-6666-4777-8888-999999999999">
                      <span class="agy-subagent-node-left">
                        <span class="agy-subagent-node-icon">${ICONS.checkCircle}</span>
                        <span class="agy-subagent-node-label">OpenAPI Contract Validator</span>
                      </span>
                    </div>
                    <div class="agy-subagent-node" data-testid="subagent-node" data-cascade-id="77777777-8888-4999-8aaa-bbbbbbbbbbbb">
                      <span class="agy-subagent-node-left">
                        <span class="agy-subagent-node-icon">${ICONS.checkCircle}</span>
                        <span class="agy-subagent-node-label">Rate-Limit &amp; Header Auditor</span>
                      </span>
                    </div>
                    <div class="agy-subagent-node" data-testid="subagent-node" data-cascade-id="bbbbbbbb-cccc-4ddd-8eee-ffffffffffff">
                      <span class="agy-subagent-node-left">
                        <span class="agy-subagent-node-icon">${ICONS.checkCircle}</span>
                        <span class="agy-subagent-node-label">Cache Stampede Stress Analyzer</span>
                      </span>
                    </div>
                    <div class="agy-subagent-node" id="main-subagent-callout" data-testid="subagent-node" data-cascade-id="33333333-4444-4555-8666-777777777777">
                      <span class="agy-subagent-node-left">
                        <span class="agy-subagent-node-icon">${ICONS.checkCircle}</span>
                        <span class="agy-subagent-node-label">Gateway Architecture Verifier</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div id="main-diff-card" class="agy-diff-card" data-testid="changed-files-card" data-expanded="false">
                  <div id="main-diff-toggle" class="agy-diff-head" data-testid="changed-files-card-header">
                    <span class="agy-diff-left">
                      <span>3 files changed</span>
                      <span class="agy-diff-add">+84</span>
                      <span class="agy-diff-del">-19</span>
                      <span class="agy-diff-chev">${ICONS.chevronRight}</span>
                    </span>
                    <button type="button" class="agy-review-btn" data-testid="changed-files-card-review">
                      ${ICONS.reviewDoc}<span>Review</span>
                    </button>
                  </div>
                  <div id="main-diff-drawer" class="agy-diff-drawer" hidden>
                    <div>src/auth/token-cache.ts · <span class="agy-diff-add">+42</span> <span class="agy-diff-del">-8</span></div>
                    <div>src/auth/auth-middleware.ts · <span class="agy-diff-add">+26</span> <span class="agy-diff-del">-11</span></div>
                    <div>test/auth-cache.test.ts · <span class="agy-diff-add">+16</span> <span class="agy-diff-del">-0</span></div>
                  </div>
                </div>

                <div class="agy-turn-toolbar" data-testid="cascade-system-message-toolbar">
                  <button type="button" class="agy-turn-act" aria-label="Copy" data-host-tip="Copy">${ICONS.copyIcon}</button>
                  <button type="button" class="agy-turn-act" aria-label="Good response" data-host-tip="Good Response">${ICONS.thumbUp}</button>
                  <button type="button" class="agy-turn-act" aria-label="Bad response" data-host-tip="Bad Response">${ICONS.thumbDown}</button>
                  <span class="agy-turn-time">2m ago</span>
                </div>
              </div>
            </div>
            <div class="agy-transcript-fade" aria-hidden="true"></div>
          </div>

          <div data-testid="agent-input-box" class="agy-composer-wrap">
            <div class="agy-composer-frame surface-composer">
              <div class="surface-composer-card">
                <div id="main-composer-editor" class="agy-composer-editor" contenteditable="true" spellcheck="false" data-placeholder="Ask anything, @ to mention, / for actions"></div>
                <div class="agy-composer-footer @container/input-footer flex w-full items-center justify-between" data-testid="input-box-bottom-toolbar">
                  <div class="agy-footer-left-outer flex min-w-0 flex-1 items-center">
                    <button type="button" class="agy-plus-btn" aria-label="Add context" data-host-tip="Add Context">${ICONS.plusAttach}</button>
                    <div class="agy-footer-model-wrap flex items-center min-w-0">
                      <button type="button" id="main-model-trigger" class="agy-model-selector-btn" data-testid="model-selector-trigger" data-model-label="Gemini 4 Neon Extra" data-context-window="512K" aria-label="Select model, current: Gemini 4 Neon Extra" data-host-tip="Select Model|Ctrl+M">
                        <img data-icon="" data-testid="model-selector-icon" src="${ICONS.geminiModelDataUri}" alt="" aria-hidden="true" draggable="false" width="14" height="14" style="width:14px;height:14px;flex-shrink:0;object-fit:contain;"/>
                        <span class="agy-model-label-txt"><span id="main-model-name">Gemini 4 Neon</span><span id="main-model-effort" class="agy-model-effort"> Extra</span></span>
                        <span id="main-model-low-quota" class="agy-model-quota-warn" title="Your quota for this model is running low." hidden>${ICONS.speedLow}</span>
                        ${ICONS.chevronDown}
                      </button>
                    </div>
                  </div>
                  <div class="agy-footer-right shrink-0 flex items-center">
                    <button type="button" id="main-perm-trigger" class="agy-perm-btn" data-testid="autonomous-mode-inline" aria-expanded="false" data-host-tip="Execution Policy">
                      ${ICONS.turboGear}<span id="main-perm-label">Turbo</span>${ICONS.chevronDown}
                    </button>
                    <button type="button" class="agy-mic-btn" aria-label="Voice input" data-host-tip="Voice input">${ICONS.mic}</button>
                    <button type="button" id="main-send-btn" class="agy-send-btn" data-has-text="false" aria-label="Record audio or send" data-host-tip="Record Audio">
                      <span class="agy-send-wave">${ICONS.voiceWave}</span>
                      <span class="agy-send-arrow">${ICONS.sendRight}</span>
                    </button>
                    <button type="button" id="main-stop-btn" class="agy-stop-btn" data-testid="input-cancel-button" aria-label="Stop generation" data-host-tip="Stop Generation" hidden>
                      ${ICONS.stopRedSquare}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <section id="host-bottom-terminal" class="agy-bottom-terminal" data-testid="bottom-terminal-panel" hidden>
            <div class="agy-term-head">
              <span>TERMINAL · bash · acme-web (main)</span>
              <span>node v24.22.0</span>
            </div>
            <div class="agy-term-body">
              <div>$ npm test &amp;&amp; npm run typecheck</div>
              <div style="color:var(--diff-add)">✔ 94/94 tests passing · 0 type errors</div>
            </div>
          </section>
        </div>
      </section>

      <!-- SidePanelV2 Overview / New-Tab Home Panel -->
      <aside id="overview-pane" class="host-aux-pane" data-side-panel-body="true" data-pane-id="pane-overview" data-side-panel-focus-scope="true" data-aux-pane-open="true" data-side-panel-open="true" hidden>
        <div class="agy-ov-pane-body" data-testid="side-panel-new-tab-view">
          <div class="agy-ov-inner">
            <div class="agy-ov-top-search">
              <div class="agy-ov-omnibox-wrap">
                <span class="agy-ov-omnibox-icon">${ICONS.search}</span>
                <input type="text" id="ov-search-input" class="agy-ov-omnibox" data-testid="new-tab-search-input" placeholder="Search or enter a URL" aria-label="Search for content to open"/>
              </div>
            </div>

            <div class="agy-ov-scroll" id="ov-scroll-list">
              <div class="agy-ov-actions-list">
                <button type="button" class="agy-ov-card-btn" data-ov-action="review" data-testid="new-tab-card-review">
                  <span class="agy-ov-card-ico">${ICONS.reviewDiff}</span><span class="agy-ov-card-lbl">Review</span>
                </button>
                <button type="button" class="agy-ov-card-btn" data-ov-action="file" data-testid="new-tab-card-file">
                  <span class="agy-ov-card-ico">${ICONS.openFile}</span><span class="agy-ov-card-lbl">Open File</span>
                </button>
                <button type="button" class="agy-ov-card-btn" data-ov-action="terminal" data-testid="new-tab-card-terminal">
                  <span class="agy-ov-card-ico">${ICONS.terminal}</span><span class="agy-ov-card-lbl">Terminal</span>
                </button>
                <button type="button" class="agy-ov-card-btn" data-ov-action="browser" data-testid="new-tab-card-browser">
                  <span class="agy-ov-card-ico">${ICONS.globe}</span><span class="agy-ov-card-lbl">Browser</span>
                </button>
                <button type="button" class="agy-ov-card-btn" data-ov-action="btw" data-testid="new-tab-card-side-question">
                  <span class="agy-ov-card-ico">${ICONS.chatAddOn}</span><span class="agy-ov-card-lbl">Side Question</span>
                </button>
                <button type="button" class="agy-ov-card-btn" data-ov-action="plugins" data-testid="new-tab-card-plugins">
                  <span class="agy-ov-card-ico">${ICONS.plugins}</span><span class="agy-ov-card-lbl">Plugins</span><span class="agy-ov-card-chev">${ICONS.chevronRight}</span>
                </button>
              </div>

              <div class="agy-ov-sec">
                <div class="agy-ov-sec-title"><span>Subagents</span><span class="agy-ov-cnt">4</span></div>
                <div class="agy-subagent-node agy-hover-row group" data-ov-open-sub="1" data-testid="subagent-node" data-cascade-id="55555555-6666-4777-8888-999999999999">
                  <span class="agy-subagent-node-left">
                    <span class="agy-subagent-node-icon">${ICONS.checkCircle}</span>
                    <span class="agy-subagent-node-label agy-hover-label flex-1">OpenAPI Contract Validator</span>
                  </span>
                  <div class="agy-hover-actions">
                    <button type="button" class="agy-subagent-stop-btn" data-testid="subagent-stop" aria-label="Stop subagent" data-host-tip="Stop Subagent">${ICONS.stopCircle}</button>
                  </div>
                </div>
                <div class="agy-subagent-node" data-ov-open-sub="1" data-testid="subagent-node" data-cascade-id="77777777-8888-4999-8aaa-bbbbbbbbbbbb">
                  <span class="agy-subagent-node-left">
                    <span class="agy-subagent-node-icon">${ICONS.checkCircle}</span>
                    <span class="agy-subagent-node-label">Rate-Limit &amp; Header Auditor</span>
                  </span>
                </div>
                <div class="agy-subagent-node" data-ov-open-sub="1" data-testid="subagent-node" data-cascade-id="bbbbbbbb-cccc-4ddd-8eee-ffffffffffff">
                  <span class="agy-subagent-node-left">
                    <span class="agy-subagent-node-icon">${ICONS.checkCircle}</span>
                    <span class="agy-subagent-node-label">Cache Stampede Stress Analyzer</span>
                  </span>
                </div>
                <div class="agy-subagent-node" data-ov-open-sub="1" data-testid="subagent-node" data-cascade-id="33333333-4444-4555-8666-777777777777">
                  <span class="agy-subagent-node-left">
                    <span class="agy-subagent-node-icon">${ICONS.checkCircle}</span>
                    <span class="agy-subagent-node-label">Gateway Architecture Verifier</span>
                  </span>
                </div>
              </div>

              <div class="agy-ov-sec">
                <div class="agy-ov-sec-title"><span>Side Questions</span><span class="agy-ov-cnt">2</span></div>
                <button type="button" class="agy-ov-item-row" data-ov-btw-title="Sliding-window TTL vs token bucket">
                  <span class="agy-ov-card-ico">${ICONS.chatAddOn}</span>
                  <span class="agy-ov-item-txt">Sliding-window TTL vs token bucket</span>
                </button>
                <button type="button" class="agy-ov-item-row" data-ov-btw-title="Redis cluster failover semantics">
                  <span class="agy-ov-card-ico">${ICONS.chatAddOn}</span>
                  <span class="agy-ov-item-txt">Redis cluster failover semantics</span>
                </button>
              </div>

              <div class="agy-ov-sec">
                <div class="agy-ov-sec-title"><span>Background Tasks</span><span class="agy-ov-cnt">2</span></div>
                <button type="button" class="agy-ov-item-row" data-ov-action="terminal">
                  <span class="agy-ov-card-ico">${ICONS.terminal}</span>
                  <span class="agy-ov-item-txt">Run gateway integration test suite</span>
                </button>
                <button type="button" class="agy-ov-item-row" data-ov-action="terminal">
                  <span class="agy-ov-card-ico">${ICONS.terminal}</span>
                  <span class="agy-ov-item-txt">Typecheck auth &amp; rate-limit packages</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <!-- /btw Side-Question Auxiliary Side Panel -->
      <aside id="btw-pane" class="host-aux-pane" data-side-panel-body="true" data-pane-id="pane-btw" data-side-panel-focus-scope="true" data-aux-pane-open="true" data-side-panel-open="true" data-pane-unfocused="" hidden>
        <div class="agy-sp-body-wrap" id="btw-body-wrap">
          <div class="agy-sp-subheader" aria-label="Side Question header">
            <span data-testid="side-question-tab-header-title" class="agy-sp-header-title" title="Side Question: Sliding-window TTL vs token bucket">
              <span data-testid="side-question-tab-header-prefix" class="agy-sp-header-prefix">Side Question: </span>
              <span data-testid="side-question-tab-header-name">Sliding-window TTL vs token bucket</span>
            </span>
            <div class="agy-sp-header-actions">
              <button type="button" class="agy-sp-action-icon" data-testid="side-question-tab-promote" aria-label="Continue as a new conversation" data-host-tip="Continue as a New Conversation">${ICONS.promoteChat}</button>
              <button type="button" class="agy-sp-action-icon" data-action="close-btw" aria-label="Delete side question" data-host-tip="Delete Side Question">${ICONS.trash}</button>
            </div>
          </div>

          <div data-testid="side-question-tab-content" data-quotable-fallback-cascade-id="11111111-2222-4333-8444-555555555555" class="agy-sp-content">
            <div id="btw-conv-marker" data-testid="side-question-tab-conversation" data-cascade-id="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" class="agy-transcript-wrap">
              <div class="agy-transcript" id="btw-transcript-filled">
                <div class="agy-conv-col">
                  <button type="button" data-testid="side-question-origin" class="agy-side-question-origin" title="Started from “Refactor the auth token cache layer…”">
                    ${ICONS.forkLeft}
                    <span>Started from</span>
                    <span class="agy-origin-quote">“Refactor the auth token cache layer…”</span>
                    <span class="agy-origin-show">Show</span>
                  </button>
                  <div class="agy-user-step">
                    <div class="agy-msg-user">Why use a sliding-window counter here instead of a fixed 1-minute bucket?</div>
                  </div>
                  <div class="agy-prose">
                    <p><strong>Boundary burst prevention:</strong></p>
                    <ul>
                      <li><strong>Smooth edge limits:</strong> Fixed buckets allow <span class="agy-code-inline">2x</span> bursts at minute boundaries, whereas ${buildFileChip('rate-limiter.ts')} weights the prior window.</li>
                      <li><strong>Isolated side trajectory:</strong> <span class="agy-code-inline">/btw</span> runs in its own <span class="agy-code-inline">1M</span> context window without interrupting the main refactor.</li>
                    </ul>
                  </div>
                  <div class="agy-turn-toolbar">
                    <button type="button" class="agy-turn-act" aria-label="Copy">${ICONS.copyIcon}</button>
                    <button type="button" class="agy-turn-act" aria-label="Good response">${ICONS.thumbUp}</button>
                    <button type="button" class="agy-turn-act" aria-label="Bad response">${ICONS.thumbDown}</button>
                    <span class="agy-turn-time">2h ago</span>
                  </div>
                </div>
              </div>
              <div data-testid="side-question-tab-empty" id="btw-transcript-empty" class="agy-sp-empty-state" hidden>
                <span>Ask a side question without interrupting the main conversation</span>
              </div>
              <div class="agy-transcript-fade" aria-hidden="true"></div>
            </div>

            <div data-testid="side-question-tab-composer" data-side-panel-composer="" class="agy-composer-wrap">
              <div data-testid="agent-input-box">
                <div class="agy-composer-frame surface-composer">
                  <div class="surface-composer-card">
                    <div class="agy-composer-editor" contenteditable="true" spellcheck="false" data-placeholder="Ask anything, @ to mention, / for actions"></div>
                    <div class="agy-composer-footer @container/input-footer flex w-full items-center justify-between">
                      <div class="agy-footer-left-outer flex min-w-0 flex-1 items-center">
                        <button type="button" class="agy-plus-btn" aria-label="Add context">${ICONS.plusAttach}</button>
                        <div class="agy-footer-model-wrap flex items-center min-w-0">
                          <button type="button" class="agy-model-selector-btn" data-testid="model-selector-trigger" data-model-label="Gemini 4 Neon High" data-context-window="1M" aria-label="Select model, current: Gemini 4 Neon High">
                            <span class="agy-model-label-txt">Gemini 4 Neon<span class="agy-model-effort"> High</span></span>
                            ${ICONS.chevronDown}
                          </button>
                        </div>
                      </div>
                      <div class="agy-footer-right shrink-0 flex items-center">
                        <button type="button" class="agy-mic-btn" aria-label="Voice input">${ICONS.mic}</button>
                        <button type="button" class="agy-send-btn" data-has-text="false" aria-label="Record audio or send">
                          <span class="agy-send-wave">${ICONS.voiceWave}</span>
                          <span class="agy-send-arrow">${ICONS.sendRight}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <!-- Subagent Auxiliary Side Panel -->
      <aside id="subagent-pane" class="host-aux-pane" data-side-panel-body="true" data-pane-id="pane-subagent" data-side-panel-focus-scope="true" data-aux-pane-open="true" data-side-panel-open="true" data-pane-unfocused="" hidden>
        <div class="agy-sp-body-wrap" id="subagent-body-wrap">
          <div class="agy-sp-subheader" aria-label="Subagent header">
            <span data-testid="subagent-tab-header-title" class="agy-sp-header-title" title="Gateway Architecture Verifier">Gateway Architecture Verifier</span>
            <div class="agy-sp-header-actions">
              <button type="button" class="agy-sp-action-icon" id="subagent-sidebar-toggle" aria-pressed="false" aria-label="Toggle Subagent Sidebar" data-host-tip="Toggle Subagent List">${ICONS.tocList}</button>
            </div>
          </div>

          <div class="agy-subagent-split">
            <div data-testid="subagent-tab-sidebar" id="subagent-inner-sidebar" class="agy-subagent-sidebar" hidden>
              <div class="agy-subagent-group-lbl">Completed</div>
              <div class="agy-subagent-node" data-selected="true" data-testid="subagent-node" data-cascade-id="33333333-4444-4555-8666-777777777777">
                <span class="agy-subagent-node-left">
                  <span class="agy-subagent-node-icon">${ICONS.checkCircle}</span>
                  <span class="agy-subagent-node-label">Gateway Architecture Verifier</span>
                </span>
              </div>
              <div class="agy-subagent-node" data-testid="subagent-node" data-cascade-id="77777777-8888-4999-8aaa-bbbbbbbbbbbb">
                <span class="agy-subagent-node-left">
                  <span class="agy-subagent-node-icon">${ICONS.checkCircle}</span>
                  <span class="agy-subagent-node-label">Rate-Limit &amp; Header Auditor</span>
                </span>
              </div>
            </div>

            <div data-media-drop-scope="subpane" class="agy-sp-content">
              <div id="subagent-conv-marker" data-testid="subagent-tab-conversation" data-cascade-id="33333333-4444-4555-8666-777777777777" class="agy-transcript-wrap">
                <div class="agy-transcript">
                  <div class="agy-conv-col">
                    <div class="agy-user-step">
                      <div class="agy-msg-user">Verify acyclic module imports between src/auth/ and src/gateway/ middleware.</div>
                    </div>
                    <div class="agy-prose">
                      <p>Checked 18 modules across <span class="agy-code-inline">src/auth/</span> and <span class="agy-code-inline">src/gateway/</span>: zero circular imports, strict timeout propagation, and idempotent retry keys verified in ${buildFileChip('token-cache.ts')}.</p>
                    </div>
                    <div class="agy-turn-toolbar">
                      <button type="button" class="agy-turn-act" aria-label="Copy">${ICONS.copyIcon}</button>
                      <span class="agy-turn-time">1m ago</span>
                    </div>
                  </div>
                </div>
                <div class="agy-transcript-fade" aria-hidden="true"></div>
              </div>
              <div data-testid="subagent-tab-composer" data-side-panel-composer="" class="agy-composer-wrap">
                <div data-testid="agent-input-box">
                  <div class="agy-composer-frame surface-composer">
                    <div class="surface-composer-card">
                      <div class="agy-composer-editor" contenteditable="true" spellcheck="false" data-placeholder="Send follow-up message to subagent…"></div>
                      <div class="agy-composer-footer @container/input-footer flex w-full items-center justify-between">
                        <div class="agy-footer-left-outer flex min-w-0 flex-1 items-center">
                          <button type="button" class="agy-plus-btn" aria-label="Add context">${ICONS.plusAttach}</button>
                          <div class="agy-footer-left-inner flex flex-1 items-center min-w-0">
                            <div class="agy-subagent-script-badge" title="Subagent">
                              ${ICONS.robot}
                              <span>research</span>
                            </div>
                          </div>
                        </div>
                        <div class="agy-footer-right shrink-0 flex items-center">
                          <button type="button" class="agy-mic-btn" aria-label="Voice input">${ICONS.mic}</button>
                          <button type="button" class="agy-send-btn" data-has-text="false" aria-label="Message subagent">
                            <span class="agy-send-wave">${ICONS.voiceWave}</span>
                            <span class="agy-send-arrow">${ICONS.sendRight}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </main>
  </div>

  <!-- Interactive Model & Permissions Menus -->
  <div id="agy-model-menu" class="agy-model-menu" role="menu" hidden>
    <div class="agy-model-menu-sec">Agent Mode</div>
    <button type="button" class="agy-model-menu-item" data-model-pick="Orchestrator" data-effort-pick="Gemini 4 Neon Extra">
      <span>Orchestrator</span>
      <span class="agy-model-menu-sub">Plan + Exec</span>
    </button>
    <div class="agy-model-menu-sep"></div>
    <div class="agy-model-menu-sec">Models &amp; Thinking Effort</div>
    <div class="agy-model-menu-family">
      <button type="button" class="agy-model-menu-item" data-active="true" data-model-pick="Gemini 4 Neon" data-effort-pick="Extra">
        <span>Gemini 4 Neon</span>
        <span class="agy-model-menu-sub">512K · 1M</span>
      </button>
      <div class="agy-effort-seg" id="agy-effort-seg">
        <button type="button" data-effort-btn="Low">Low</button>
        <button type="button" data-effort-btn="Medium">Medium</button>
        <button type="button" data-effort-btn="High">High</button>
        <button type="button" data-effort-btn="Extra" data-active="true">Extra</button>
      </div>
    </div>
    <button type="button" class="agy-model-menu-item" data-model-pick="Gemini 4 Carbon" data-effort-pick="High">
      <span>Gemini 4 Carbon</span>
      <span class="agy-model-menu-sub">High</span>
    </button>
    <button type="button" class="agy-model-menu-item" data-model-pick="Claude Sonnet 4.6" data-effort-pick="High">
      <span>Claude Sonnet 4.6</span>
      <span class="agy-model-menu-sub">High</span>
    </button>
  </div>

  <div id="agy-perm-menu" class="agy-perm-menu" role="menu" hidden>
    <div class="agy-model-menu-sec">Execution Policy</div>
    <button type="button" class="agy-model-menu-item" data-perm-pick="Turbo" data-active="true">
      <span>Turbo</span>
      <span class="agy-model-menu-sub">Auto-run commands</span>
    </button>
    <button type="button" class="agy-model-menu-item" data-perm-pick="Auto">
      <span>Auto</span>
      <span class="agy-model-menu-sub">Smart sandbox policy</span>
    </button>
    <button type="button" class="agy-model-menu-item" data-perm-pick="Default">
      <span>Default</span>
      <span class="agy-model-menu-sub">Ask on sensitive ops</span>
    </button>
  </div>

  <footer class="wb-toolbar">
    <div class="wb-brand">
      <span>agy-pitot Workbench</span>
      <span class="wb-tag">1:1 Host Replica</span>
    </div>
    <div class="wb-controls">
      <label>Scenario
        <select id="ctl-scenario">
          <option value="normal">Normal (76.6% · Exact Breakdown)</option>
          <option value="critical">High Waterline (91.4% · Red + Active Sub)</option>
          <option value="compacted">Compacted (2× · Sparkline Markers)</option>
          <option value="post-compact">Post-Compact (≈ Est. Heuristic)</option>
          <option value="orchestrator">Orchestrator (Plan + Exec Dual Context)</option>
          <option value="overview">Overview Side Panel (Subagents · Side Questions · Tasks)</option>
          <option value="btw">/btw Side Question Split</option>
          <option value="subagent">Subagent Dialog Split</option>
          <option value="all-panes">All 3 Composers (Main + /btw + Subagent)</option>
        </select>
      </label>
      <label>Plan
        <select id="ctl-plan">
          <option value="ultra20">Google AI Ultra (20x)</option>
          <option value="ultra5">Google AI Ultra (5x)</option>
          <option value="ultra">Google AI Ultra</option>
          <option value="pro">Google AI Pro (5h Warn)</option>
          <option value="plus">Google AI Plus</option>
          <option value="team">Gemini Code Assist (Team)</option>
          <option value="starter">Starter Quota (Baseline)</option>
        </select>
      </label>
      <label>Theme
        <select id="ctl-theme">
          <option value="dark">Dark (Graphite #171717)</option>
          <option value="dark-onyx">Dark (Onyx #070708)</option>
          <option value="dark-violet">Dark (Violet Accent)</option>
          <option value="light-terracotta">Light (Sand · Terracotta)</option>
          <option value="light">Light (Clean)</option>
        </select>
      </label>
      <label>Font
        <select id="ctl-font">
          <option value="google-sans">Google Sans Flex (350/450/550)</option>
          <option value="inter">Inter (400/500/600)</option>
          <option value="system">System UI</option>
        </select>
      </label>
      <label>Scale
        <select id="ctl-scale">
          <option value="0.9">90%</option>
          <option value="1" selected>100%</option>
          <option value="1.1">110%</option>
          <option value="1.2">120%</option>
        </select>
      </label>
      <label>Topbar
        <select id="ctl-topbar-pos">
          <option value="linux" selected>Linux Host (⋮ · Overview · Side)</option>
          <option value="macos">macOS / Win (+ Open IDE)</option>
          <option value="full">All Actions (+ IDE &amp; Terminal)</option>
          <option value="empty">Empty Home (No Pane Toolbar)</option>
          <option value="left">Left Nav Fallback (No Right Bar)</option>
        </select>
      </label>
      <label>Main Width
        <input id="ctl-width" type="range" min="220" max="960" value="960"/>
        <span id="ctl-width-lbl" class="wb-width-val">Auto</span>
      </label>
    </div>
  </footer>

  <div id="agy-host-tip" class="agy-host-tooltip" role="tooltip" hidden></div>

  <script src="/bundle/renderer.js"></script>
  <script src="/preview-data.js"></script>
  <script src="/preview.js"></script>
</body>
</html>`;
}

module.exports = {
  ICONS,
  buildPreviewHtml
};
