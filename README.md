<div align="center">

<img src="assets/antigravity.svg" width="56" alt="agy-pitot logo" />

# agy-pitot

**Read-only telemetry and observability HUD for Antigravity 2.0 Desktop**

Dual-zone telemetry bar crafted in Shadow DOM · Zero runtime dependencies · Native Dark &amp; Daylight theme sync

[English](README.md) · [简体中文](README.zh-CN.md) · [Design Spec](docs/DESIGN.md) · [Architecture](docs/ARCHITECTURE.md)

<p>
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Linux-475569?style=flat-square" alt="Platform: macOS | Linux" />
  <img src="https://img.shields.io/badge/Antigravity-v2.35%2B-3186ff?style=flat-square" alt="Antigravity v2.35+" />
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13.0-16a34a?style=flat-square" alt="Node.js >= 22.13.0" />
  <img src="https://img.shields.io/badge/dependencies-0-2563eb?style=flat-square" alt="Zero Runtime Dependencies" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-2563eb?style=flat-square" alt="GPL-3.0 License" /></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/hero-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/hero-light.png" />
  <img src="assets/screenshots/hero-dark.png" width="100%" alt="agy-pitot dual-zone HUD in Antigravity 2.0 Desktop (Orchestrator context breakdown, split /btw pane, and titlebar quota ring)" />
</picture>

<sub>Rendered directly from this repository's 1:1 local preview workbench (<code>npm run hud:preview</code>). Conversation fixtures and sample figures are illustrative.</sub>

</div>

---

## Visual Tour

<table>
  <tr>
    <th width="50%">10-Category Context &amp; Hover Drilldown</th>
    <th width="50%">4-Section Session Ledger &amp; Performance</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-context.png" width="100%" alt="Context popover with 10-category stacked meter, hover drilldown card, cache split, and sparkline trend" />
      <p>Inspect host-reported prompt categories (<code>System Prompt</code>, <code>MCP Tools</code>, <code>Skills</code>, <code>Rules</code>, <code>Messages</code>, and <code>Remaining</code>) with two-column hover drilldowns, Orchestrator <code>Plan</code>/<code>Exec</code> bars, compaction markers, and context trends.</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-session.png" width="100%" alt="4-section Session popover showing Main/Sub ledger, Warm cache countdown, borderless token breakdown, Speed/TTFT/Active Time, and Models" />
      <p>Reconcile <code>Main</code> vs. <code>Sub</code> tokens at a glance, monitor the 5-minute <code>Warm</code>/<code>Cold</code> local cache window inline, compare <code>Speed</code>, <code>TTFT</code> (<code>P50</code>/<code>Avg</code>), and merged <code>Active Time</code>, and view per-model shares automatically on multi-model runs.</p>
    </td>
  </tr>
  <tr>
    <th width="50%">Subagent &amp; Workflow Attribution</th>
    <th width="50%">Dual-Arc Quota Gauge &amp; Account Pools</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-subagents.png" width="100%" alt="Subagents popover expanded to show 4-column Cache/Input/Output/Thinking breakdown, speed, and model/tool times" />
      <p>Expand any child subagent or workflow run to audit its 4-column token mix (including <code>Thinking</code> tokens), compaction history, decode rate, tool time, or jump straight to its timeline node.</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-quota.png" width="100%" alt="Topbar Quota tab with 4-color Gemini dual-arc gauge, Google AI Ultra 20x tier badge, Gemini and Claude/GPT pools" />
      <p>Check <code>5h</code> and <code>Weekly</code> remaining capacity around the native-styled 4-color Gemini gauge, inspect reset countdowns per pool, and sync runtime Google One subscription updates live.</p>
    </td>
  </tr>
  <tr>
    <th width="50%">Account Usage &amp; 30-Day Heatmap</th>
    <th width="50%">Native Light Theme &amp; Quota Warnings</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-usage-dark.png" width="100%" alt="Topbar Usage tab showing Bento KPIs, interactive 30-day Token Activity heatmap, Model Breakdown, and Top 3 Sessions" />
      <p>Explore <code>7D</code>, <code>30D</code>, and <code>All</code> usage across a 5-tile Bento summary, interactive 30-day heatmap day filter, per-model USD estimates, and Top 3 Sessions rolled up with subagent costs.</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-light-pro.png" width="100%" alt="Daylight theme Quota panel with Google AI Pro pill and orange 24% 5-hour quota warning" />
      <p>Inherits Antigravity's Dark, Daylight, and accent CSS tokens automatically cleanly via Shadow DOM without custom settings clutter or idle animation overhead.</p>
    </td>
  </tr>
