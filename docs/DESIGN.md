# `agy-pitot` Design Specification

> **Scope**: macOS & Linux, read-only telemetry and observability HUD for Antigravity 2.0 Desktop (verified baseline: `v2.40.0`).

---

## 1. Design Principles

`agy-pitot` is a **practical, restrained, low-overhead, strictly read-only** telemetry HUD.

1. **Quiet by default, informative on demand**: Persistent indicators stay compact and blend into the host UI, surfacing semantic color only as context pressure rises or subagents run.
2. **Only what you actually check**: High-frequency session metrics sit inside each chat composer; low-frequency account-wide metrics sit in the window titlebar.
3. **Honest accounting**: Host-reported exact figures and local estimates are clearly separated; unpriced models show `Unpriced` rather than guessed numbers.
4. **Low overhead**: Closed popovers stay completely silent (`display: none`, zero background animations). Heavy work (context breakdown, SQLite usage scans) runs on demand with incremental caching.

---

## 2. Explicit Non-Goals

- UI localization / client translation / multi-language switcher (HUD UI is pure English);
- Custom color pickers, draggable floating docks, or hover-triggered popovers;
- Network proxies, system-prompt overrides, title rewriting, or context-limit unlocking;
- Back-calculating token counts from remaining quota percentages;
- Multi-currency conversion or subscription ROI calculators (API estimates use USD only);
- Antigravity CLI (`agy`) tracking or wrappers (Desktop only);
- Blended mid-session pricing (each session is priced by its first valid model call);
- Windows support.

---

## 3. Dual-Zone Layout & Interaction

All popovers are **click-to-toggle** (dismiss via second click, `Escape`, or clicking outside), with Shadow DOM event isolation so split-pane focus never jumps unexpectedly. Globally at most one popover is open at a time. On Antigravity `v2.38+`, `agy-pitot` binds directly to the host's native **`Context and quota indicator`** switch (`Settings -> Appearance -> Advanced Settings -> Chat Layout`): keeping the native switch intact, going completely dormant when turned off, and suppressing the host's duplicate inline indicator so `agy-pitot`'s Composer + Titlebar HUD takes over cleanly when turned on.

### Area A: Chat Composer Bar (Per Open Pane · High Frequency)

Mounted inside each visible chat composer immediately **to the right of the model selector trigger** (leaving right-hand host controls untouched), supporting single-pane, 2/3/4+ split-pane layouts, opened subagent composer views (`.surface-composer-card`, prepended with a compact read-only model chip), and lightweight context/model badges on timeline `[data-testid="subagent-node"]` rows:
- Real space-budgeted responsive degradation observed via `ResizeObserver` on `.agy-composer-footer` (plus `+16px` upgrade hysteresis and model-selector clipping detection) across 5 inline tiers (`full` → `compact` → `tight` icon-only `Session` → `icons` all-icons-only) before gracefully dropping into a clean full-width slim row below `agent-input-box` (or `minimal` single Context ring when a standalone card cannot attach a fallback row);
- Popovers (`308px` wide for Context, `296px` for Session, `348px` for Subagents) render in the browser Top Layer (`popover="manual"`), lock their opening direction (`above` vs `below` near viewport top) while open to avoid live-poll flicker, left-align to triggers and clamp within the current pane's horizontal bounds (falling back to viewport clamping on narrow panes);
- Uses a bounded LRU session cache (`16` entries) with sidebar `pointerdown` prefetching to prevent tab-switch flicker, value-signature diffing to skip redundant DOM/`innerHTML` updates, adaptive polling (`2.5s` active/open, `10s` idle, `20s` unfocused), interaction-aware deferral during active IME composition or scrolling (flushing on `compositionend` / scroll settle), a themed Shadow DOM instant tooltip (`180ms` hover / `0ms` warm handoff), and a silent background quota refresh (`30s` cooldown) when steps advance or turns finish.

