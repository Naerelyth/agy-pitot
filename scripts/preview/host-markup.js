'use strict';

/**
 * 1:1 Antigravity 2.0 host DOM markup & crisp vector iconography for local preview.
 * Strictly dev-only (never packaged into app.asar).
 */

const { HOST_PREVIEW_CSS } = require('./host-styles');

function msSvg(pathD, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="${pathD}"/></svg>`;
}

const ICONS = Object.freeze({
  // Official Antigravity arch vector path (Qz in Antigravity webview, size=24 in wxd)
  antigravityArch:
    '<svg width="24" height="24" viewBox="0 0 180 180" fill="none" aria-hidden="true"><path d="M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062C64.5602 129.375 62.6852 94.6875 89.8727 94.6875C117.06 94.6875 115.185 129.375 144.248 149.062Z" fill="currentColor"/></svg>',
  // Official Material Symbols vector paths from Antigravity v2.35.2 TNa icon registry (size=18 in HeaderButtonIcon ZX)
  sidebarClosed: msSvg(
    'M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM320-200V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H320Zm60,0H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H380v560Zm-60,0H212.31q-4.62,0-8.46,0T200-200t3.85,0t8.46,0H320Z'
  ),
  sidebarOpen: msSvg(
    'M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM380-200H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H380v560Z'
  ),
  arrowBack: msSvg('M294.92-450L522.77-222.15L480-180L180-480L480-780l42.77,42.15L294.92-510H780v60H294.92Z'),
  arrowForward: msSvg('M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z'),
  search: msSvg(
    'M781.69-136.92L530.46-388.16q-30,24.77-69,38.77t-80.69,14q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L823.84-179.08l-42.15,42.15ZM380.77-395.38q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z'
  ),
  moreVert: msSvg(
    'M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z'
  ),
  overviewPanel: msSvg(
    'M290-290H550v-60H290v60Zm0-160H670v-60H290v60Zm0-160H670v-60H290v60ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85Z'
  ),
  // Official TerminalSquareIcon (Vz in Antigravity webview, rendered at 18x18 in Pkd)
  terminal:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M4.02975 19.9703C4.38308 20.3234 4.80908 20.5 5.30775 20.5H18.6923C19.1909 20.5 19.6169 20.3234 19.9703 19.9703C20.3234 19.6169 20.5 19.1909 20.5 18.6923V5.30775C20.5 4.80908 20.3234 4.38308 19.9703 4.02975C19.6169 3.67658 19.1909 3.5 18.6923 3.5H5.30775C4.80908 3.5 4.38308 3.67658 4.02975 4.02975C3.67658 4.38308 3.5 4.80908 3.5 5.30775V18.6923C3.5 19.1909 3.67658 19.6169 4.02975 19.9703ZM5.09625 5.09625C5.16025 5.03208 5.23075 5 5.30775 5H18.6923C18.7693 5 18.8398 5.03208 18.9038 5.09625C18.9679 5.16025 19 5.23075 19 5.30775V18.6923C19 18.7693 18.9679 18.8398 18.9038 18.9038C18.8398 18.9679 18.7693 19 18.6923 19H5.30775C5.23075 19 5.16025 18.9679 5.09625 18.9038C5.03208 18.8398 5 18.7693 5 18.6923V5.30775C5 5.23075 5.03208 5.16025 5.09625 5.09625Z" fill="currentColor"/><path d="M11.25 15.8122C11.0375 15.8122 10.8594 15.7403 10.7158 15.5965C10.5719 15.4526 10.5 15.2745 10.5 15.062C10.5 14.8493 10.5719 14.6712 10.7158 14.5277C10.8594 14.384 11.0375 14.3122 11.25 14.3122H15.25C15.4625 14.3122 15.6406 14.3841 15.7842 14.528C15.9281 14.6718 16 14.85 16 15.0625C16 15.2751 15.9281 15.4532 15.7842 15.5967C15.6406 15.7404 15.4625 15.8122 15.25 15.8122H11.25Z" fill="currentColor"/><path d="M7.223 8.49222L8.72689 9.99995L7.22795 11.4915C7.07928 11.6401 7.00495 11.8167 7.00495 12.0212C7.00495 12.2257 7.07928 12.4023 7.22795 12.551C7.37661 12.6996 7.5517 12.774 7.7532 12.774C7.95453 12.774 8.1307 12.6996 8.2817 12.551L10.2076 10.6327C10.3883 10.4519 10.4786 10.2409 10.4786 9.99995C10.4786 9.75895 10.3883 9.54803 10.2076 9.3672L8.27675 7.43272C8.12575 7.28405 7.94959 7.20972 7.74825 7.20972C7.54675 7.20972 7.37166 7.28405 7.223 7.43272C7.07433 7.58138 7 7.75797 7 7.96247C7 8.16697 7.07433 8.34355 7.223 8.49222Z" fill="currentColor"/></svg>',
  fullscreen: msSvg(
    'M200-200h98.46q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T298.46-140H176.16q-15.37,0-25.76-10.39T140-176.16V-298.46q0-12.75 8.63-21.37t21.38-8.62t21.37,8.62T200-298.46V-200Zm560.38,0v-98.46q0-12.75 8.63-21.37t21.38-8.62t21.37,8.62t8.62,21.37v122.31q0,15.37-10.39,25.76T784.23-140H661.92q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T661.92-200h98.46ZM200-760v98.46q0,12.75-8.63,21.37t-21.38,8.62t-21.37-8.62T140-661.54V-783.84q0-15.37 10.39-25.76T176.16-820H298.46q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T298.46-760H200Zm560.38,0H661.92q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T661.92-820H784.23q15.37,0 25.76,10.39t10.39,25.76v122.31q0,12.75-8.63,21.37t-21.38,8.62T769-640.16t-8.62-21.37V-760Z'
  ),
  fullscreenExit: msSvg(
    'M268.46-268.46H170q-12.75,0-21.37-8.63T140-298.48t8.62-21.37T170-328.46H292.31q15.37,0 25.76,10.39t10.39,25.76V-170q0,12.75-8.63,21.37T298.45-140t-21.37-8.62T268.46-170v-98.46Zm423.46,0V-170q0,12.75-8.63,21.37T661.91-140t-21.37-8.62T631.92-170V-292.31q0-15.37 10.39-25.76t25.76-10.39H790.38q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37t-21.37,8.62H691.92ZM268.46-691.54V-790q0-12.75 8.63-21.37T298.48-820t21.37,8.62T328.46-790v122.31q0,15.37-10.39,25.76t-25.76,10.39H170q-12.75,0-21.37-8.63T140-661.55t8.62-21.37T170-691.54h98.46Zm423.46,0h98.46q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37t-21.37,8.62H668.08q-15.37,0-25.76-10.39t-10.39-25.76V-790q0-12.75 8.63-21.37T661.94-820t21.37,8.62T691.92-790v98.46Z'
  ),
  auxSidebarClosed: msSvg(
    'M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM640-200H747.69q4.62,0 8.46,0t3.85,0V-747.69q0-4.62-3.85-8.46T747.69-760H640v560Zm-60,0V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Z'
  ),
  auxSidebarOpen: msSvg(
    'M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM580-200V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Z'
  ),
  plusAttach: msSvg(
    'M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z',
    16
  ),
  chevronDown: msSvg('M480-357.85L253.85-584L296-626.15l184,184l184-184L706.15-584L480-357.85Z', 14),
  robot: msSvg(
    'M180-140V-320.85q0-29.84 21.24-51.03t51.07-21.19H707.69q29.83,0 51.07,21.24T780-320.77V-140H180ZM365.77-448.46q-77.09,0-131.43-54.34T180-634.23t54.34-131.43T365.77-820H594.23q77.09,0 131.43,54.34T780-634.23T725.66-502.8T594.23-448.46H365.77ZM240-200H720V-320.77q0-5.39-3.46-8.85t-8.85-3.46H252.31q-5.39,0-8.85,3.46T240-320.77V-200ZM365.77-508.46H594.23q52.69,0 89.23-36.54T720-634.23t-36.54-89.23T594.23-760H365.77q-52.69,0-89.23,36.54T240-634.23T276.54-545t89.23,36.54Zm24.65-101.1q9.96-9.95 9.96-24.65t-9.95-24.67t-24.65-9.96t-24.67,9.95t-9.96,24.65t9.95,24.67t24.65,9.96t24.67-9.95Zm228.46,0q9.96-9.95 9.96-24.65t-9.95-24.67t-24.65-9.96t-24.67,9.95t-9.96,24.65t9.95,24.67t24.65,9.96t24.67-9.95Z',
    14
  ),
  mic: msSvg(
    'M409.04-449.04Q380-478.08 380-520V-760q0-41.92 29.04-70.96T480-860t70.96,29.04T580-760v240q0,41.92-29.04,70.96T480-420t-70.96-29.04ZM450-130V-261.85q-99-11.31-164.5-84.92T220-520h60q0,83 58.5,141.5T480-320t141.5-58.5T680-520h60q0,99.61-65.5,173.23T510-261.85V-130H450Zm58.5-361.5Q520-503 520-520V-760q0-17-11.5-28.5T480-800t-28.5,11.5T440-760v240q0,17 11.5,28.5T480-480t28.5-11.5Z',
    16
  ),
  sendUp: msSvg('M450-180V-665.08L222.15-437.23L180-480L480-780L780-480l-42.15,42.77L510-665.08V-180H450Z', 16),
  close: msSvg(
    'M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z',
    16
  )
});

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
  <div class="agy-shell-header">
    <header class="host-topbar @container/titlebar">
      <div class="agy-topbar-left-region min-w-0 flex items-center">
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

        <nav class="agy-topbar-breadcrumb" aria-label="Breadcrumb">
          <span class="agy-breadcrumb-seg">ag-vario</span>
          <span class="agy-breadcrumb-sep" aria-hidden="true">/</span>
          <span id="host-conv-title" class="agy-breadcrumb-cur">agy-pitot HUD telemetry refinement</span>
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

  <main class="host-stage">
    <!-- 1. Primary Conversation Pane -->
    <section id="main-pane" class="host-pane" style="width:640px" data-pane-id="pane-main">
      <div data-testid="conversation-view" id="main-conv-view" data-cascade-id="11111111-2222-4333-8444-555555555555" style="display:flex;flex-direction:column;height:100%">
        <div class="agy-transcript">
          <div class="agy-msg-user" id="main-user-msg">Inspect context breakdown, subagent lineage, and quota dual-arc telemetry.</div>
          <div class="agy-msg-agent" id="main-agent-msg">All 8 prompt categories, prompt cache split, and subagent timelines are live. Click any HUD pill below or hover rows inside Context &amp; Session popovers.</div>
          <div class="agy-subagent-callout" id="main-subagent-callout" data-testid="subagent-node" data-cascade-id="33333333-4444-4555-8666-777777777777">
            <span class="agy-subagent-callout-left">
              ${ICONS.robot}
              <span>Codebase Architecture Verifier</span>
            </span>
          </div>
        </div>

        <div data-testid="agent-input-box" class="agy-composer-wrap">
          <div class="agy-composer-frame">
            <div class="surface-composer-card">
              <div class="agy-composer-editor" contenteditable="true" spellcheck="false" data-placeholder="Ask Antigravity anything, @ to mention, / for workflows…"></div>
              <div class="agy-composer-footer flex w-full items-center justify-between">
                <div class="agy-footer-left-outer flex min-w-0 flex-1 items-center">
                  <button type="button" class="agy-plus-btn" aria-label="Add attachment" data-host-tip="Add attachment">${ICONS.plusAttach}</button>
                  <div class="agy-footer-model-wrap flex items-center min-w-0">
                    <button type="button" id="main-model-trigger" class="agy-model-selector-btn" data-testid="model-selector-trigger" data-context-window="512K" aria-label="Select model, current: Gemini 4 Neon (XHigh)">
                      <span class="agy-model-label-txt"><span id="main-model-name">Gemini 4 Neon</span> <span id="main-model-effort" class="agy-model-effort">(XHigh)</span></span>
                      ${ICONS.chevronDown}
                    </button>
                  </div>
                </div>
                <div class="agy-footer-right shrink-0 flex items-center">
                  <button type="button" class="agy-mic-btn" aria-label="Voice input" data-host-tip="Voice input">${ICONS.mic}</button>
                  <button type="button" class="agy-send-btn" aria-label="Send message" data-host-tip="Send message|Enter">${ICONS.sendUp}</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 2. /btw Side-Question Auxiliary Pane -->
    <aside id="btw-pane" class="host-aux-pane" data-pane-id="pane-btw" data-aux-pane-open="true" data-side-panel-open="true" data-pane-unfocused="" hidden>
      <div class="agy-aux-header">
        <span class="agy-aux-title-group">
          <span>Side Question</span>
          <span class="agy-aux-pill">/btw</span>
        </span>
        <button type="button" class="agy-header-icon-btn" data-action="close-btw" aria-label="Close Side Question">${ICONS.close}</button>
      </div>
      <div data-testid="side-question-tab-content" data-quotable-fallback-cascade-id="11111111-2222-4333-8444-555555555555" style="display:flex;flex-direction:column;flex:1;min-height:0">
        <div id="btw-conv-marker" data-testid="side-question-tab-conversation" data-cascade-id="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" class="agy-transcript">
          <div class="agy-msg-user">Does /btw inherit the main chat's subagents or tool schemas?</div>
          <div class="agy-msg-agent">No — /btw runs in an isolated trajectory with its own 1M context window and never borrows parent subagents.</div>
        </div>
        <div data-testid="side-question-tab-composer" data-side-panel-composer="" class="agy-composer-wrap">
          <div data-testid="agent-input-box">
            <div class="agy-composer-frame">
              <div class="surface-composer-card">
                <div class="agy-composer-editor" contenteditable="true" spellcheck="false" data-placeholder="Ask a quick side question…"></div>
                <div class="agy-composer-footer flex w-full items-center justify-between">
                  <div class="agy-footer-left-outer flex min-w-0 flex-1 items-center">
                    <button type="button" class="agy-plus-btn" aria-label="Add attachment">${ICONS.plusAttach}</button>
                    <div class="agy-footer-model-wrap flex items-center min-w-0">
                      <button type="button" class="agy-model-selector-btn" data-testid="model-selector-trigger" data-context-window="1M" aria-label="Select model, current: Gemini 4 Neon (High)">
                        <span class="agy-model-label-txt">Gemini 4 Neon <span class="agy-model-effort">(High)</span></span>
                        ${ICONS.chevronDown}
                      </button>
                    </div>
                  </div>
                  <div class="agy-footer-right shrink-0 flex items-center">
                    <button type="button" class="agy-mic-btn" aria-label="Voice input">${ICONS.mic}</button>
                    <button type="button" class="agy-send-btn" aria-label="Send side question">${ICONS.sendUp}</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>

    <!-- 3. Subagent Dialog Auxiliary Pane (no model-selector-trigger; uses native Jfd robot script badge) -->
    <aside id="subagent-pane" class="host-aux-pane" data-pane-id="pane-subagent" data-aux-pane-open="true" data-side-panel-open="true" data-pane-unfocused="" hidden>
      <div class="agy-aux-header">
        <span class="agy-aux-title-group">
          ${ICONS.robot}
          <span>Codebase Architecture Verifier</span>
          <span class="agy-aux-pill">Subagent</span>
        </span>
        <button type="button" class="agy-header-icon-btn" data-action="close-subagent" aria-label="Close Subagent">${ICONS.close}</button>
      </div>
      <div style="display:flex;flex-direction:column;flex:1;min-height:0">
        <div id="subagent-conv-marker" data-testid="subagent-tab-conversation" data-cascade-id="33333333-4444-4555-8666-777777777777" class="agy-transcript">
          <div class="agy-msg-user">Verify core / main / renderer acyclic dependency boundaries.</div>
          <div class="agy-msg-agent">Checked 31 modules across src/ and scripts/: zero circular imports, zero external runtime dependencies.</div>
        </div>
        <div class="agy-composer-wrap">
          <div data-testid="agent-input-box">
            <div class="agy-composer-frame">
              <div class="surface-composer-card">
                <div class="agy-composer-editor" contenteditable="true" spellcheck="false" data-placeholder="Send follow-up message to subagent…"></div>
                <div class="agy-composer-footer flex w-full items-center justify-between">
                  <div class="agy-footer-left-outer flex min-w-0 flex-1 items-center">
                    <button type="button" class="agy-plus-btn" aria-label="Add attachment">${ICONS.plusAttach}</button>
                    <div class="agy-footer-left-inner flex flex-1 items-center min-w-0">
                      <div class="agy-subagent-script-badge" title="Subagent">
                        ${ICONS.robot}
                        <span>research</span>
                      </div>
                    </div>
                  </div>
                  <div class="agy-footer-right shrink-0 flex items-center">
                    <button type="button" class="agy-mic-btn" aria-label="Voice input">${ICONS.mic}</button>
                    <button type="button" class="agy-send-btn" aria-label="Message subagent">${ICONS.sendUp}</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  </main>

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
          <option value="team">Workspace Team</option>
          <option value="free">Free (Low Quota Risk)</option>
        </select>
      </label>
      <label>Theme
        <select id="ctl-theme">
          <option value="dark">Dark (Onyx)</option>
          <option value="dark-violet">Dark (Violet Accent)</option>
          <option value="light">Light (Clean)</option>
          <option value="light-terracotta">Light (Terracotta)</option>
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
          <option value="right">Right Fallback (No Left Nav)</option>
        </select>
      </label>
      <label>Main Width
        <input id="ctl-width" type="range" min="200" max="860" value="640"/>
        <span id="ctl-width-lbl" class="wb-width-val">640px</span>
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