</table>

---

## Highlights

- **Zero Runtime Dependencies**: Built strictly with Node.js built-ins (including `node:sqlite`) and vanilla Shadow DOM Web Components — no `npm install`, bundler step, or external `asar` CLI required.
- **Strictly Read-Only & Honest Accounting**: Opens Antigravity SQLite databases read-only, never writes inside `~/.gemini/antigravity/`, separates host-reported exact figures from heuristics (`≈`, `Est.`, `Unpriced`), and keeps a SHA-256 verified original `app.asar` backup.
- **5-Tier Responsive Composer Integration**: Mounts right beside the model selector across single-pane, split-pane, `/btw` side-question, and subagent composer panes (`ResizeObserver` hysteresis across `full` → `compact` → `tight` → `icons` → fallback row, plus IME/scroll deferral and 16-entry LRU tab-switch cache).
- **Anti-Spike Rate & Timestamp Fusion**: Combines live loopback RPC calls with fast-path SQLite `steps` timestamps and `toolIntervals`, subtracting buffered pre-stream thinking tokens on long-TTFT turns and quarantining MAD outliers.
- **Live Google One Tier Sync**: Calls `GetLoadCodeAssist({ forceRefresh: true })` alongside `GetUserStatus` and `RetrieveUserQuotaSummary` so mid-session plan upgrades or expirations update across both `Quota` and `Usage` tabs without waiting for a client restart.

---

## Features

### Area A: Chat Composer Bar (Per Open Pane)
- **`Context`**: `16px` ring (`<50%` neutral/green, `50%–79%` orange, `≥80%` red, `≈` when post-compaction estimation is pending). Popover displays `Compacted N×`, a 10-category proportional bar in physical prompt order with two-way hover highlight and `Top 6` + overflow drilldown tooltips, `Cached Prompt` / `New Input` split, Orchestrator `Plan` / `Exec` meters, and a `Context Trend` SVG sparkline.
- **`Session`**: Trigger shows live/average decode `t/s`. Four-section card aligns the header status (`Running` or relative last-call age) and full model + effort chip (`Gemini 4 Neon (XHigh)` / `Neon · Carbon`), reconciles `Main` vs. `Sub` ledger totals, pairs session `Hit %` with a ticking `Warm M:SS` / `Cold` cache timer above a borderless `Cache` / `Input` / `Output` breakdown (with inline `Last`, `surges`/`cold`, `Think`), and summarizes `Speed`, `TTFT`, `Active Time`, plus conditional `Models` shares.
- **`Subagents`**: Hidden when `0`; shows `running/total` badge when child subagents or workflow tasks exist, with inline 3/4-column token expansion and timeline navigation.

### Area B: Window Titlebar (Account-Wide)
- **Dual-Arc Gemini Gauge**: Mounted after the top-left navigation cluster (falling back to the right cluster if absent), displaying upper `5h` and lower `Weekly` arcs that expand radially on hover with per-arc tooltips.
- **`Quota` Tab**: Pinned account header with vector plan badge (`Free`, `Plus`, `Pro`, `Team`, `Ultra 5x`/`20x`), `Updated HH:MM`, manual `↻` refresh, per-pool limits/countdowns, and local cycle tokens + `~$USD` since last reset.
- **`Usage` Tab**: `7 Days` / `30 Days` / `All` selector, `Tokens` / `Est. Cost` / `Daily Avg` / `Per Chat` / `Daily Time` summary, interactive 30-day `Token Activity` heatmap filter, `Model Breakdown`, and `Top 3 Sessions`.

---

## Installation & Restore

### Requirements
- **OS**: macOS or Linux (Desktop UI only; Windows is unsupported)
- **Host**: Antigravity 2.0 Desktop (verified against `v2.35.2`)
- **Runtime**: Node.js `>= 22.13.0`

### 1. Check Host Compatibility (Optional Read-Only Probe)

```bash
npm run hud:check-compat
```

Verifies the target `app.asar` load anchor (`loadHubWindowUrl`) and probes the installed `language_server` binary against all `HOST_DOM_CONTRACTS`.

