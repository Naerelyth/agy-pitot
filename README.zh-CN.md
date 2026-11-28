<div align="center">

<img src="assets/antigravity.svg" width="56" alt="agy-pitot logo" />

# agy-pitot

**面向 Antigravity 2.0 Desktop 的只读轻量级可观测性 HUD**

Shadow DOM 隔离双区遥测面板 · 零运行时依赖 · 原生跟随深/浅色主题与字体体系

[English](README.md) · [简体中文](README.zh-CN.md) · [设计规范](docs/DESIGN.md) · [架构说明](docs/ARCHITECTURE.md)

<p>
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Linux-475569?style=flat-square" alt="支持平台: macOS | Linux" />
  <img src="https://img.shields.io/badge/Antigravity-v2.35%2B-3186ff?style=flat-square" alt="Antigravity v2.35+" />
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13.0-16a34a?style=flat-square" alt="Node.js >= 22.13.0" />
  <img src="https://img.shields.io/badge/dependencies-0-2563eb?style=flat-square" alt="零第三方运行时依赖" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-2563eb?style=flat-square" alt="GPL-3.0 开源协议" /></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/hero-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/hero-light.png" />
  <img src="assets/screenshots/hero-dark.png" width="100%" alt="agy-pitot 双区遥测面板在 Antigravity 2.0 桌面端的效果预览（Orchestrator 上下文构成、/btw 分屏与顶栏双弧额度环）" />
</picture>

<sub>以上截图直接由本仓库内置的 1:1 宿主 UI 预览台（<code>npm run hud:preview</code>）渲染导出，会话内容与数值为演示样本。</sub>

</div>

---

## 效果总览

<table>
  <tr>
    <th width="50%">10 分类上下文与悬停精细下钻</th>
    <th width="50%">4 段式 Session 账单与性能卡</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-context.png" width="100%" alt="Context 弹窗：10 分类占比条、两栏悬停下钻卡、缓存/新输入拆分与趋势折线" />
      <p>按物理 Prompt 顺序精确拆分 <code>System Prompt</code>、<code>MCP Tools</code>、<code>Skills</code>、<code>Rules</code>、<code>Messages</code> 与 <code>Remaining</code>，支持两栏闭环下钻悬浮卡、Orchestrator <code>Plan</code>/<code>Exec</code> 双轨道与压缩标记折线图。</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-session.png" width="100%" alt="4 段式 Session 弹窗：Main/Sub 一眼对账、Warm 缓存倒计时、去框三列用量、Speed/TTFT/Active Time 与 Models 占比" />
      <p>头部常驻活跃状态与完整模型/推理档位，<code>Main · Sub</code> 一眼核对总账；将 <code>Hit %</code> 与 <code>5 分钟 Warm/Cold</code> 本地保温窗口归拢至缓存区，同格对照 <code>Speed</code>、<code>TTFT</code> 与 <code>Active Time</code>，多模型自动展开底部占比列表。</p>
    </td>
  </tr>
  <tr>
    <th width="50%">子代理与工作流细粒度归因</th>
    <th width="50%">顶栏双弧额度环与多池余量</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-subagents.png" width="100%" alt="Subagents 弹窗：展开后展示 Cache/Input/Output/Thinking 四栏细分、速率与模型/工具耗时" />
      <p>实时展示运行中及已完成的子代理与工作流节点，点击内联展开 <code>Cache / Input / Output / Thinking</code> 四栏用量、速率、模型/工具耗时、压缩次数，并支持一键跳转对应时间线节点。</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-quota.png" width="100%" alt="顶栏 Quota 标签页：四色 Gemini 双弧仪表盘、Google AI Ultra 20x 徽章与多池进度条" />
      <p>四色 Gemini 图标外圈叠加 <code>5h</code> / <code>Weekly</code> 双半弧进度条（低于阈值自动切换橙/红警示），面板内置多模型池剩余额度、重置倒计时与周期内本地消耗汇总，并支持运行期实时刷新 Google One 订阅。</p>
    </td>
  </tr>
  <tr>
    <th width="50%">历史用量与 30 天热力图洞察</th>
    <th width="50%">原生浅色主题与语义预警状态</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-usage-dark.png" width="100%" alt="顶栏 Usage 标签页：2+3 Bento 关键指标、30 天热力图、按模型费用拆解与 Top 3 会话" />
      <p>支持 <code>7 Days / 30 Days / All</code> 周期切换，提供 5 格 Bento 总览、可点击按日筛选的 30 天 <code>Token Activity</code> 热力图、按模型估算美元拆解以及合并子代理消耗的 <code>Top 3 Sessions</code>。</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/card-light-pro.png" width="100%" alt="浅色主题下的 Quota 面板：Google AI Pro 徽章与 24% 橙色额度预警进度条" />
      <p>基于 Shadow DOM 继承 Antigravity 深色、浅色、系统自适应与内建强调色 CSS 变量；面板关闭时完全 <code>display: none</code> 且零后台动画，贴合原生桌面端视觉与功耗标准。</p>
    </td>
  </tr>
