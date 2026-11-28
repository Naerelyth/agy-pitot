'use strict';

/**
 * Safe backup + overlay installer for agy-pitot into Antigravity 2.0 app.asar.
 *
 * MIT Attribution: The unique `loadHubWindowUrl` window-load anchor regex and
 * post-pack ASAR audit approach reference `antigravity-context-viewer`
 * (Copyright (c) 2026 Antigravity Context Viewer Contributors, MIT License).
 */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const asarLib = require('./asar-lib');
const { PRELOAD_BRIDGE_SNIPPET } = require('../src/main/inject-main');
const {
  getDefaultStateDir,
  getDefaultTargetAsar,
  resolveSudoUserInfo,
  normalizeTargetAsarPath,
  discoverLinuxTargetAsar,
  isPathInsideDir
} = require('../src/main/paths');

const DEFAULT_TARGET_ASAR = getDefaultTargetAsar();
const DEFAULT_STATE_DIR = getDefaultStateDir();
const PROJECT_ROOT = path.resolve(__dirname, '..');

const UTILS_START = '// [AGY-PITOT:UTILS:START]';
const UTILS_END = '// [AGY-PITOT:UTILS:END]';
const PRELOAD_START = '// [AGY-PITOT:PRELOAD:START]';
const PRELOAD_END = '// [AGY-PITOT:PRELOAD:END]';

const HUB_LOAD_RE = /^[ \t]+(?:void\s+)?loadHubWindowUrl\(\s*win\s*,\s*url(?:\s*,[^)\r\n]*)?\);[ \t]*\r?$/gm;
const LEGACY_LOAD_MARKER = '    void win.loadURL(url);';

function validateJsSyntax(code, filename) {
  try {
    new vm.Script(code, { filename });
    return true;
  } catch {
    return false;
  }
}

function isCleanOfficialAsar(asarPath) {
  if (!asarPath || !fs.existsSync(asarPath)) {
    return { clean: false, version: null, reason: 'missing_file' };
  }
  try {
    const pkg = JSON.parse(asarLib.extractAsarFile(asarPath, 'package.json').toString('utf8'));
    const version = typeof pkg?.version === 'string' ? pkg.version : null;
    const utils = asarLib.extractAsarFile(asarPath, 'dist/utils.js').toString('utf8');
    let preload = '';
    try {
      preload = asarLib.extractAsarFile(asarPath, 'dist/preload.js').toString('utf8');
    } catch {}

    const entries = new Set(asarLib.listAsarFiles(asarPath).map((e) => e.path));
    if (
      entries.has('dist/meter-main.js') ||
      entries.has('dist/agy-pitot/manifest.json')
    ) {
      return { clean: false, version, reason: 'contains_injected_entries' };
    }
    const dirtyTokens = [
      UTILS_START,
      PRELOAD_START,
      'installAgyPitot',
      'installContextMeter',
      'meter-main',
      'AG-CONTEXT-METER',
      'AG-PROXY'
    ];
    for (const tok of dirtyTokens) {
      if (utils.includes(tok) || preload.includes(tok)) {
        return { clean: false, version, reason: `contains_marker:${tok}` };
      }
    }
    return { clean: true, version, reason: 'ok' };
  } catch (err) {
    return { clean: false, version: null, reason: err?.message || 'invalid_asar' };
  }
}

function findWindowLoadAnchor(utilsSource) {
  const matches = [];
  HUB_LOAD_RE.lastIndex = 0;
  let m;
  while ((m = HUB_LOAD_RE.exec(utilsSource)) !== null) {
    matches.push({ index: m.index, text: m[0] });
  }
  if (matches.length === 0) {
    let idx = utilsSource.indexOf(LEGACY_LOAD_MARKER);
    while (idx !== -1) {
      matches.push({ index: idx, text: LEGACY_LOAD_MARKER });
      idx = utilsSource.indexOf(LEGACY_LOAD_MARKER, idx + LEGACY_LOAD_MARKER.length);
    }
  }
  if (matches.length !== 1) {
    throw new Error(`Expected exactly 1 window load anchor in dist/utils.js, found ${matches.length}`);
  }
  return matches[0];
}

function patchUtilsSource(cleanUtils) {
  const anchor = findWindowLoadAnchor(cleanUtils);
  const snippet = [
    UTILS_START,
    '    try { require("./agy-pitot/main/inject-main").installAgyPitot(win); } catch (_agpErr) {}',
    UTILS_END,
    ''
  ].join('\n');
  const patched = cleanUtils.slice(0, anchor.index) + snippet + cleanUtils.slice(anchor.index);
  if (!validateJsSyntax(patched, 'dist/utils.js')) {
    throw new Error('Patched dist/utils.js failed JS syntax validation');
  }
  return patched;
}

