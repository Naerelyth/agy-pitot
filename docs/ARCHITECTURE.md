# `agy-pitot` Technical Architecture

This document is the maintainer reference for module boundaries, data pipelines, security invariants, and host compatibility tooling. For product behavior and UI design boundaries, see [DESIGN.md](./DESIGN.md).

---

## 1. Layering & Acyclic Dependency Graph

`agy-pitot` enforces a strict four-layer DAG with **zero third-party runtime dependencies**, verified automatically by `test/gates.test.js`:

```text
  src/core/      ──► Pure JavaScript math, protobuf decoding, pricing, and aggregation
      ▲              (no Node built-ins except none; zero DOM/Electron/filesystem access)
      │
  src/main/      ──► Read-only SQLite reader, loopback RPC client, caching & Electron IPC
      ▲              (only src/main/inject-main.js may import electron)
      │
  src/renderer/  ──► Browser-only UMD modules (Shadow DOM UI, theme sync, DOM observers)
                     (never imports src/core, src/main, or Node built-ins)

  scripts/       ──► Developer & OS integration CLI (ASAR patch/restore, compat probe, preview)
```

Every `.js` file under `src/` and `scripts/` is capped at `1,100` lines, and packaged renderer/total ASAR payloads are budgeted below `360 KB` / `650 KB`.

---

## 2. Module Map

### `src/core/` — Pure Calculation & Decoding
- [primitives.js](../src/core/primitives.js): Number/timestamp normalization, bounded LRU cache helpers, context limit extraction.
- [pb.js](../src/core/pb.js): Minimal wire-format protobuf decoder for SQLite `steps`, `gen_metadata`, `raw_summary`, and `swarm_metadata` blobs.
- [pricing.js](../src/core/pricing.js) & [pricing-sync.js](../src/core/pricing-sync.js): Official model pricing table, model identity/reasoning-effort normalization, and public pricing page HTML/Markdown parser.
- [context-taxonomy.js](../src/core/context-taxonomy.js), [context-drilldown.js](../src/core/context-drilldown.js), & [context.js](../src/core/context.js): 10-category prompt taxonomy (`System Prompt`, `MCP Tools`, `Subagents`, `Skills`, `Plugins`, `Rules`, `Memories`, `Other`, `Built-in Tools`, `Messages`), host breakdown priority (`contextWindowMetadata.breakdown`, `StreamAgentStateUpdates`, `GetTokenBase`), closed-loop drilldown accounting (`Top 6` + `+N more`), `> 1.15×` limit mismatch guard, and post-compaction estimation.
- [session.js](../src/core/session.js): Call normalization (`chatStartMetadata.createdAt` timestamp recovery + SQLite step fallback), hidden-thinking & MAD outlier anti-spike decode speed filtering, interval-merged `toolTimeMs`, role-aware Orchestrator compaction tracking, and subagent rollup.
- [quota.js](../src/core/quota.js): Account profile & Google One subscription parsing (`LoadCodeAssist` superseding cached `UserStatus`), `5h` / `7d` pool classification, countdown formatting, and context-window lookup.
- [usage.js](../src/core/usage.js): `7D` / `30D` / `ALL` usage aggregation, 30-day heatmap binning, per-pool cycle usage since last reset, model cost breakdown, and Top-3 root session attribution.

### `src/main/` — Read-Only Data Collection & Electron Bridge
- [paths.js](../src/main/paths.js): macOS/Linux Antigravity bundle discovery, XDG/Application Support state dir resolution, and `sudo` user ownership preservation.
- [net-guard.js](../src/main/net-guard.js) & [remote-sync.js](../src/main/remote-sync.js): Fail-closed outbound HTTPS fetcher (SSRF/private-IP/redirect/DNS-rebinding guards) for daily official pricing sync (`ai.google.dev`, `platform.claude.com`) and host avatar caching.
- [sqlite-reader.js](../src/main/sqlite-reader.js) & [usage-cache.js](../src/main/usage-cache.js): Strictly read-only (`readOnly: true`) WAL-safe SQLite readers for `conversation_summaries.db` and `conversations/*.db`, fast-path `toolIntervals` extraction, Swarm membership lookup, and slimmed `stateDir/usage-cache-v1.db` incremental persistence.
- [rpc-client.js](../src/main/rpc-client.js): Loopback-only (`127.0.0.1`) Connect-Protocol RPC & unary/streaming client (`GetUserStatus`, `GetLoadCodeAssist`, `RetrieveUserQuotaSummary`, `GetTokenBase`, `StreamAgentStateUpdates`, `GetCascadeTrajectory*`) with `authBootstrap` / `daemon/hub_*.json` / HTML CSRF token retry.
- [collector-helpers.js](../src/main/collector-helpers.js) & [collector.js](../src/main/collector.js): Orchestrates RPC + SQLite fusion, `GetLoadCodeAssist({ forceRefresh })` tier sync, debounced WAL delta flushes, and bounded LRU caches.
- [inject-main.js](../src/main/inject-main.js): Electron `BrowserWindow`/`BaseWindow` injector, loopback main-frame IPC sender verification, and UMD renderer bundle builder (`RENDERER_FILES`).