</table>

---

## 核心特性

- **零第三方运行时依赖**：纯 Node.js 内置能力（含原生 `node:sqlite`）与无框架 Shadow DOM 组件实现；无需执行 `npm install`，无需外置打包工具或 CLI。
- **严格只读与诚实度量边界**：只读打开宿主 SQLite 数据库（`readOnly: true`），绝不向 `~/.gemini/antigravity/` 写入任何文件；清晰区分宿主精确上报与本地估算（`≈` / `Est.` / `Unpriced`），安装前强制校验并保留原始 `app.asar` SHA-256 备份。
- **5 档空间自适应与输入法安全**：内嵌于主对话、分屏、` /btw` 旁路对话与子代理 `.surface-composer-card` 输入栏，通过 `ResizeObserver` 迟滞算法在 `full` → `compact` → `tight` → `icons` → 回退行间平滑降级；输入法组词（IME）与滚动期间推迟 DOM 调整，配合 16 条 LRU 缓存防止切会话闪烁。
- **抗尖峰速率与时间戳融合**：融合实时环回 RPC 与 SQLite `steps` 快路径时间戳及合并后的 `toolIntervals`，在长首字等待的工具调用轮次扣除缓冲思考 token，并对超短窗口及 MAD 离群突发采样做隔离降噪。
- **运行期 Google One 订阅实时同步**：结合 `GetLoadCodeAssist({ forceRefresh: true })` 与 `GetUserStatus` / `RetrieveUserQuotaSummary`，运行期间切换 Google One 订阅方案无需重启 Antigravity 即可在 `Quota` 与 `Usage` 双标签页即时生效。

---

## 功能结构

### 区域 A：对话输入区状态栏（跟随每个可见面板）
- **`Context`**：`16px` 环形水位计（`<50%` 绿/中性、`50%–79%` 橙、`≥80%` 红；压缩待估算状态带 `≈` 前缀）。弹窗展示精确 10 分类占比条、两栏下钻悬浮卡、`Cached Prompt / New Input` 拆分、Orchestrator `Plan/Exec` 双上下文及 `Context Trend` 折线图。
- **`Session`**：底部胶囊常驻实时/平均生成速率（`t/s`）。弹窗采用 4 段高内聚布局：头部状态（`Running` / 最近调用时间）与模型/推理档位；总账 `Main · Sub` 闭环拆分；`Tokens & Cache` 命中率 + `5 分钟` 本地缓存倒计时（`Warm / Cold`）+ 去框三列细节；`Speed / TTFT / Active Time` 同格对比；多模型自动展示底部 `Models` 占比。
- **`Subagents`**：无子代理时自动隐藏；存在子代理/工作流时显示 `活跃/总数` 胶囊，支持内联四栏展开与时间线定位跳转。

### 区域 B：窗口顶栏全局入口
- **双弧 Gemini 仪表盘**：默认挂载在左上角导航组末尾（缺失时自动回退至右上角动作区），上弧对应 `5h`、下弧对应 `Weekly` 剩余额度，悬浮分别展开对应窗口提示。
- **`Quota` / `Usage` 单面双标签页**：顶部固定统一账号栏（头像/首字母、名称、邮箱、纯矢量订阅徽章与独立倍率标签），内置手动刷新 `↻`、分模型池重置倒计时与周期本地消耗，以及 `7D / 30D / All` 用量热力图洞察。

---

## 安装与无损还原

### 运行环境要求
- **操作系统**：macOS 或 Linux（仅支持 Antigravity 桌面客户端，不支持 Windows）
- **宿主版本**：Antigravity 2.0 Desktop（已针对 `v2.35.2` 完成兼容性验证）
- **运行时**：Node.js `>= 22.13.0`

### 1. 宿主兼容性预检（可选，只读探测）

```bash
npm run hud:check-compat
```

自动校验宿主 `app.asar` 窗口加载锚点与 `language_server` 内嵌前端资源中的 `HOST_DOM_CONTRACTS` 选择器契约。

### 2. 安装补丁

- **macOS**（默认目标 `/Applications/Antigravity.app/Contents/Resources/app.asar`）：
  ```bash
  npm run hud:install
  ```