### 2. Install

- **macOS** (targets `/Applications/Antigravity.app/Contents/Resources/app.asar` by default):
  ```bash
  npm run hud:install
  ```
- **Linux — user-writable directory** (e.g., official tarball):
  ```bash
  node scripts/install.js --target "/path/to/antigravity"
  ```
  *(Subsequent installs remember the resolved path in `installation.json`, so `npm run hud:install` works directly.)*
- **Linux — system-wide package** (`/opt/antigravity`, `/usr/lib/antigravity`):
  Because `sudo` does not inherit user-space `fnm`/`nvm` `PATH` shims, pass the resolved `node` executable:
  ```bash
  sudo "$(command -v node)" scripts/install.js
  # Or specify --target "/opt/antigravity" explicitly
  ```

After installation finishes, **manually quit and reopen Antigravity** (`Cmd+Q` on macOS, or close all windows and exit on Linux). Do not force-kill Antigravity from inside an active agent session.

<details>
<summary><strong>Installer Flags, Environment Variables &amp; Code Signing Notes</strong></summary>

- `--target <path>`: Specify `.app`, install directory, or `app.asar` explicitly.
- `--state-dir <dir>`: Override telemetry & backup directory (default: `~/Library/Application Support/agy-pitot/` on macOS, `$XDG_DATA_HOME/agy-pitot/` or `~/.local/share/agy-pitot/` on Linux).
- `--clean-source <path>`: Supply an unmodified official `app.asar` if migrating a previously patched target.
- `ANTIGRAVITY_APP_DATA_DIR=<dir>`: Override the host SQLite data root (defaults to `~/.gemini/antigravity`).
- **Signing & OS package checks**: Patching `app.asar` invalidates macOS code signatures and Linux package checksums (`rpm -V`, `pacman -Qkk`, `debsums`) until restored. Re-run install after upstream Antigravity updates overwrite `app.asar`.

</details>

### 3. Lossless Restore

```bash
npm run hud:restore
# For root-owned Linux system directories:
sudo "$(command -v node)" scripts/restore.js
```

Supports `--dry-run` (verifies manifest and SHA-256 backup integrity without touching `app.asar`) and `--force` (restores even if `app.asar` changed upstream without `agy-pitot` markers). Restart Antigravity afterward to run the unmodified original bundle.

---

## Development & Project Layout

| Command | Purpose |
| --- | --- |
| `npm test` | Run all unit, integration, security, CSS hygiene, and bundle budget gates |
| `npm run hud:preview` | Launch the 1:1 Antigravity loopback preview workbench on `http://127.0.0.1:4399` |
| `npm run hud:check-compat` | Probe installed Antigravity `app.asar` and `language_server` DOM contracts |
| `npm run hud:install` | Backup clean `app.asar` and inject `agy-pitot` |
| `npm run hud:restore` | Restore byte-identical original `app.asar` from verified backup |

```text
agy-pitot/
├── src/
│   ├── core/        # Pure telemetry calculation engines (pb, pricing, context, session, quota, usage)
│   ├── main/        # Read-only SQLite reader, loopback RPC client, collector, Electron IPC bridge
│   └── renderer/    # Isolated Shadow DOM UI, host contracts, theme sync, and DOM observers
├── scripts/
│   ├── preview/     # Standalone 1:1 Antigravity loopback UI workbench (excluded from app.asar)
│   └── *.js         # Pure-Node ASAR packager, installer, restorer, compat checker, preview server
├── test/            # Built-in node:test unit suite & architectural fitness gates
├── docs/            # Product specification (DESIGN.md) & technical architecture (ARCHITECTURE.md)
└── assets/          # Logo vector & workbench screenshots
```

---

## Privacy & Network Boundaries

- **Outbound HTTPS**: Strictly limited to read-only daily pricing syncs (`ai.google.dev`, `platform.claude.com`, with built-in offline rates) and caching the host-reported `profilePictureUrl` avatar (falling back to local initials; no Gravatar lookup). No conversations, prompts, or telemetry leave the machine.
- **Acknowledgements**: Built with MIT-attributed conventions referenced from [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer) and informed by the telemetry engineering patterns of `agy-context-dashboard` and `agy-powertools`.
- **License**: [GPL-3.0-only](LICENSE)