### `src/renderer/` — Shadow DOM UI & Host Integration
- [theme.js](../src/renderer/theme.js), [format.js](../src/renderer/format.js), [css-shared.js](../src/renderer/css-shared.js), [css-composer.js](../src/renderer/css-composer.js), [css-topbar.js](../src/renderer/css-topbar.js), & [styles.js](../src/renderer/styles.js): Host CSS-variable inheritance (`--foreground`, `--card`, `--glass`, `--font-weight-*`, `--app-font-scale`), Dark/Light/Accent tracking, SVG rings/dual-arc gauges, and pure-ASCII Shadow DOM stylesheets.
- [ui-kit.js](../src/renderer/ui-kit.js): Sole `Trusted Types` HTML sink (`setHtml`), Shadow DOM event isolation, Top-Layer popover stacking, unscaled anchor geometry (`getUnscaledRect`) across `:active` press transforms, and clamped single/multi-line/rich tooltips.
- [host-contracts.js](../src/renderer/host-contracts.js) & [dom-anchors.js](../src/renderer/dom-anchors.js): Versioned host DOM selectors (`check-compat` contracts), native `contextUsageIndicatorEnabled` switch gate & host duplicate suppression, pane/subagent/`/btw` URL & cascade resolution, right-shell titlebar anchor hierarchy with geometric visibility checks (split-pane outer-cluster preference, empty-home right-end persistence + left-nav fallback), and 5-tier `ResizeObserver` composer layout hysteresis.
- [composer-cards.js](../src/renderer/composer-cards.js), [composer-bar.js](../src/renderer/composer-bar.js), [topbar-bar.js](../src/renderer/topbar-bar.js), & [mount.js](../src/renderer/mount.js): Popover rendering, signature diffing, in-place cache countdown ticking, sidebar `pointerdown` prefetching, IME/scroll deferral, and adaptive polling.

### `scripts/` — Tooling & Local Preview Workbench
- [asar-lib.js](../scripts/asar-lib.js): Pure-Node ASAR archive reader, integrity header calculator, and writer.
- [install.js](../scripts/install.js) & [restore.js](../scripts/restore.js): Clean-backup verifier, `dist/utils.js` & `dist/preload.js` overlay patcher, SHA-256 manifest manager, and lossless restorer.
- [check-compat.js](../scripts/check-compat.js): Probes host `app.asar` anchor and `language_server` embedded webview assets against `HOST_DOM_CONTRACTS`.
- [dev-preview.js](../scripts/dev-preview.js) & `scripts/preview/*`: Loopback (`127.0.0.1`) 1:1 Antigravity v2.38.0 DOM/CSS replica workbench (`host-icons.js`, `host-styles.js`, `host-pane-styles.js`, `host-composer-styles.js`, `host-markup.js`, `mock-data.js`, `client.js`) covering the left project sidebar, rich tool-step & subagent transcripts, double-ring `.surface-composer`, `Overview` side panel, `/btw` & Subagent `SidePanelV2` splits, subscription tiers (`Starter Quota` through `Ultra 20x`), and sanitized sample fixtures (excluded from ASAR packaging).

---

## 3. Security & Read-Only Invariants

1. **Zero host database writes**: `sqlite-reader.js` opens Antigravity SQLite files strictly with `readOnly: true`. All `agy-pitot` state, pricing caches, avatars, usage caches, and ASAR backups reside exclusively inside `stateDir` (`~/.local/share/agy-pitot` or `~/Library/Application Support/agy-pitot`).
2. **IPC & RPC confinement**: Electron IPC handlers accept invocations only from local loopback (`127.0.0.1`) main frames; RPC requests refuse any non-loopback origin.
3. **Outbound boundary**: External HTTPS fetches are restricted by `net-guard.js` to official pricing URLs (`ai.google.dev`, `platform.claude.com`) and the host-supplied `profilePictureUrl` avatar (rejecting private IPs, redirects to disallowed schemes/hosts, and oversized responses).
4. **DOM & CSS safety**: Only `ui-kit.js` assigns `.innerHTML` (through `TrustedTypes` when enforced), CSS blocks forbid `:has()` and non-ASCII characters, and scripts disallow `eval()` / `new Function()`.