function patchPreloadSource(cleanPreload) {
  const snippet = `\n${PRELOAD_START}\n${PRELOAD_BRIDGE_SNIPPET}\n${PRELOAD_END}\n`;
  const patched = `${cleanPreload}${snippet}`;
  if (!validateJsSyntax(patched, 'dist/preload.js')) {
    throw new Error('Patched dist/preload.js failed JS syntax validation');
  }
  return patched;
}

function collectAgyPitotPayload(projectRoot = PROJECT_ROOT, { hostVersion = null } = {}) {
  const additions = new Map();
  const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));

  for (const area of ['core', 'main', 'renderer']) {
    const dir = path.join(projectRoot, 'src', area);
    if (!fs.existsSync(dir)) throw new Error(`Missing source directory: ${dir}`);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
    for (const file of files) {
      const buf = fs.readFileSync(path.join(dir, file));
      additions.set(`dist/agy-pitot/${area}/${file}`, buf);
    }
  }

  const manifestBuf = Buffer.from(
    JSON.stringify(
      {
        name: 'agy-pitot',
        version: pkg.version || '0.1.0',
        hostVersion,
        installedAt: new Date().toISOString()
      },
      null,
      2
    ),
    'utf8'
  );
  additions.set('dist/agy-pitot/manifest.json', manifestBuf);
  return { additions, version: pkg.version || '0.1.0' };
}

function resolveCleanSourceAsar({
  targetAsar,
  targetVersion,
  stateDir,
  cleanSourcePath = null
}) {
  const plistHash = asarLib.readInfoPlistAsarHash(targetAsar);
  const verifyCandidate = (candidatePath, expectedFileSha = null, requirePlistMatch = false) => {
    if (!candidatePath || !fs.existsSync(candidatePath)) return false;
    if (expectedFileSha && asarLib.sha256File(candidatePath) !== expectedFileSha) return false;
    const check = isCleanOfficialAsar(candidatePath);
    if (!check.clean || (targetVersion && check.version !== targetVersion)) return false;
    if (requirePlistMatch && plistHash) {
      const { headerSha256 } = asarLib.readAsarHeader(candidatePath);
      if (headerSha256 !== plistHash) return false;
    }
    return true;
  };

  if (cleanSourcePath) {
    const resolved = path.resolve(cleanSourcePath);
    if (!verifyCandidate(resolved, null, false)) {
      throw new Error(`Specified clean source ASAR is invalid or dirty: ${resolved}`);
    }
    return resolved;
  }

  const manifestPath = path.join(stateDir, 'installation.json');
  if (fs.existsSync(manifestPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (verifyCandidate(prev?.backupPath, prev?.originalSha256, false)) {
        return prev.backupPath;
      }
    } catch {}
  }

  if (verifyCandidate(targetAsar, null, true)) {
    return targetAsar;
  }

  throw new Error(
    'No clean official Antigravity app.asar source found. Pass --clean-source <path> pointing to an unmodified official archive.'
  );
}

function verifyPackedAgainstSource(sourceAsar, packedAsar, additions) {
  const srcParsed = asarLib.readAsarHeader(sourceAsar);
  const dstParsed = asarLib.readAsarHeader(packedAsar);
  const srcFiles = asarLib.collectAsarEntries(srcParsed.header);
  const dstList = asarLib.collectAsarEntries(dstParsed.header);
  const dstMap = new Map(dstList.map((e) => [e.path, e]));
  const replaced = new Set(['dist/utils.js', 'dist/preload.js']);

  if (dstMap.has('dist/meter-main.js')) {
    throw new Error('Unexpected leftover dist/meter-main.js in packed ASAR');
  }

  let srcFd = null;
  let dstFd = null;
  const chunkBuf = Buffer.allocUnsafe(1024 * 1024);
  try {
    srcFd = fs.openSync(sourceAsar, 'r');
    dstFd = fs.openSync(packedAsar, 'r');
    for (const s of srcFiles) {
      const d = dstMap.get(s.path);
      if (!d) throw new Error(`Missing original file in packed ASAR: ${s.path}`);
      if (s.unpacked !== d.unpacked) throw new Error(`Unpacked flag changed: ${s.path}`);
      if (s.executable !== d.executable) throw new Error(`Executable flag changed: ${s.path}`);
      if (s.link !== d.link) throw new Error(`Symlink target changed: ${s.path}`);
      if (!s.unpacked && !s.link && !replaced.has(s.path)) {
        if (s.size !== d.size) throw new Error(`Unexpected size change in ${s.path}`);
        const sHash = asarLib.sha256FdSlice(srcFd, srcParsed.baseOffset + s.offset, s.size, chunkBuf);
        const dHash = asarLib.sha256FdSlice(dstFd, dstParsed.baseOffset + d.offset, d.size, chunkBuf);
        if (sHash !== dHash) throw new Error(`Unexpected content modification in ${s.path}`);
      }
    }

    for (const [rel, buf] of additions.entries()) {
      const d = dstMap.get(rel);
      if (!d) throw new Error(`Missing added file in packed ASAR: ${rel}`);
      if (d.size !== buf.length) throw new Error(`Size mismatch on added file ${rel}`);
      const dHash = asarLib.sha256FdSlice(dstFd, dstParsed.baseOffset + d.offset, d.size, chunkBuf);
      if (dHash !== asarLib.sha256Buffer(buf)) {
        throw new Error(`Checksum mismatch on added file ${rel}`);
      }
    }
  } finally {
    if (srcFd !== null) {
      try { fs.closeSync(srcFd); } catch {}
    }
    if (dstFd !== null) {
      try { fs.closeSync(dstFd); } catch {}
    }
  }

  return srcFiles.length;
}

