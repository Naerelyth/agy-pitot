'use strict';

/**
 * Automated architecture, security, CSS hygiene, and host-compatibility fitness gates.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { isBuiltin } = require('node:module');

const styles = require('../src/renderer/styles');
const domAnchors = require('../src/renderer/dom-anchors');
const { RENDERER_FILES } = require('../src/main/inject-main');
const { collectAgyPitotPayload } = require('../scripts/install');
const { evaluateDomContracts, probeHostCompatibility } = require('../scripts/check-compat');
const { RENDERER_LOAD_ORDER, createPreviewServer } = require('../scripts/dev-preview');
const previewData = require('../scripts/preview/mock-data');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const MAX_MODULE_LINES = 1100;

function listRepoFiles(relDir, exts = ['.js']) {
  const absDir = path.join(PROJECT_ROOT, relDir);
  if (!fs.existsSync(absDir)) return [];
  const out = [];
  for (const ent of fs.readdirSync(absDir, { withFileTypes: true })) {
    const rel = path.posix.join(relDir, ent.name);
    if (ent.isDirectory()) {
      out.push(...listRepoFiles(rel, exts));
    } else if (exts.some((ext) => ent.name.endsWith(ext))) {
      out.push(rel);
    }
  }
  return out.sort();
}

function extractRequireSpecs(source) {
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const specs = [];
  const re = /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(stripped)) !== null) {
    specs.push(m[1]);
  }
  return specs;
}

function resolveInternalJs(fromRel, spec) {
  const fromDir = path.dirname(path.join(PROJECT_ROOT, fromRel));
  const cand = path.resolve(fromDir, spec.endsWith('.js') ? spec : `${spec}.js`);
  return path.relative(PROJECT_ROOT, cand).split(path.sep).join('/');
}

test('gates: zero third-party runtime dependencies and strict core / main / renderer acyclic DAG', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies, undefined, 'package.json must have zero runtime dependencies');
  assert.equal(pkg.optionalDependencies, undefined);
  assert.equal(pkg.peerDependencies, undefined);

  const codeFiles = [...listRepoFiles('src'), ...listRepoFiles('scripts')];
  const graph = new Map();

  for (const rel of codeFiles) {
    const src = fs.readFileSync(path.join(PROJECT_ROOT, rel), 'utf8');
    const specs = extractRequireSpecs(src);
    const edges = [];

    for (const spec of specs) {
      if (
        (rel === 'src/main/inject-main.js' && (spec === '../../utils' || spec === './utils')) ||
        (rel === 'src/main/rpc-client.js' && (spec === '../../authBootstrap' || spec === './authBootstrap')) ||
        (rel === 'scripts/install.js' && spec === './agy-pitot/main/inject-main')
      ) {
        // Electron host runtime lookup fallbacks or ASAR patch snippet string inside app.asar
        continue;
      }
      if (spec.startsWith('.')) {
        const targetRel = resolveInternalJs(rel, spec);
        assert.ok(
          fs.existsSync(path.join(PROJECT_ROOT, targetRel)),
          `${rel} requires missing internal module ${spec} -> ${targetRel}`
        );
        edges.push(targetRel);

        if (rel.startsWith('src/core/')) {
          assert.ok(
            targetRel.startsWith('src/core/'),
            `src/core purity violation: ${rel} must not import ${targetRel}`
          );
        }
        if (rel.startsWith('src/renderer/')) {
          assert.ok(
            targetRel.startsWith('src/renderer/'),
            `src/renderer isolation violation: ${rel} must not import ${targetRel}`
          );
        }
        if (rel.startsWith('src/main/')) {
          assert.equal(
            targetRel.startsWith('src/renderer/'),
            false,
            `src/main must not import renderer DOM module ${targetRel} directly`
          );
        }
      } else if (spec === 'electron') {
        assert.equal(
          rel,
          'src/main/inject-main.js',
          `only src/main/inject-main.js may require('electron'), found in ${rel}`
        );
      } else {
        assert.ok(
          isBuiltin(spec),
          `zero-dependency violation: ${rel} requires external package "${spec}"`
        );
        assert.equal(
          rel.startsWith('src/renderer/'),
          false,
          `renderer sandbox violation: ${rel} must not require Node builtin "${spec}"`
        );
        assert.equal(
          rel.startsWith('src/core/'),
          false,
          `core purity violation: ${rel} must stay pure JS without Node builtin "${spec}"`
        );
      }
    }
    graph.set(rel, edges);
  }

  // Verify zero circular dependencies across src/ and scripts/
  const visiting = new Set();
  const visited = new Set();
  function dfs(node, stack) {
    if (visiting.has(node)) {
      assert.fail(`Circular dependency detected: ${[...stack, node].join(' -> ')}`);
    }
    if (visited.has(node)) return;
    visiting.add(node);
    for (const next of graph.get(node) || []) {
      dfs(next, [...stack, node]);
    }
    visiting.delete(node);
    visited.add(node);
  }
  for (const node of graph.keys()) dfs(node, []);

  // Verify single-source-of-truth renderer UMD load order & module size ratchet
  assert.deepEqual(RENDERER_LOAD_ORDER, RENDERER_FILES);
  const actualRendererFiles = listRepoFiles('src/renderer').map((r) => path.posix.basename(r));
  assert.deepEqual([...RENDERER_FILES].sort(), actualRendererFiles.sort());

  const loadedRendererSet = new Set();
  for (const file of RENDERER_FILES) {
    const rel = `src/renderer/${file}`;
    for (const dep of graph.get(rel) || []) {
      const depBase = path.posix.basename(dep);
      assert.equal(
        loadedRendererSet.has(depBase),
        true,
        `UMD load order violation: ${file} requires ${depBase} before it is loaded in RENDERER_FILES`
      );
    }
    loadedRendererSet.add(file);
  }

  for (const rel of codeFiles) {
    const lineCount = fs.readFileSync(path.join(PROJECT_ROOT, rel), 'utf8').split('\n').length;
    assert.ok(
      lineCount <= MAX_MODULE_LINES,
      `module cohesion ratchet: ${rel} has ${lineCount} lines (max ${MAX_MODULE_LINES})`
    );
  }
});

test('gates: read-only host SQLite safety, single Trusted-Types innerHTML sink, and no dynamic code eval', () => {
  const sqliteReaderSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'src/main/sqlite-reader.js'), 'utf8');
  assert.match(sqliteReaderSrc, /new DatabaseSync\([^)]*readOnly:\s*true/);
  assert.doesNotMatch(
    sqliteReaderSrc,
    /\b(?:INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|DROP\s+TABLE|ALTER\s+TABLE|CREATE\s+TABLE)\b/i,
    'sqlite-reader.js must remain strictly read-only against host SQLite databases'
  );

  for (const rel of listRepoFiles('src')) {
    const src = fs.readFileSync(path.join(PROJECT_ROOT, rel), 'utf8');
    assert.doesNotMatch(src, /\beval\s*\(/, `${rel} must not use eval()`);
    assert.doesNotMatch(src, /\bnew\s+Function\s*\(/, `${rel} must not use new Function()`);

    const htmlWrites = src.match(/\.innerHTML\s*=/g) || [];
    if (rel === 'src/renderer/ui-kit.js') {
      assert.equal(htmlWrites.length, 1, 'ui-kit.js must contain the sole Trusted-Types innerHTML sink');
    } else {
      assert.equal(
        htmlWrites.length,
        0,
        `${rel} must use uiKit.setHtml() instead of direct .innerHTML assignment`
      );
    }
  }
});

test('gates: CSS hygiene (0 :has, balanced delimiters, pure ASCII), bundle budgets, and UTF-8 LF encoding', () => {
  const cssBlocks = [
    ['SHARED_CSS', styles.SHARED_CSS],
    ['COMPOSER_CSS', styles.COMPOSER_CSS],
    ['TOPBAR_CSS', styles.TOPBAR_CSS],
    ['SUBAGENT_BADGE_CSS', styles.SUBAGENT_BADGE_CSS]
  ];

  for (const [name, css] of cssBlocks) {
    assert.ok(typeof css === 'string' && css.length > 0, `${name} must be non-empty`);
    assert.equal(css.includes(':has('), false, `${name} must not use :has() selectors`);
    const openBraces = (css.match(/\{/g) || []).length;
    const closeBraces = (css.match(/\}/g) || []).length;
    assert.equal(openBraces, closeBraces, `${name} has unbalanced { } braces`);

    const strippedComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const openParens = (strippedComments.match(/\(/g) || []).length;
    const closeParens = (strippedComments.match(/\)/g) || []).length;
    assert.equal(openParens, closeParens, `${name} has unbalanced ( ) parentheses`);
    assert.equal(
      // eslint-disable-next-line no-control-regex
      /[^\x09\x0A\x20-\x7E]/.test(css),
      false,
      `${name} must contain only printable ASCII characters`
    );
  }

  // Verify ASAR packaging excludes dev-only scripts/docs/assets and stays within lightweight size budgets
  const { additions } = collectAgyPitotPayload(PROJECT_ROOT, { hostVersion: '2.0.0' });
  let rendererBytes = 0;
  let totalBytes = 0;
  for (const [entryPath, buf] of additions.entries()) {
    assert.equal(entryPath.includes('dev-preview'), false);
    assert.equal(entryPath.includes('check-compat'), false);
    assert.equal(entryPath.includes('/docs/'), false);
    assert.equal(entryPath.includes('/assets/'), false);
    totalBytes += buf.length;
    if (entryPath.startsWith('dist/agy-pitot/renderer/')) rendererBytes += buf.length;
  }
  assert.ok(rendererBytes < 360 * 1024, `renderer payload (${rendererBytes} B) exceeds 360 KB budget`);
  assert.ok(totalBytes < 650 * 1024, `total ASAR payload (${totalBytes} B) exceeds 650 KB budget`);

  // UTF-8 without BOM and LF line endings across all repo source/docs/tests
  const textFiles = [
    ...listRepoFiles('src', ['.js']),
    ...listRepoFiles('scripts', ['.js']),
    ...listRepoFiles('test', ['.js']),
    ...listRepoFiles('docs', ['.md']),
    'README.md',
    'README.zh-CN.md',
    'package.json',
    'AGENTS.md'
  ];
  for (const rel of textFiles) {
    const abs = path.join(PROJECT_ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const buf = fs.readFileSync(abs);
    if (buf.length >= 3) {
      assert.equal(
        buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf,
        false,
        `${rel} must not contain UTF-8 BOM`
      );
    }
    assert.equal(buf.includes(0x0d), false, `${rel} must use LF line endings (found CR)`);
  }
});

test('gates: host DOM contracts, check-compat evaluator, and dev-preview loopback server', async () => {
  assert.ok(Array.isArray(domAnchors.HOST_DOM_CONTRACTS) && domAnchors.HOST_DOM_CONTRACTS.length >= 6);

  // 1. Synthetic full match vs fallback vs critical failure
  const allTokens = domAnchors.HOST_DOM_CONTRACTS.flatMap((c) => c.tokens).join(' ');
  const fullEval = evaluateDomContracts(allTokens);
  assert.equal(fullEval.every((r) => r.status === 'OK'), true);

  const partialEval = evaluateDomContracts('agent-input-box model-selector-trigger sidebar-toggle');
  assert.equal(partialEval.find((r) => r.id === 'composer_root').status, 'FALLBACK');
  assert.equal(partialEval.find((r) => r.id === 'composer_model_trigger').status, 'OK');
  assert.equal(partialEval.find((r) => r.id === 'topbar_nav_anchor').status, 'FALLBACK');

  const brokenEval = evaluateDomContracts('unrelated-bundle-content');
  assert.equal(brokenEval.some((r) => r.tier === 'critical' && r.status === 'MISSING'), true);

  // If a real Antigravity installation exists on this host, verify live compatibility passes!
  const live = probeHostCompatibility();
  if (live.targetAsar && live.languageServerPath) {
    assert.equal(live.ok, true, `live host compatibility failed: ${JSON.stringify(live, null, 2)}`);
  }

  // 2. Local preview server loopback & security header checks
  const server = createPreviewServer({ projectRoot: PROJECT_ROOT });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  function requestLocal(pathname, headers = {}) {
    return new Promise((resolve, reject) => {
      const req = http.request(
        { host: '127.0.0.1', port, path: pathname, method: 'GET', headers: { Host: `127.0.0.1:${port}`, ...headers } },
        (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
        }
      );
      req.on('error', reject);
      req.end();
    });
  }

  try {
    const indexRes = await requestLocal('/');
    assert.equal(indexRes.status, 200);
    for (const marker of [
      'data-testid="app-icon-new-conversation-button"',
      'data-testid="sidebar-toggle"',
      'data-testid="sidebar-search-button"',
      'data-testid="pane-titlebar-toolbar"',
      'data-testid="titlebar-more-actions"',
      'data-testid="open-editor-single"',
      'data-testid="toggle-overview-panel"',
      'data-testid="toggle-bottom-terminal-panel"',
      'data-testid="toggle-maximize-pane"',
      'data-testid="toggle-aux-sidebar"',
      'data-testid="model-selector-trigger"',
      'data-testid="side-question-tab-content"',
      'data-testid="side-question-tab-conversation"',
      'data-testid="side-question-tab-composer"',
      'data-testid="subagent-tab-conversation"',
      'data-testid="subagent-node"',
      'id="ctl-plan"',
      'id="ctl-scenario"'
    ]) {
      assert.ok(indexRes.body.includes(marker), `expected preview HTML to include ${marker}`);
    }
    // Verify 1:1 Antigravity topbar right action order (jnd pane-titlebar-toolbar + wxd static right cluster)
    const rightOrder = [
      'data-testid="titlebar-more-actions"',
      'data-testid="open-editor-single"',
      'data-testid="toggle-overview-panel"',
      'data-testid="toggle-bottom-terminal-panel"',
      'data-testid="toggle-maximize-pane"',
      'data-testid="toggle-aux-sidebar"'
    ];
    for (let i = 1; i < rightOrder.length; i++) {
      assert.ok(
        indexRes.body.indexOf(rightOrder[i - 1]) < indexRes.body.indexOf(rightOrder[i]),
        `expected ${rightOrder[i - 1]} before ${rightOrder[i]} in topbar right cluster`
      );
    }
    assert.ok(
      indexRes.body.indexOf('host-topbar') < indexRes.body.indexOf('wb-toolbar'),
      'dev-preview must mount .host-topbar at top of viewport above .wb-toolbar'
    );
    assert.ok(String(indexRes.headers['content-security-policy']).includes("default-src 'self'"));

    const bundleRes = await requestLocal('/bundle/renderer.js');
    assert.equal(bundleRes.status, 200);
    assert.ok(bundleRes.body.includes('mountController'));

    const dataRes = await requestLocal('/preview-data.js');
    assert.equal(dataRes.status, 200);
    assert.ok(dataRes.body.includes('buildContextBreakdown'));

    const clientRes = await requestLocal('/preview.js');
    assert.equal(clientRes.status, 200);
    assert.ok(clientRes.body.includes('refreshPlanTelemetry'));

    // Verify all preview scenarios & conversation types provide complete Context breakdowns (never "Breakdown unavailable")
    for (const scenario of ['normal', 'critical', 'compacted', 'post-compact', 'orchestrator', 'btw', 'subagent', 'all-panes']) {
      for (const convId of [previewData.CONV_IDS.MAIN, previewData.CONV_IDS.BTW, previewData.CONV_IDS.SUB_VERIFIER]) {
        const ctx = previewData.buildContextBreakdown(convId, scenario);
        assert.equal(ctx.breakdownAvailable, true, `expected breakdownAvailable for ${scenario}/${convId}`);
        assert.ok(Array.isArray(ctx.categories) && ctx.categories.length >= 4);
        const catSum = ctx.categories.reduce((s, c) => s + c.tokens, 0);
        assert.equal(catSum, ctx.exactPromptTokens);
      }
    }

    // Verify all subscription plan presets generate valid Quota & Usage snapshots
    for (const plan of ['ultra20', 'ultra5', 'ultra', 'pro', 'plus', 'team', 'starter', 'free']) {
      const quota = previewData.buildQuotaSnapshot(plan);
      const usage = previewData.buildUsageReport(plan, { period: '30D' });
      assert.ok(quota.profile.planBadge);
      assert.ok(Array.isArray(quota.pools) && quota.pools.length === 2);
      assert.equal(usage.data.heatmap.length, 30);
    }

    const badHostRes = await requestLocal('/', { Host: 'evil.example.com' });
    assert.equal(badHostRes.status, 403);

    const crossSiteRes = await requestLocal('/', { 'Sec-Fetch-Site': 'cross-site' });
    assert.equal(crossSiteRes.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