- **Linux — 用户可写目录**（如官方压缩包解压目录）：
  ```bash
  node scripts/install.js --target "/path/to/antigravity"
  ```
  *（首次安装后路径会记录至 `installation.json`，后续可直接使用 `npm run hud:install`。）*
- **Linux — 系统级包安装目录**（如 `/opt/antigravity`、`/usr/lib/antigravity`）：
  由于 `sudo` 默认不会继承用户态的 `fnm` / `nvm` 环境变量，建议显式传入解析后的 `node` 绝对路径：
  ```bash
  sudo "$(command -v node)" scripts/install.js
  # 或显式指定目录：--target "/opt/antigravity"
  ```

安装完成后，请**手动完全退出并重启 Antigravity**（macOS 使用 `Cmd+Q`，Linux 关闭全部窗口后退出主进程；请勿在活跃对话中强杀客户端）。

<details>
<summary><strong>常用参数、环境变量与签名校验说明</strong></summary>

- `--target <path>`：显式指定 `.app`、安装根目录或 `app.asar` 路径。
- `--state-dir <dir>`：自定义备份与状态缓存目录（默认 macOS 为 `~/Library/Application Support/agy-pitot/`，Linux 为 `$XDG_DATA_HOME/agy-pitot/` 或 `~/.local/share/agy-pitot/`）。
- `--clean-source <path>`：当目标文件此前被打过其他补丁时，指定一份纯净官方 `app.asar` 作为基底。
- `ANTIGRAVITY_APP_DATA_DIR=<dir>`：当宿主使用自定义数据目录时覆盖默认 `~/.gemini/antigravity`。
- **签名与发行版校验提示**：修改 `app.asar` 后 macOS 应用签名与 Linux 包管理器校验（`rpm -V` / `pacman -Qkk` / `debsums`）会提示文件变更，执行还原即可恢复字节级一致；若 Antigravity 版本更新覆盖了 `app.asar`，重新执行一次安装命令即可。

</details>

### 3. 无损还原 / 卸载

```bash
npm run hud:restore
# 系统级只读目录：
sudo "$(command -v node)" scripts/restore.js
```

支持 `--dry-run`（仅校验清单与 SHA-256 备份完整性，不修改文件）与 `--force`（当上游包覆盖但仍需强制回滚时使用）。还原后手动重启 Antigravity 即可恢复原生未修改状态。

---

## 开发命令与项目结构

| 命令 | 用途说明 |
| --- | --- |
| `npm test` | 运行全部单元测试、安全门禁、CSS 纯 ASCII 检查与包体积门禁 |
| `npm run hud:preview` | 启动 `http://127.0.0.1:4399` 1:1 Antigravity 本地可视化预览台 |
| `npm run hud:check-compat` | 探测本机安装的 Antigravity 版本与宿主 DOM/Binary 契约状态 |
| `npm run hud:install` | 校验备份原始 `app.asar` 并写入精简 HUD 扩展层 |
| `npm run hud:restore` | 从本地 SHA-256 备份无损还原原始 `app.asar` |

```text
agy-pitot/
├── src/
│   ├── core/        # 纯 JS 计算引擎（protobuf 解码、定价、上下文、会话速率、额度、用量聚合）
│   ├── main/        # 只读 SQLite 读取器、环回 RPC 客户端、采集调度与 Electron IPC 注入桥
│   └── renderer/    # Shadow DOM 组件、主题同步、宿主契约与分屏 DOM 观察器
├── scripts/
│   ├── preview/     # 独立隔离的 1:1 宿主 UI 本地调试预览台（打包 app.asar 时自动排除）
│   └── *.js         # 纯 Node ASAR 读写库、安装器、还原器、兼容性检查与预览服务器
├── test/            # 基于 node:test 的单元测试与架构健身函数门禁
├── docs/            # 产品设计规范（DESIGN.md）与技术架构文档（ARCHITECTURE.md）
└── assets/          # 矢量徽标与实机渲染截图
```

---

## 隐私边界与开源致谢

- **外网访问边界**：仅以只读 HTTPS 抓取公开官方模型定价页面（`ai.google.dev`、`platform.claude.com`，每日缓存且自带离线内置费率）以及缓存宿主提供的头像 URL（未提供时退回本地首字母缩略图）。不上传任何对话内容、提示词或统计数据。
- **开源致谢**：核心注入锚点、协议解析与指标口径遵循并参考 [antigravity-context-viewer](https://github.com/elviscjn-cjn/antigravity-context-viewer)（MIT License），并吸收 `agy-context-dashboard` 与 `agy-powertools` 的工程实践。
- **许可协议**：[GPL-3.0-only](LICENSE)
