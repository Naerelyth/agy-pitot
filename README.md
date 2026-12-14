<div align="center">

<img src="assets/antigravity.svg" width="56" alt="agy-pitot logo" />

# agy-pitot

**Read-only telemetry and observability HUD for Antigravity 2.0 Desktop**

Shadow DOM dual-zone status bars · Zero runtime dependencies · Live Dark and Daylight theme sync

[**English**](README.md) · [简体中文](README.zh-CN.md) · [Design Spec](docs/DESIGN.md) · [Architecture](docs/ARCHITECTURE.md)

[Screenshots](#screenshots) · [What it measures](#what-it-measures) · [Install and restore](#install-and-restore) · [FAQ](#faq) · [Development](#development) · [License](#privacy-credits-and-license)

<p>
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Linux-475569?style=flat-square" alt="Platform: macOS | Linux" />
  <img src="https://img.shields.io/badge/Antigravity-v2.40%2B-3186ff?style=flat-square" alt="Antigravity v2.40+" />
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13.0-16a34a?style=flat-square" alt="Node.js >= 22.13.0" />
  <img src="https://img.shields.io/badge/dependencies-0-2563eb?style=flat-square" alt="Zero runtime dependencies" />
  <a href="https://github.com/Naerelyth/agy-pitot/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/Naerelyth/agy-pitot/test.yml?branch=main&style=flat-square&label=tests" alt="Tests" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-2563eb?style=flat-square" alt="GPL-3.0 License" /></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/hero-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/hero-light.png" />
  <img src="assets/screenshots/hero-dark.png" width="100%" alt="agy-pitot dual-zone HUD in Antigravity 2.0 Desktop showing Orchestrator context breakdown, a /btw side question pane, and the titlebar quota pill" />
</picture>

<sub>Rendered directly from this repository's 1:1 local host workbench (<code>npm run hud:preview</code>) using synthetic sample conversations and metrics.</sub>

</div>

> **Independent open-source project**: `agy-pitot` is not affiliated with or endorsed by Google LLC. References to "Antigravity" and "Google" describe host compatibility only.

## Screenshots

<table>
  <tr>
    <th width="50%">Context composition and hover drilldown</th>
    <th width="50%">Session ledger and cache warmth</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-context.png" width="100%" alt="Context popover with 10-category stacked meter, hover drilldown card, cache split, and sparkline trend" />
      <p>Splits prompt occupancy in physical prompt order (<code>System Prompt</code>, <code>MCP Tools</code>, <code>Skills</code>, <code>Rules</code>, <code>Messages</code>, and <code>Remaining</code>) with two-column hover drilldowns, Orchestrator <code>Plan</code>/<code>Exec</code> bars, compaction markers, and per-call trends.</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-session.png" width="100%" alt="Session popover showing Main and Subagent ledger totals, 5-minute Warm cache timer, Cache/Input/Output columns with Thinking tokens, Speed/TTFT/Active Time, and model shares" />
      <p>Pairs <code>Main</code> and <code>Sub</code> totals with a live 5-minute <code>Warm</code>/<code>Cold</code> cache countdown, a three-column <code>Cache</code> / <code>Input</code> / <code>Output</code> breakdown (including <code>Thinking</code> tokens), and <code>Speed</code>, <code>TTFT</code>, and merged <code>Active Time</code> cards.</p>
    </td>
  </tr>
  <tr>
    <th width="50%">Titlebar quota gauge and model pools</th>
    <th width="50%">Daylight theme and low-quota warnings</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-quota.png" width="100%" alt="Right-aligned 26px titlebar micro-pill gauge and Quota tab with Google AI Ultra 20x badge, Gemini and Claude/GPT pools, and cycle usage" />
      <p>Mounts a <code>26px</code> micro-pill at the leading edge of the right titlebar controls (monochrome at rest, 4-color on hover or open). Opens <code>5h</code> and <code>Weekly</code> pool reset timers, local cycle spend since last reset, and live Google One tier updates.</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-light-pro.png" width="100%" alt="Daylight theme Quota panel with orange 24% micro-pill warning arc, Google AI Pro pill, and orange 5-hour quota bar" />
      <p>Inherits Antigravity's Dark, Daylight, Sand, and accent CSS variables inside Shadow DOM. Pool bars and titlebar arcs turn orange below <code>30%</code> and red below <code>15%</code>, with zero background animation when closed.</p>
    </td>
  </tr>
  <tr>
    <th width="50%">Subagent and workflow attribution</th>
    <th width="50%">Account usage and 30-day activity</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-subagents.png" width="100%" alt="Subagents popover expanded to match Session layout with Tokens and Cache bar, Cache/Input/Output columns, and Speed/TTFT/Active Time cards" />
      <p>Lists running and completed child subagents or workflow tasks (promoting active <code>Running</code> tasks to the top). Clicking any item expands the same <code>Tokens &amp; Cache</code>, <code>Thinking</code>, and <code>Speed</code> / <code>TTFT</code> / <code>Active Time</code> layout used in <code>Session</code>, with a jump link to the timeline row.</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-usage-dark.png" width="100%" alt="Topbar Usage tab showing Hero Ledger, Today/Daily Avg/Per Chat strip, 30-day Daily Activity column chart, model share bars, and Top Sessions" />
      <p>Summarizes <code>7 Days</code>, <code>30 Days</code>, and <code>All</code> local history with period cache hit rate, <code>Today / Daily Avg / Per Chat</code> averages, a clickable 30-day column chart to filter single days, model cost shares, and <code>Top Sessions</code>.</p>
    </td>
  </tr>
</table>

### Split panes, `/btw`, and Side Panel

<p align="center">
  <img src="assets/screenshots/scene-side-panel.png" width="100%" alt="Workspace split view with the main conversation on the left and Antigravity's Overview Side Panel on the right, showing synchronized subagent context rings and model chips" />
</p>
<p>
  <strong>Overview Side Panel and timeline badges</strong>: When Antigravity's right <code>Overview</code> Side Panel is open, <code>agy-pitot</code> attaches live context rings and short model labels (<code>64.1% Neon</code>, <code>12.5% Carbon</code>) directly to <code>Subagents</code> rows in both the main transcript and the Side Panel, while keeping the <code>26px</code> quota pill anchored in the titlebar.
</p>

<table>
  <tr>
    <th width="50%"><code>/btw</code> side-question split pane</th>
    <th width="50%">Subagent split-pane composer</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/scene-btw.png" width="100%" alt="Side Question /btw split pane with its own model selector, 21.3% context ring, 124 t/s decode speed pill, and open 1M Context popover" />
      <p>Resolves each <code>/btw</code> pane's own conversation ID from the DOM so side questions track their independent <code>1M</code> context window, forked prompt cache reuse, and decode speed without bleeding metrics from the main chat.</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/scene-subagent.png" width="100%" alt="Subagent split-pane conversation showing the prepended Neon read-only model chip next to research, 21.1% context ring, 116 t/s speed pill, and compacted Context popover" />
      <p>Subagent follow-up composers omit Antigravity's native model picker, so <code>agy-pitot</code> prepends a compact read-only model chip (<code>Neon</code>) beside <code>research</code> alongside that subagent's own context ring, compaction history (<code>↻ 1x</code>), and speed.</p>
    </td>
  </tr>
</table>

## What it measures

`agy-pitot` places high-frequency per-pane telemetry next to the chat composer and low-frequency account telemetry in the window titlebar. Every popover opens on click and closes on a second click, `Escape`, or an outside click, without stealing split-pane focus.

### Chat composer bar (per open pane)

- **`Context`**: A `16px` progress ring and percentage (`<50%` neutral/green, `50%` to `79%` orange, `>=80%` red, `≈` while post-compaction estimation is pending). Clicking opens compaction counts, a 10-category bar with synchronized two-way hover and `Top 6` + overflow drilldowns, `Cached Prompt` vs. `New Input`, Orchestrator `Plan` / `Exec` meters, and a `Context Trend` sparkline.
- **`Session`**: Shows live or average decode speed (`t/s`, or total tokens before speed is available). The popover groups status (`Running` or relative age) and model effort (`Gemini 4 Neon (XHigh)`), `Main` vs. `Sub` token/USD totals, `Hit %` with a ticking 5-minute `Warm` / `Cold` timer, `Cache` / `Input` / `Output` (`Thinking`), `Speed` / `TTFT` / `Active Time`, and multi-model shares.
- **`Subagents`**: Hidden when `0`. Appears automatically as `running/total` when child subagents or workflows exist, with inline per-agent breakdowns and timeline jump links.
- **Responsive 5-tier fit**: A `ResizeObserver` with `+16px` hysteresis steps composers cleanly through `full` -> `compact` -> `tight` -> `icons` before dropping into a slim row below `agent-input-box` on narrow split panes. DOM updates pause during IME composition and active scrolling, backed by a 16-entry LRU session cache to avoid tab-switch flicker.

### Window titlebar (account-wide)

- **Micro-pill quota gauge**: Sits at the start of the right titlebar cluster (`[◎ 74%] ⋮`, staying mounted on empty home screens and falling back to the left navigation cluster if right controls are absent). Upper (`5h`) and lower (`Weekly`) arcs frame the tightest remaining percentage, with `5h X% · Weekly Y%` on hover.
- **`Quota` tab**: Pinned account header with vector plan badge (`Starter Quota`, `Plus`, `Pro`, `Gemini Code Assist`, `Ultra 5x`/`20x`), `Updated HH:MM`, manual refresh, per-pool reset timers, and local tokens + `~$USD` consumed since each pool's last reset. Calls `GetLoadCodeAssist({ forceRefresh: true })` so mid-session Google One subscription changes appear without restarting Antigravity.
- **`Usage` tab**: Switches across `7 Days`, `30 Days`, and `All` local SQLite history with an incremental cache (`usage-cache-v1.db`), pairing period totals and cache hit rate with `Today / Daily Avg / Per Chat`, a 30-day interactive bar chart, model shares, and `Top Sessions` (including child subagents).

### Exact host data vs. local estimates

| Metric | Source | Notes |
| --- | --- | --- |
| Context occupancy, limits, and 10-category breakdown | Host RPC (`contextWindowMetadata`, `StreamAgentStateUpdates`, `GetTokenBase`) | Falls back to a proportional 5-category split labeled `est.` when host breakdown metadata is absent; guards against `> 1.15x` limit mismatches. |
| Post-compaction pending context (`≈`) | Checkpoint step summary + artifact refs | Shown right after `/compact` or auto-checkpointing until the next model turn reports exact prompt tokens. |
| Tokens, cache hit rate, TTFT, and decode `t/s` | Loopback RPC fused with read-only SQLite `steps` | Subtracts buffered pre-stream thinking tokens on long-TTFT tool turns and filters `< 1s`, `< 30 tok`, and MAD outliers. |
| Quota pools, reset timers, and plan tier | `RetrieveUserQuotaSummary`, `GetUserStatus`, `GetLoadCodeAssist` | Exact remaining fractions reported by the host; never back-calculated from token counts. |
| API cost equivalent (`Est. $USD`) | Official Gemini &amp; Claude public pricing | Built-in rates + daily read-only sync; models without published rates display `Unpriced`. |

**Intentional non-goals**: `agy-pitot` is strictly read-only. It has no UI localization or host translation (HUD labels are concise English), no custom color pickers or floating docks, no network proxies, no prompt/title rewriting or context-limit overrides, no CLI status line wrapper, and no Windows support. See [docs/DESIGN.md](docs/DESIGN.md) for full product boundaries.

## Install and restore

### Requirements

- **OS**: macOS or Linux (Antigravity Desktop only; Windows is not supported)
- **Host**: Antigravity 2.0 Desktop (verified against `v2.40.0`)
- **Runtime**: Node.js `>= 22.13.0` (uses built-in `node:sqlite`; no `npm install` needed)

### Option 1: Ask Antigravity to install it

Paste this prompt into Antigravity or another local coding agent:

```text
Install agy-pitot from https://github.com/Naerelyth/agy-pitot: clone the repo, read README.md, run `npm run hud:check-compat` first, and run the matching macOS or Linux install command without force-closing Antigravity. Report the compatibility check and backup path when done, and remind me to quit and reopen Antigravity manually.
```

### Option 2: Command line

1. **Clone the repository and run the read-only compatibility check**:
   ```bash
   git clone https://github.com/Naerelyth/agy-pitot.git
   cd agy-pitot
   npm run hud:check-compat
   ```
   This verifies the `loadHubWindowUrl` anchor inside `app.asar` and checks the installed `language_server` bundle against all `HOST_DOM_CONTRACTS` without modifying any files.

2. **Apply the HUD overlay**:
   - **macOS** (defaults to `/Applications/Antigravity.app/Contents/Resources/app.asar`):
     ```bash
     npm run hud:install
     ```
   - **Linux, user-writable install** (such as an extracted tarball):
     ```bash
     node scripts/install.js --target "/path/to/antigravity"
     ```
     *(The resolved target is saved in `installation.json`, so later updates can run `npm run hud:install` directly.)*
   - **Linux, system package** (`/opt/antigravity` or `/usr/lib/antigravity`):
     `sudo` does not inherit user-space `fnm` or `nvm` `PATH` shims, so pass the resolved `node` binary explicitly:
     ```bash
     sudo "$(command -v node)" scripts/install.js
     # Or pass --target "/opt/antigravity" explicitly
     ```

3. **Restart Antigravity manually and enable the HUD switch**: Quit Antigravity (`Cmd+Q` on macOS, or close all windows and exit on Linux) and reopen it (do not force-kill the running app from inside an active agent session). On Antigravity `v2.38+`, turn on **Settings → Appearance → Advanced Settings → Context and quota indicator** — `agy-pitot` replaces the built-in indicator and takes over when that toggle is enabled.

<details>
<summary><strong>Installer flags, environment variables, and OS signature notes</strong></summary>

- `--target <path>`: Point explicitly to `.app`, an install root directory, or `app.asar`.
- `--state-dir <dir>`: Override the backup and cache directory (defaults to `~/Library/Application Support/agy-pitot/` on macOS, and `$XDG_DATA_HOME/agy-pitot/` or `~/.local/share/agy-pitot/` on Linux).
- `--clean-source <path>`: Provide an unmodified official `app.asar` when migrating a target modified by another tool.
- `ANTIGRAVITY_APP_DATA_DIR=<dir>`: Override the host SQLite data root (defaults to `~/.gemini/antigravity`).
- **Code signing and package verification**: Patching `app.asar` invalidates the macOS bundle signature and triggers file-checksum notices in Linux package managers (`rpm -V`, `pacman -Qkk`, `debsums`) until restored.

</details>

### Lossless restore

```bash
npm run hud:restore
# For root-owned Linux system installs:
sudo "$(command -v node)" scripts/restore.js
```

Pass `--dry-run` to verify the manifest and SHA-256 backup without touching `app.asar`, or `--force` to restore even if `app.asar` changed upstream. Quit and reopen Antigravity afterward to run the unmodified original archive.

## FAQ

<details>
<summary><strong>What happens when Antigravity updates?</strong></summary>

Upstream updates replace `app.asar` with a fresh stock bundle. Run `npm run hud:check-compat` and `npm run hud:install` again (with `sudo "$(command -v node)" scripts/install.js` on root-owned Linux installs), then restart Antigravity. The installer detects the new clean `app.asar`, refreshes its SHA-256 backup for the new host version, and reapplies the overlay.

</details>

<details>
<summary><strong>Why does a conversation show <code>≈</code>, <code>Est.</code>, or <code>Unpriced</code>?</strong></summary>

Right after context compaction completes, the host has not made its next model call yet, so `Context` prefixes the checkpoint estimate with `≈` (`Est.`) until the next turn reports exact prompt tokens. In `Session`, `Quota`, and `Usage`, USD figures represent public API list-price equivalents (`Est.`), and models without published official rates show `Unpriced` instead of fabricated numbers.

</details>

<details>
<summary><strong>Why is <code>t/s</code> absent on a new conversation, or different from wall-clock turn time?</strong></summary>

New conversations hide `t/s` until the first model response completes so stale throughput from an earlier chat never carries over. Once responses arrive, `agy-pitot` measures pure output streaming speed rather than wall-clock tool wait: it subtracts hidden pre-stream thinking tokens on long-TTFT tool turns and filters `< 1s`, `< 30 tok`, and MAD statistical spikes. Hover `Speed` in `Session` to compare live, average, peak, and end-to-end (`E2E`) rates.

</details>

## Development

Zero runtime or build dependencies are required; the test suite uses Node's built-in `node:test` runner and enforces module-layering, read-only SQLite, pure-ASCII CSS, and `< 360 KB` / `< 650 KB` bundle gates (`test/gates.test.js`).

| Command | Purpose |
| --- | --- |
| `npm test` | Run unit tests, security invariants, CSS checks, and bundle size gates |
| `npm run hud:preview` | Start the 1:1 local Antigravity preview workbench at `http://127.0.0.1:4399` |
| `npm run hud:check-compat` | Probe installed `app.asar` and `language_server` DOM contracts (read-only) |
| `npm run hud:install` | Verify clean `app.asar` backup and inject the `agy-pitot` overlay |
| `npm run hud:restore` | Restore the byte-identical original `app.asar` from verified SHA-256 backup |

```text
agy-pitot/
├── src/
│   ├── core/        # Pure JS decoders and calculators (pb, pricing, context, session, quota, usage)
│   ├── main/        # Read-only SQLite reader, loopback RPC client, collector, Electron IPC bridge
│   └── renderer/    # Shadow DOM UI, host DOM contracts, theme inheritance, and resize observers
├── scripts/
│   ├── preview/     # 1:1 local Antigravity workbench and synthetic fixtures (excluded from app.asar)
│   └── *.js         # Pure-Node ASAR reader/writer, installer, restorer, compat probe, preview server
├── test/            # node:test unit suite and architectural gates
├── docs/            # Product spec (DESIGN.md) and technical architecture (ARCHITECTURE.md)
└── assets/          # Logo SVG and @2x workbench screenshots
```

## Privacy, credits, and license

- **Filesystem and network boundaries**: Antigravity SQLite files are opened strictly with `readOnly: true`, and nothing is ever written inside `~/.gemini/antigravity/`. All backups and caches live under `agy-pitot`'s own state directory. Loopback IPC and RPC handlers reject non-local origins (`127.0.0.1` only), and outbound HTTPS is restricted by `src/main/net-guard.js` to daily read-only pricing fetches (`ai.google.dev`, `platform.claude.com`) and caching the host-supplied `profilePictureUrl` avatar. No prompts, conversations, credentials, or usage telemetry leave your machine.
- **Acknowledgements**: Anchor discovery, ASAR header framing, and quota/pricing conventions preserve MIT-attributed patterns referenced from [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer) (MIT License). Telemetry design also draws on engineering ideas from [agy-context-dashboard](https://github.com/wycocoyu/agy-context-dashboard) and [agy-powertools](https://github.com/WhiteBr1ck/agy-powertools).
- **License**: Copyright (C) 2026 `agy-pitot` contributors. Released under the **[GNU General Public License v3.0 (`GPL-3.0-only`)](LICENSE)**. Any modified versions or redistributed builds must disclose complete corresponding source code under `GPL-3.0` and retain upstream copyright and MIT attribution notices.