1. **`Context`** (always present)
   - **Persistent**: `16px` mini progress ring + context percentage (quiet neutral `<50%`, `50%–79%` orange, `≥80%` red, `≈` prefix when post-compaction estimate is pending; empty icon-only on empty sessions) with themed instant tooltip (`used / limit (pct) · Cap vs Model Max` and compaction summary when present).
   - **Popover**: `used / limit · percent` header (with `Est.` tag during pending post-compaction estimation), an Ice Blue left-right aligned compaction notice (`Compacted N×` | `Last ... → ...`), a `6px` unified multi-segment category bar (`role="meter"`) with two-way hover highlight sync in physical prompt order (`System Prompt`, `MCP Tools`, `Subagents`, `Skills`, `Plugins`, `Rules`, `Memories`, `Other`, `Built-in Tools`, `Messages`, plus `Remaining`), on-demand compact two-column hover drilldown cards per category (`Top 6` items + `+N more` closed-loop overflow sum, exact integers `<1K`, `est.` / `≈` markers for proportional section splits, and aggregated `Messages` step buckets; `Remaining` / `Cached Prompt` / `New Input` stay tooltip-free), a compact `Cached Prompt` / `New Input` split, per-role Orchestrator `Plan`/`Exec` bars on multi-model sessions, and a `30px` `Context Trend` SVG sparkline (`N calls`, or `Last 64 / Total calls` when windowed) with compaction markers when ≥3 calls exist.
2. **`Session`** (always present)
   - **Persistent**: Icon + live/average decode speed (`t/s`, falling back to total tokens when speed is unavailable; empty icon-only on empty sessions) with themed instant tooltip (`tokens · Est. cost · avg speed`).
   - **Popover**: High-cohesion 4-section hairline-separated card (`296px` wide): (1) Header with live `Running` indicator or relative last-call age (`· 2m ago`) on the left and full primary model + effort (`Gemini 4 Neon (XHigh)`) or compact multi-model chip (`Neon · Carbon` / `Neon +2` with per-model tooltip) on the right; (2) Total ledger pairing `tokens` + `Est.` USD total with `turns · steps` and a closed-loop `Main · Sub` split when subagents exist (hover for exact Main vs Subagent token/USD breakdown); (3) `Tokens & Cache` pairing session hit rate (`Hit X%`, hover for session vs last-turn hit) and live `5m` local cache warmth (`Warm M:SS` / `Cold`, ticking in-place only while open) above a `6px` stacked bar and a centered hairline-divided 3-column `Cache` / `Input` / `Output` breakdown (containerless, zero outer box) with consistent per-column hover tooltips and inline `Last X%`, `surges`/`cold`/`Write`, and `Thinking` sub-notes (`—` placeholder when absent); (4) A single 3-card performance row (`Speed` with live/avg + peak/E2E tooltip, `TTFT` with `P50` median + `Avg`, and `Active Time` combining `Model` + merged `Tools`); plus a conditional `Models` token-share section shown directly when ≥2 models were used.
3. **`Subagents`** (hidden when `0`; auto-surfaces when `totalCount > 0`)
   - **Persistent**: Icon + `running/total` (highlighted when active) or `total` (dimmed when finished) with themed instant tooltip.
   - **Popover**: Clean flat clickable list of child subagents and workflow agents (`348px` wide, promoting `Running` subagents to the top in stable order) with optional Swarm role badge, top-right compaction pill (`↻ N×` + hover delta tooltip), model + effort, semantic `4px` context bar, aligned `tokens + cost` pill pair, and inline expansion matching `Session` (`Tokens & Cache` stacked bar + centered hairline-divided `Cache` / `Input` / `Output` with `Thinking` sub-note, `Speed` / `TTFT` / `Active Time` 3-card row, and optional timeline jump).

### Area B: Window Titlebar (Global Account · Low Frequency)

Mounted at the leading edge of the right-hand titlebar status/action cluster (`[◎ 88%] ⋮ Open IDE ⊞ ◨`, anchored to the persistent outer right shell with geometric visibility validation, empty-home right-end persistence, and left-nav structural fallback) as a `26px` etched micro-pill (`border-radius: 9999px`, `1px` subtle border, tactile `:active` `scale(0.94)` press, and distinct `[aria-expanded="true"]` active surface), opening downward right-aligned as a unified `388px` single-surface popover with a pinned account header and a `Quota | Usage` switcher (remembering the active tab, refreshing silently on active step growth / focus resume with a `30s` cooldown, and syncing live Google One subscription changes via `GetLoadCodeAssist({ forceRefresh: true })`):