function assertTargetWritable(targetAsar, platform = process.platform, scriptName = 'install.js') {
  const targetDir = path.dirname(targetAsar);
  try {
    fs.accessSync(targetDir, fs.constants.W_OK);
    fs.accessSync(targetAsar, fs.constants.W_OK);
  } catch (err) {
    if (err && err.code === 'EROFS') {
      throw new Error(
        `Target is on a read-only filesystem: ${targetAsar}. Extract the official Linux tarball to a user-writable directory and pass --target "<dir>".`
      );
    }
    if (err && (err.code === 'EACCES' || err.code === 'EPERM')) {
      if (platform === 'linux') {
        throw new Error(
          `No write permission for ${targetAsar}. For system-wide / package-manager installs, run: sudo "$(command -v node)" scripts/${scriptName} --target "${targetAsar}" (or use an extracted official tarball in a user-writable directory).`
        );
      }
      throw new Error(
        `No write permission for ${targetAsar}. Check write access to the Antigravity bundle (avoid running with sudo on macOS).`
      );
    }
    throw err;
  }
}

function ensureDirForOwner(dirPath, sudoOwner) {
  if (!sudoOwner || !isPathInsideDir(dirPath, sudoOwner.homeDir)) {
    fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
    return;
  }
  const homeResolved = path.resolve(sudoOwner.homeDir);
  const toCreate = [];
  let cur = path.resolve(dirPath);
  while (cur !== homeResolved && isPathInsideDir(cur, homeResolved)) {
    if (!fs.existsSync(cur)) {
      toCreate.push(cur);
    }
    cur = path.dirname(cur);
  }
  fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  for (let i = toCreate.length - 1; i >= 0; i--) {
    try {
      fs.chownSync(toCreate[i], sudoOwner.uid, sudoOwner.gid);
    } catch {}
  }
  try {
    fs.chownSync(dirPath, sudoOwner.uid, sudoOwner.gid);
  } catch {}
}

function chownIfInsideSudoHome(filePath, sudoOwner) {
  if (!sudoOwner || !filePath || !isPathInsideDir(filePath, sudoOwner.homeDir)) return;
  try {
    fs.chownSync(filePath, sudoOwner.uid, sudoOwner.gid);
  } catch {}
}

