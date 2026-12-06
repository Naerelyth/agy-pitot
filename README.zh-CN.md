<div align="center">

<img src="assets/antigravity.svg" width="56" alt="agy-pitot logo" />

# agy-pitot

**面向 Antigravity 2.0 Desktop 的只读轻量可观测性 HUD**

Shadow DOM 双区状态栏 · 零第三方运行时依赖 · 自动跟随宿主深浅主题与字体

[English](README.md) · [**简体中文**](README.zh-CN.md) · [设计规范](docs/DESIGN.md) · [架构说明](docs/ARCHITECTURE.md)

[界面预览](#界面预览) · [监控范围](#监控范围与设计边界) · [安装与还原](#安装与无损还原) · [常见问题](#常见问题) · [开发与目录](#开发与目录结构) · [开源协议](#隐私边界致谢与开源协议)

<p>
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Linux-475569?style=flat-square" alt="支持平台: macOS | Linux" />
  <img src="https://img.shields.io/badge/Antigravity-v2.38%2B-3186ff?style=flat-square" alt="Antigravity v2.38+" />
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13.0-16a34a?style=flat-square" alt="Node.js >= 22.13.0" />
  <img src="https://img.shields.io/badge/dependencies-0-2563eb?style=flat-square" alt="零第三方运行时依赖" />
  <a href="https://github.com/Naerelyth/agy-pitot/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/Naerelyth/agy-pitot/test.yml?branch=main&style=flat-square&label=tests" alt="测试状态" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-2563eb?style=flat-square" alt="GPL-3.0 开源协议" /></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/hero-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/hero-light.png" />
  <img src="assets/screenshots/hero-dark.png" width="100%" alt="agy-pitot 在 Antigravity 2.0 桌面端的双区遥测界面：Orchestrator 上下文拆分、/btw 旁路提问分栏与顶栏右侧额度胶囊" />
</picture>

<sub>以上界面由仓库内置的 1:1 本地宿主预览台（<code>npm run hud:preview</code>）直接渲染导出，对话文本与统计数值均为演示样本。</sub>

</div>

> **非官方社区项目说明**：`agy-pitot` 是独立的开源社区工程，与 Google LLC 无隶属或官方背书关系；文中提及的“Antigravity”与“Google”仅用于说明兼容环境。

## 界面预览

<table>
  <tr>
    <th width="50%">10 分类上下文构成与悬停下钻</th>
    <th width="50%">Session 账单、缓存保温与速率</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-context.png" width="100%" alt="Context 弹窗：10 分类占比条、两栏悬停下钻卡、缓存/新输入拆分与趋势折线" />
      <p>按实际 Prompt 注入顺序拆分 <code>System Prompt</code>、<code>MCP Tools</code>、<code>Skills</code>、<code>Rules</code>、<code>Messages</code> 与剩余容量，支持分类悬停明细、Orchestrator <code>Plan</code>/<code>Exec</code> 双进度条、压缩节点标记与单次调用趋势图。</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-session.png" width="100%" alt="Session 弹窗：Main/Sub 用量对账、5 分钟 Warm 缓存倒计时、Cache/Input/Output 三列明细（含 Thinking）、Speed/TTFT/Active Time 与多模型占比" />
      <p>头部展示运行状态与模型推理档位，分开统计 <code>Main</code> 与 <code>Sub</code> 用量及参考费用；下方汇总缓存命中率、5 分钟本地 <code>Warm/Cold</code> 保温倒计时、<code>Cache / Input / Output</code>（含 <code>Thinking</code>）以及 <code>Speed / TTFT / Active Time</code>。</p>
    </td>
  </tr>
  <tr>
    <th width="50%">顶栏微胶囊仪表与多模型池余量</th>
    <th width="50%">浅色主题跟随与低额度提醒</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-quota.png" width="100%" alt="顶栏右侧 26px 微胶囊仪表与 Quota 标签页：Google AI Ultra 20x 徽章、多模型池倒计时与本轮重置后消耗" />
      <p>挂载在顶栏右侧操作区起点的 <code>26px</code> 微胶囊（平时保持单色，悬停或展开时变为四色星标），面板内展示各模型池 <code>5h</code> 与周限额重置倒计时、本周期本地消耗，并支持会话期间同步 Google One 订阅变更。</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-light-pro.png" width="100%" alt="浅色主题下的 Quota 面板：24% 橙色预警微胶囊、Google AI Pro 徽章与 5h 橙色进度条" />
      <p>通过 Shadow DOM 继承 Antigravity 深色、浅色、暖砂色及强调色 CSS 变量；剩余额度低于 <code>30%</code> 和 <code>15%</code> 时，顶栏半弧与池进度条分别变为橙色和红色，收起后不保留任何后台动画。</p>
    </td>
  </tr>
  <tr>
    <th width="50%">子代理与工作流消耗归因</th>
    <th width="50%">账户历史用量与 30 天柱状筛选</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-subagents.png" width="100%" alt="Subagents 弹窗：展开子代理后展示与 Session 一致的 Tokens &amp; Cache 比例条、Cache/Input/Output 与 Speed/TTFT/Active Time" />
      <p>列出运行中与已完成的子代理和工作流任务（运行中的任务自动置顶）；点击任一条目可就地展开与 <code>Session</code> 相同结构的缓存、<code>Thinking</code> 用量及速率/首字耗时卡片，并可跳转至主对话对应的任务节点。</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-usage-dark.png" width="100%" alt="顶栏 Usage 标签页：总账与命中率、Today/Daily Avg/Per Chat 三列均值、30 天柱状图、Models 真实占比与 Top Sessions" />
      <p>支持 <code>7 Days / 30 Days / All</code> 周期切换，汇总总 Token、参考费用、缓存命中率与 <code>Today / Daily Avg / Per Chat</code> 日均节奏；点击 30 天柱状图中的某一天即可单独筛选当天的模型占比和热门会话。</p>
    </td>
  </tr>
</table>

### 分屏、`/btw` 旁路提问与侧边栏场景

<p align="center">
  <img src="assets/screenshots/scene-side-panel.png" width="100%" alt="左侧主对话与右侧 Antigravity Overview 侧边栏并排展示，两处的 Subagents 列表同步挂载实时上下文环与模型标签" />
</p>
<p>
  <strong>Overview 右侧边栏与时间线徽章</strong>：展开 Antigravity 右侧 <code>Overview</code> 面板时，<code>agy-pitot</code> 会在主对话任务树与侧边栏 <code>Subagents</code> 列表行尾同步挂载上下文占用环和简短模型名（如 <code>64.1% Neon</code>、<code>12.5% Carbon</code>），同时在窗口顶栏保留全局额度胶囊。
</p>

<table>
  <tr>
    <th width="50%"><code>/btw</code> 旁路提问分栏</th>
    <th width="50%">子代理独立输入面板</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/scene-btw.png" width="100%" alt="/btw 旁路提问右侧分栏，输入框旁带有独立的 21.3% 上下文环、124 t/s 速率胶囊，并展开 1M 容量的 Context 弹窗" />
      <p>从 DOM 作用域识别每个 <code>/btw</code> 面板自身的会话 ID，单独统计其 <code>1M</code> 上下文窗口、父会话分支缓存复用率与解码速率，不与左侧主对话混算。</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/scene-subagent.png" width="100%" alt="子代理右侧对话面板，在 research 标签旁补齐只读 Neon 模型胶囊、21.1% 上下文环、116 t/s 速率与含 1 次压缩记录的 Context 弹窗" />
      <p>原生子代理追问输入框没有模型选择器，<code>agy-pitot</code> 会在 <code>research</code> 徽章旁补上只读模型标签（<code>Neon</code>），并展示该子代理独立的上下文占用、压缩记录（<code>↻ 1x</code>）与生成速率。</p>
    </td>
  </tr>
</table>

## 监控范围与设计边界

`agy-pitot` 把高频查看的当前会话指标放在每个对话输入框旁，把低频查看的账户配额与历史账单放在窗口顶栏。所有浮窗均为点击展开，再次点击、按 `Escape` 或点击外部即可关闭，分屏下不会抢夺输入焦点。

### 对话输入栏（跟随每个可见面板）

- **`Context`**：常驻 `16px` 进度环与百分比（`<50%` 中性/绿、`50%`–`79%` 橙、`>=80%` 红；刚完成压缩尚未发起下一轮调用时带 `≈` 前缀）。展开后可查看压缩次数、10 分类占比条与悬停明细、`Cached Prompt / New Input` 拆分、Orchestrator `Plan / Exec` 双模型上下文及 `Context Trend` 折线图。
- **`Session`**：常驻实时或平均解码速率（`t/s`，尚无速率时回退显示总 Token）。展开后分四栏展示：运行状态/最近调用时间与模型推理档位、`Main · Sub` 用量与参考费用核对、`Hit %` 与 5 分钟 `Warm / Cold` 本地缓存倒计时（含 `Cache / Input / Output` 与 `Thinking` 明细）、`Speed / TTFT / Active Time` 对比，以及多模型会话的 `Models` 占比。
- **`Subagents`**：无子代理时隐藏；存在子代理或工作流任务时显示 `运行中/总数`，支持就地展开单项明细与跳转时间线节点。
- **5 档宽度自适应与防抖**：通过 `ResizeObserver`（含 `+16px` 回升迟滞）在 `full` -> `compact` -> `tight` -> `icons` 四档行内密度间切换，窄分屏放不下时自动落入 `agent-input-box` 下方的独立细栏；输入法组词（IME）与滚动期间暂停改写 DOM，配合 16 条会话 LRU 缓存避免切页闪烁。

### 窗口顶栏（全局账户级）

- **`26px` 额度微胶囊**：默认挂载在顶栏右侧操作簇前端（`[◎ 74%] ⋮`，空白首页同样保留，右侧操作簇缺失时回退至左侧导航区），上下双半弧分别对应 `5h` 与 `Weekly` 余量，数字显示更紧迫的一项，悬停提示 `5h X% · Weekly Y%`。
- **`Quota` 标签页**：固定顶部账号栏与纯矢量订阅徽章（`Starter Quota`、`Plus`、`Pro`、`Gemini Code Assist`、`Ultra 5x`/`20x`），展示更新时间、手动刷新按钮、各模型池重置倒计时及上次重置以来的本地 Token 与 `~$USD` 用量；展开或刷新时联动 `GetLoadCodeAssist({ forceRefresh: true })`，中途变更 Google One 订阅无需重启客户端即可更新。
- **`Usage` 标签页**：基于增量缓存（`usage-cache-v1.db`）聚合 `7 Days / 30 Days / All` 本地历史记录，包含总账与命中率、`Today / Daily Avg / Per Chat` 三列均值、支持单日筛选的 30 天柱状图、模型真实占比以及含子代理汇总（`N sub`）的 `Top Sessions`。

### 精确数据与本地估算边界

| 指标项 | 数据来源 | 口径说明 |
| --- | --- | --- |
| 上下文占用、上限与 10 分类构成 | 宿主 RPC（`contextWindowMetadata`、`StreamAgentStateUpdates`、`GetTokenBase`） | 宿主未返回细分结构时回退至带 `est.` 标记的 5 分类比例估算，并拦截 `> 1.15x` 的异常上限偏差。 |
| 压缩后待确认上下文（`≈`） | Checkpoint 摘要步与引用产物长度 | 在 `/compact` 或自动压缩完成后、下一轮模型调用返回真实输入 Token 前显示估算值。 |
| Token、缓存命中率、TTFT 与 `t/s` | 本机环回 RPC 融合只读 SQLite `steps` 时间戳 | 在首字等待较长的工具轮次扣除流式输出前缓冲的思考 Token，并过滤 `< 1s`、`< 30 tok` 与 MAD 离群尖峰。 |
| 模型池余量、重置时间与订阅档位 | `RetrieveUserQuotaSummary`、`GetUserStatus`、`GetLoadCodeAssist` | 直接展示宿主上报的剩余比例与重置时间戳，不从 Token 用量反推配额百分比。 |
| API 等价参考费用（`Est. $USD`） | Gemini 与 Claude 官方公开定价页 | 内置离线费率并每日只读同步公开单价；无公开单价的模型直接标为 `Unpriced`。 |

**明确不做的事项**：`agy-pitot` 保持只读和低打扰，所有 HUD 界面固定使用简洁英文，不提供宿主界面汉化、自定义调色盘或悬浮窗拖拽，不注入网络代理、提示词改写、标题改写或上下文上限解锁，不包含 CLI 状态栏包装器，也不支持 Windows。完整边界见 [docs/DESIGN.md](docs/DESIGN.md)。

## 安装与无损还原

### 环境要求

- **操作系统**：macOS 或 Linux（仅限 Antigravity 桌面客户端，不支持 Windows）
- **宿主版本**：Antigravity 2.0 Desktop（已在 `v2.38.0` 验证通过）
- **运行环境**：Node.js `>= 22.13.0`（直接使用内置 `node:sqlite`，无需执行 `npm install`）

### 方式一：交给 Antigravity 自动安装

把下面这段话直接发给 Antigravity 或其他本地编码 Agent：

```text
请帮我安装 agy-pitot（https://github.com/Naerelyth/agy-pitot）：先克隆仓库并阅读 README.zh-CN.md，执行 `npm run hud:check-compat` 完成只读兼容性预检，再按当前 macOS 或 Linux 环境执行对应安装命令。请勿强制关闭正在运行的 Antigravity；安装完成后告诉我预检结果与备份路径，并提醒我手动退出重开客户端。
```

### 方式二：命令行手动安装

1. **克隆仓库并执行只读兼容性预检**：
   ```bash
   git clone https://github.com/Naerelyth/agy-pitot.git
   cd agy-pitot
   npm run hud:check-compat
   ```
   该命令只读取目标 `app.asar` 的 `loadHubWindowUrl` 挂载锚点与 `language_server` 中的 `HOST_DOM_CONTRACTS` 选择器，不修改任何文件。

2. **写入 HUD 扩展层**：
   - **macOS**（默认目标 `/Applications/Antigravity.app/Contents/Resources/app.asar`）：
     ```bash
     npm run hud:install
     ```
   - **Linux（用户可写目录，如官方压缩包解压目录）**：
     ```bash
     node scripts/install.js --target "/path/to/antigravity"
     ```
     *（首次安装会把解析后的路径记录到 `installation.json`，后续更新直接运行 `npm run hud:install` 即可。）*
   - **Linux（系统级包目录，如 `/opt/antigravity`、`/usr/lib/antigravity`）**：
     `sudo` 默认不继承用户态 `fnm` / `nvm` 的 `PATH`，请显式传入当前 `node` 可执行文件路径：
     ```bash
     sudo "$(command -v node)" scripts/install.js
     # 或显式指定目标目录：--target "/opt/antigravity"
     ```

3. **手动重启 Antigravity 并开启内置显示开关**：完全退出客户端（macOS 按 `Cmd+Q`，Linux 关闭全部窗口并退出主进程）后重新打开，请勿在活跃对话中强杀客户端进程。在 Antigravity `v2.38+` 中，前往 **Settings → Appearance → Advanced Settings → Context and quota indicator** 打开开关，即可由 `agy-pitot` 取代内置指示器并接管显示。

<details>
<summary><strong>安装参数、环境变量与系统签名说明</strong></summary>

- `--target <path>`：显式指定 `.app`、安装根目录或 `app.asar` 文件路径。
- `--state-dir <dir>`：自定义备份与本地缓存目录（macOS 默认 `~/Library/Application Support/agy-pitot/`，Linux 默认 `$XDG_DATA_HOME/agy-pitot/` 或 `~/.local/share/agy-pitot/`）。
- `--clean-source <path>`：若目标 `app.asar` 曾被其他工具修改过，可指定一份未修改的官方 `app.asar` 作为干净基准。
- `ANTIGRAVITY_APP_DATA_DIR=<dir>`：覆盖默认的宿主 SQLite 数据根目录（默认 `~/.gemini/antigravity`）。
- **应用签名与包管理器校验**：修补 `app.asar` 会使 macOS 应用包签名失效，也会在 Linux 包管理器校验（`rpm -V`、`pacman -Qkk`、`debsums`）中提示文件变更；执行还原命令即可恢复字节级一致的原文件。

</details>

### 无损还原与卸载

```bash
npm run hud:restore
# Linux 系统级目录安装：
sudo "$(command -v node)" scripts/restore.js
```

支持 `--dry-run`（仅核对清单与备份文件的 SHA-256，不改动磁盘文件）和 `--force`（当上游更新覆盖了标记仍需强制回滚时使用）。还原后手动重启 Antigravity 即可回到未修改的官方原版。

## 常见问题

<details>
<summary><strong>Antigravity 客户端升级后需要重新安装吗？</strong></summary>

需要。客户端升级会用新版官方归档覆盖 `app.asar`。升级后在仓库目录重新运行 `npm run hud:check-compat` 与 `npm run hud:install`（Linux 系统目录使用 `sudo "$(command -v node)" scripts/install.js`），再手动重启客户端即可；安装器会自动识别新版原包并更新对应的 SHA-256 备份。

</details>

<details>
<summary><strong>为什么部分数值带有 <code>≈</code>、<code>Est.</code>，或显示 <code>Unpriced</code>？</strong></summary>

会话刚完成上下文压缩、尚未发出下一轮模型请求时，宿主还没有新的精确 Prompt 用量，`Context` 会根据压缩摘要长度显示带 `≈`（`Est.`）的临时估算，下一轮请求返回后即恢复精确值。费用数字均为按官方公开 API 牌价折算的参考值（`Est.`）；尚无公开费率的模型直接显示 `Unpriced`，不做猜测补齐。

</details>

<details>
<summary><strong>为什么新建对话不显示 <code>t/s</code>，或者数值和整轮等待时间不同？</strong></summary>

新会话在首轮模型回复完成前会隐藏速率，防止残留上一个会话的旧读数。生成速率衡量的是纯流式输出阶段的速度：遇到首字等待（TTFT）较长的工具调用轮次时，会扣除流式开始前缓冲的思考 Token，并剔除 `< 1s`、`< 30 tok` 与 MAD 统计离群值。将鼠标悬停在 `Session` 卡片的 `Speed` 上可同时对比实时、均值、峰值与端到端（`E2E`）速率。

</details>

## 开发与目录结构

项目开发与测试均无第三方依赖，使用 Node.js 内置 `node:test` 自动校验分层依赖、SQLite 只读约束、纯 ASCII 样式表以及 `< 360 KB` / `< 650 KB` 注入体积预算（`test/gates.test.js`）。

| 命令 | 说明 |
| --- | --- |
| `npm test` | 运行全部单元测试、只读安全检查、CSS 规范检查与体积预算门禁 |
| `npm run hud:preview` | 在 `http://127.0.0.1:4399` 启动 1:1 本地宿主界面预览台 |
| `npm run hud:check-compat` | 只读探测本机已安装的 `app.asar` 与 `language_server` DOM 契约 |
| `npm run hud:install` | 校验并备份原版 `app.asar`，写入 `agy-pitot` 扩展层 |
| `npm run hud:restore` | 从已校验的 SHA-256 备份无损恢复原始 `app.asar` |

```text
agy-pitot/
├── src/
│   ├── core/        # 纯 JS 解码与计算模块（protobuf、定价、上下文、会话速率、配额、历史聚合）
│   ├── main/        # 只读 SQLite 读取器、本机环回 RPC 客户端、采集调度与 Electron IPC 桥
│   └── renderer/    # Shadow DOM 组件、宿主选择器契约、主题变量继承与尺寸观察器
├── scripts/
│   ├── preview/     # 1:1 宿主界面本地预览台与演示样本数据（打包进 app.asar 时自动排除）
│   └── *.js         # 纯 Node ASAR 读写库、安装器、还原器、兼容性检查与本地预览服务
├── test/            # 基于 node:test 的单元测试与架构约束检查
├── docs/            # 产品设计规范（DESIGN.md）与技术架构文档（ARCHITECTURE.md）
└── assets/          # 矢量图标与 @2x 本地预览台渲染截图
```

## 隐私边界、致谢与开源协议

- **文件与网络边界**：`sqlite-reader.js` 固定以 `readOnly: true` 打开宿主 SQLite 数据库，绝不向 `~/.gemini/antigravity/` 写入任何文件；所有备份与缓存均隔离在 `agy-pitot` 独立状态目录内。Electron IPC 与 RPC 仅接受本机 `127.0.0.1` 请求；外网 HTTPS 请求由 `src/main/net-guard.js` 严格限制为每日只读拉取官方公开定价页（`ai.google.dev`、`platform.claude.com`，内置离线兜底费率）以及缓存宿主返回的头像链接（无头像时使用本地首字母缩写）。任何对话正文、提示词、凭据或统计数据均不会离开本机。
- **开源致谢**：窗口挂载锚点、ASAR 头部校验与部分配额/定价约定参考自 [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer)（MIT License，代码中完整保留对应署名注释），遥测交互与统计工程设计亦受益于 [agy-context-dashboard](https://github.com/wycocoyu/agy-context-dashboard) 与 [agy-powertools](https://github.com/WhiteBr1ck/agy-powertools)。
- **许可协议**：Copyright (C) 2026 `agy-pitot` contributors。本项目采用 **[GNU General Public License v3.0 (`GPL-3.0-only`)](LICENSE)** 开源发布；基于本项目修改或打包再分发的衍生版本须同样以 `GPL-3.0` 公开完整对应源代码，并保留原始版权声明与上游 MIT 署名注释。