1. **`Quota` Tab**
   - **Persistent**: Ink-at-Rest monochrome Gemini icon (preferring Antigravity's native Gemini model icon from `clientModelConfigs[].iconDetails` / `[data-testid="model-selector-icon"]` with vector spark fallback; solid `currentColor` silhouette at rest, blooming into full native brand color on `:hover` or `[aria-expanded="true"]`) framed by upper (`5h`) and lower (`Weekly`) semi-ring gauges alongside the tightest window's remaining `tabular-nums` percentage (`88%`), surfacing semantic orange (`<30%`) or red (`<15%`) only when capacity drops, with a unified single-line dual-window hover tooltip (`5h X% · Weekly Y%`).
   - **Content**: Pinned account header (avatar or initials, display name, email, and theme-adaptive vector tier pill with separate `5x`/`20x` multiplier badge when applicable), `Quota | Usage` switcher + `HH:MM` updated time + manual refresh `↻`, hairline-separated per-pool sections (`Gemini Models`, `Claude and GPT models`, etc., highlighting the active pool) with semantic `5h limit` / `Weekly limit` progress bars, single-line right-aligned reset countdowns (`Resets in ...` + boxed percent), and per-pool `Last reset` + local cycle tokens & `~$USD` usage.
2. **`Usage` Tab**
   - **Content**: Same pinned account header, `Quota | Usage` switcher + `7 Days | 30 Days | All` period control; cohesive 4-section body: (1) Scope-consistent Hero Ledger (`tokens` + `Est. Cost` USD, `chats · active days · model time`, and period/day `Hit %` with `Cache / Input / Output` hover tooltip) paired with a centered hairline-divided 3-column rhythm strip (`Today`, `Daily Avg` + `/ day` active time, `Per Chat`; containerless); (2) 30-day `Daily Activity` mini column bar chart (dimming out-of-window days in `7D`, hover for day details, click to scope Ledger, `Models`, and `Top Sessions` to a single day — >7 days ago auto-switches `7D` → `30D`); (3) `Models` (`N used`) with true share-of-total bars and aligned `share% · tokens · $USD` columns; and (4) two-line `Top Sessions` (`incl. subagents`) with model, `N sub`, and relative recency.

---

## 4. Data Sources & Accounting

- **Exact host-reported values**: Context usage, host context breakdown (`contextWindowMetadata.breakdown`, `StreamAgentStateUpdates` token groups, and `GetTokenBase`) & validated limits (with `> 1.15x` mismatch guard), compaction checkpoints (`CORTEX_STEP_TYPE_CHECKPOINT` / `chatStartMetadata.startStepIndex` / `truncationReason`) & pre/post prompt tokens, Orchestrator `Plan` / `Exec` role metadata (`CascadePlannerConfig`), turns, steps, `inputTokens` / `outputTokens` / `cacheReadTokens` / `thinkingOutputTokens`, cache hit rate (`cacheRead / (input + cacheRead)`), TTFT, anti-spike output speed (subtracting hidden buffered thinking on long-TTFT tool turns and quarantining `< 1s` / `< 30 tok` / MAD outliers), merged `modelTimeMs` + `toolTimeMs`, last-call timestamps (`chatStartMetadata.createdAt` fused with SQLite `steps` timestamps), subagent/workflow tree, quota pool fractions & reset timestamps, live account tier (`GetLoadCodeAssist` + `GetUserStatus`), and daily token totals. Custom host data directories may be supplied via `ANTIGRAVITY_APP_DATA_DIR`.
- **Estimated values**: 5-category context breakdown fallback (proportional heuristic when host breakdown is absent), post-compaction pending context estimate (`≈` / `(est.)` from completed checkpoint summary & artifact refs before the next model call), and USD API cost (built-in official rates + daily HTTPS sync from official Gemini/Claude pricing pages, cached locally; unpriced models labeled `Unpriced`).
- **Outbound HTTPS boundaries**: Strictly read-only requests limited to daily public pricing sync (`ai.google.dev`, `platform.claude.com`) and caching the host-reported `profilePictureUrl` avatar (falling back to local initials; no Gravatar lookup and no conversation or telemetry upload).
- **Visual language (`Native Frosted` + Host Theme & Typography Sync)**: Translucent backdrop blur adapting live to Antigravity's Dark, Light, `INHERIT` system mode, font selection (`Google Sans Flex` / `Inter` / `system`), and built-in theme palettes via host CSS variable and cascade inheritance (`--foreground`, `--muted-foreground`, `--card`, `--glass`, `--border`, `--primary`, `--success`, `--warning`, `--error`/`--destructive`, `--font-weight-normal`/`medium`/`semibold`/`bold`, `--app-font-scale` / `--text-xs` / `--text-sm`, `font-variation-settings`, `font-variant-ligatures`, and `-webkit-font-smoothing`) with contrast-safe Ice Blue fallbacks (`#7db8e8` dark / `#256fb3` light) and `tabular-nums` typography.