function install(options = {}) {
  const platform = options.platform || process.platform;
  const sudoOwner = options.sudoInfo !== undefined ? options.sudoInfo : resolveSudoUserInfo({ platform });
  const stateDir = path.resolve(options.stateDir || getDefaultStateDir({ platform, sudoInfo: sudoOwner }));
  const projectRoot = path.resolve(options.projectRoot || PROJECT_ROOT);

  let targetAsar;
  if (options.targetAsar) {
    targetAsar = normalizeTargetAsarPath(options.targetAsar, { platform });
  } else if (platform === 'linux') {
    const discovered = discoverLinuxTargetAsar({ stateDir, sudoInfo: sudoOwner });
    if (!discovered) {
      throw new Error(
        'Target app.asar not found. On Linux, pass --target "<path-to-antigravity-dir-or-app.asar>" (for example, your extracted official tarball directory or /opt/antigravity/resources/app.asar).'
      );
    }
    targetAsar = discovered;
  } else {
    targetAsar = path.resolve(DEFAULT_TARGET_ASAR);
  }

  if (!fs.existsSync(targetAsar)) {
    throw new Error(`Target app.asar not found: ${targetAsar}`);
  }
  assertTargetWritable(targetAsar, platform, 'install.js');

  const cleanSourcePath = options.cleanSourcePath
    ? normalizeTargetAsarPath(options.cleanSourcePath, { platform })
    : null;

  const targetPkg = JSON.parse(asarLib.extractAsarFile(targetAsar, 'package.json').toString('utf8'));
  const hostVersion = typeof targetPkg?.version === 'string' ? targetPkg.version : 'unknown';

  const sourceAsar = resolveCleanSourceAsar({
    targetAsar,
    targetVersion: hostVersion,
    stateDir,
    cleanSourcePath
  });

  // Ensure independent verified backup under agy-pitot's own stateDir
  const backupDir = path.join(stateDir, 'backups');
  ensureDirForOwner(stateDir, sudoOwner);
  ensureDirForOwner(backupDir, sudoOwner);
  const backupPath = path.join(backupDir, `app-${hostVersion}-original.asar`);
  const sourceSha256 = asarLib.sha256File(sourceAsar);
  const { headerSha256: originalHeaderSha256 } = asarLib.readAsarHeader(sourceAsar);

  if (!fs.existsSync(backupPath) || asarLib.sha256File(backupPath) !== sourceSha256) {
    asarLib.atomicReplaceFile(sourceAsar, backupPath, sourceSha256);
    chownIfInsideSudoHome(backupPath, sudoOwner);
  }

  const cleanUtils = asarLib.extractAsarFile(backupPath, 'dist/utils.js').toString('utf8');
  let cleanPreload = '';
  try {
    cleanPreload = asarLib.extractAsarFile(backupPath, 'dist/preload.js').toString('utf8');
  } catch {
    cleanPreload = '';
  }

  const patchedUtils = patchUtilsSource(cleanUtils);
  const patchedPreload = patchPreloadSource(cleanPreload);
  const replacements = new Map([
    ['dist/utils.js', Buffer.from(patchedUtils, 'utf8')],
    ['dist/preload.js', Buffer.from(patchedPreload, 'utf8')]
  ]);

  const { additions, version } = collectAgyPitotPayload(projectRoot, { hostVersion });
  const stagingAsar = path.join(stateDir, `staging-${process.pid}-${Date.now()}.asar`);
  const manifestTmp = path.join(stateDir, `installation.tmp-${process.pid}.json`);

  try {
    const packRes = asarLib.repackAsarWithOverlay(backupPath, stagingAsar, { replacements, additions });
    const originalFilesVerified = verifyPackedAgainstSource(backupPath, stagingAsar, additions);
    const finalSha256 = asarLib.atomicReplaceFile(stagingAsar, targetAsar, packRes.fileSha256);

    const manifest = {
      name: 'agy-pitot',
      version,
      hostVersion,
      targetAsar,
      backupPath,
      originalSha256: sourceSha256,
      originalHeaderSha256,
      patchedSha256: finalSha256,
      patchedHeaderSha256: packRes.headerSha256,
      originalFilesVerified,
      modifiedFiles: ['dist/utils.js', 'dist/preload.js'],
      addedFiles: Array.from(additions.keys()),
      installedAt: new Date().toISOString()
    };

    const manifestPath = path.join(stateDir, 'installation.json');
    fs.writeFileSync(manifestTmp, JSON.stringify(manifest, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(manifestTmp, manifestPath);
    try {
      fs.chmodSync(manifestPath, 0o600);
    } catch {}
    chownIfInsideSudoHome(manifestPath, sudoOwner);
    chownIfInsideSudoHome(backupDir, sudoOwner);
    chownIfInsideSudoHome(stateDir, sudoOwner);

    return { ok: true, ...manifest };
  } finally {
    for (const tmpFile of [stagingAsar, manifestTmp]) {
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      } catch {}
    }
  }
}

function parseCliArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--target' && argv[i + 1]) opts.targetAsar = argv[++i];
    else if (argv[i] === '--state-dir' && argv[i + 1]) opts.stateDir = argv[++i];
    else if (argv[i] === '--clean-source' && argv[i + 1]) opts.cleanSourcePath = argv[++i];
    else if (argv[i] === '--dry-run') opts.dryRun = true;
    else if (argv[i] === '--force') opts.force = true;
  }
  return opts;
}

if (require.main === module) {
  try {
    const res = install(parseCliArgs(process.argv.slice(2)));
    console.log(
      JSON.stringify(
        {
          ok: res.ok,
          hostVersion: res.hostVersion,
          targetAsar: res.targetAsar,
          backupPath: res.backupPath,
          originalSha256: res.originalSha256,
          patchedSha256: res.patchedSha256,
          originalFilesVerified: res.originalFilesVerified,
          addedFilesCount: res.addedFiles.length
        },
        null,
        2
      )
    );
  } catch (err) {
    console.error(`[agy-pitot install] ${err.message}`);
    process.exit(1);
  }
}

module.exports = {
  DEFAULT_TARGET_ASAR,
  DEFAULT_STATE_DIR,
  UTILS_START,
  UTILS_END,
  PRELOAD_START,
  PRELOAD_END,
  parseCliArgs,
  assertTargetWritable,
  isCleanOfficialAsar,
  findWindowLoadAnchor,
  patchUtilsSource,
  patchPreloadSource,
  collectAgyPitotPayload,
  resolveCleanSourceAsar,
  verifyPackedAgainstSource,
  install
};
