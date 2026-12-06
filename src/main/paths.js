'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MACOS_DEFAULT_TARGET_ASAR = '/Applications/Antigravity.app/Contents/Resources/app.asar';
const LINUX_DEFAULT_TARGET_ASAR = '/opt/antigravity/resources/app.asar';
const MAX_WRAPPER_SCRIPT_BYTES = 8192;

function getDefaultTargetAsar(platform = process.platform) {
  return platform === 'darwin' ? MACOS_DEFAULT_TARGET_ASAR : LINUX_DEFAULT_TARGET_ASAR;
}

function isPathInsideDir(targetPath, parentDir) {
  if (!targetPath || !parentDir) return false;
  const rel = path.relative(path.resolve(parentDir), path.resolve(targetPath));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function parsePasswdHome(content, username) {
  if (!content || !username) return null;
  const prefix = `${username}:`;
  for (const line of String(content).split(/\r?\n/)) {
    if (!line.startsWith(prefix)) continue;
    const fields = line.split(':');
    const homeDir = fields[5] ? fields[5].trim() : '';
    if (homeDir && path.isAbsolute(homeDir)) {
      return homeDir;
    }
  }
  return null;
}

function resolveSudoUserInfo(options = {}) {
  const platform = options.platform || process.platform;
  const env = options.env || process.env;
  const uid =
    options.uid !== undefined
      ? options.uid
      : typeof process.getuid === 'function'
        ? process.getuid()
        : null;
  const readFileSync = options.readFileSync || fs.readFileSync;
  const execFileSync = options.execFileSync || childProcess.execFileSync;
  const allowGetent = options.allowGetent !== false;

  if (platform !== 'linux' || uid !== 0) return null;
  const sudoUser = typeof env.SUDO_USER === 'string' ? env.SUDO_USER.trim() : '';
  if (!sudoUser || sudoUser === 'root') return null;

  const rawUid = typeof env.SUDO_UID === 'string' ? env.SUDO_UID.trim() : String(env.SUDO_UID ?? '').trim();
  const rawGid = typeof env.SUDO_GID === 'string' ? env.SUDO_GID.trim() : String(env.SUDO_GID ?? '').trim();
  if (!/^\d+$/.test(rawUid) || !/^\d+$/.test(rawGid)) return null;
  const sudoUid = Number(rawUid);
  const sudoGid = Number(rawGid);
  if (!Number.isSafeInteger(sudoUid) || sudoUid < 0 || !Number.isSafeInteger(sudoGid) || sudoGid < 0) {
    return null;
  }

  let homeDir = null;
  try {
    homeDir = parsePasswdHome(readFileSync('/etc/passwd', 'utf8'), sudoUser);
  } catch {}

  if (!homeDir && allowGetent) {
    try {
      const out = execFileSync('getent', ['passwd', sudoUser], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      });
      homeDir = parsePasswdHome(out, sudoUser);
    } catch {}
  }

  if (!homeDir) {
    const envHome = typeof env.HOME === 'string' ? env.HOME.trim() : '';
    if (envHome && path.isAbsolute(envHome) && envHome !== '/root') {
      homeDir = envHome;
    }
  }

  if (!homeDir) return null;
  return {
    username: sudoUser,
    uid: sudoUid,
    gid: sudoGid,
    homeDir
  };
}

function isValidXdgForEffectiveHome(xdg, effectiveHome, resolvedSudo) {
  if (!xdg || !path.isAbsolute(xdg)) return false;
  if (!resolvedSudo) return true;
  const normXdg = path.resolve(xdg);
  const normHome = path.resolve(effectiveHome);
  return normXdg === normHome || normXdg.startsWith(normHome + path.sep);
}

function getDefaultStateDir(options = {}) {
  const platform = options.platform || process.platform;
  const env = options.env || process.env;
  const homedir = options.homedir || os.homedir();

  if (platform === 'darwin') {
    return path.join(homedir, 'Library', 'Application Support', 'agy-pitot');
  }

  const resolvedSudo =
    options.sudoInfo === undefined ? resolveSudoUserInfo({ platform, env }) : options.sudoInfo;
  const effectiveHome = resolvedSudo?.homeDir || homedir;
  const xdg = String(env.XDG_DATA_HOME || '').trim();
  if (isValidXdgForEffectiveHome(xdg, effectiveHome, resolvedSudo)) {
    return path.join(path.resolve(xdg), 'agy-pitot');
  }
  return path.join(effectiveHome, '.local', 'share', 'agy-pitot');
}

function safeIsFile(filePath, { existsSync = fs.existsSync, statSync = fs.statSync } = {}) {
  try {
    return Boolean(filePath && existsSync(filePath) && statSync(filePath).isFile());
  } catch {
    return false;
  }
}

function safeStat(targetPath, { existsSync = fs.existsSync, statSync = fs.statSync } = {}) {
  try {
    if (!targetPath || !existsSync(targetPath)) return null;
    return statSync(targetPath);
  } catch {
    return null;
  }
}

function safeRealpath(targetPath, { realpathSync = fs.realpathSync } = {}) {
  try {
    return realpathSync(targetPath);
  } catch {
    return path.resolve(targetPath);
  }
}

function extractWrapperPathCandidates(scriptText) {
  const candidates = [];
  const seen = new Set();
  const addCandidate = (raw) => {
    const cleaned = String(raw || '').trim();
    if (!cleaned || !path.isAbsolute(cleaned) || seen.has(cleaned)) return;
    if (!/\/antigravity/i.test(cleaned) && !/\/resources\/app\.asar$/i.test(cleaned)) return;
    seen.add(cleaned);
    candidates.push(cleaned);
  };

  const quotedRe = /(["'])(\/[^"'\r\n]+)\1/g;
  let m;
  while ((m = quotedRe.exec(scriptText)) !== null) {
    addCandidate(m[2]);
  }

  const unquotedRe = /(?:^|[\s=])(\/[^\s"'`|;&()<>]+)/gm;
  while ((m = unquotedRe.exec(scriptText)) !== null) {
    addCandidate(m[1]);
  }

  return candidates;
}

function resolveAsarFromExecutable(binPath, options = {}) {
  const existsSync = options.existsSync || fs.existsSync;
  const statSync = options.statSync || fs.statSync;
  const realpathSync = options.realpathSync || fs.realpathSync;
  const readFileSync = options.readFileSync || fs.readFileSync;
  const fsOps = { existsSync, statSync };

  if (!binPath) return null;
  const realPath = safeRealpath(binPath, { realpathSync });

  const directCandidates = [
    path.join(path.dirname(realPath), 'resources', 'app.asar'),
    path.join(path.dirname(realPath), '..', 'Resources', 'app.asar')
  ];
  for (const cand of directCandidates) {
    if (safeIsFile(cand, fsOps)) return path.resolve(cand);
  }

  const st = safeStat(realPath, fsOps);
  if (!st || !st.isFile() || st.size <= 0 || st.size > MAX_WRAPPER_SCRIPT_BYTES) {
    return null;
  }

  let text = '';
  try {
    text = readFileSync(realPath, 'utf8');
  } catch {
    return null;
  }
  if (!text.startsWith('#!')) return null;

  for (const cand of extractWrapperPathCandidates(text)) {
    if (/\/resources\/app\.asar$/i.test(cand)) {
      if (safeIsFile(cand, fsOps)) return path.resolve(cand);
      continue;
    }

    const candSt = safeStat(cand, fsOps);
    if (!candSt) continue;
    if (candSt.isDirectory()) {
      const inDir = path.join(cand, 'resources', 'app.asar');
      if (safeIsFile(inDir, fsOps)) return path.resolve(inDir);
    } else if (candSt.isFile()) {
      const candReal = safeRealpath(cand, { realpathSync });
      if (candReal === realPath) continue;
      const sibling = path.join(path.dirname(candReal), 'resources', 'app.asar');
      if (safeIsFile(sibling, fsOps)) return path.resolve(sibling);
    }
  }

  return null;
}

function normalizeTargetAsarPath(inputPath, options = {}) {
  if (!inputPath || typeof inputPath !== 'string') return '';
  const platform = options.platform || process.platform;
  const existsSync = options.existsSync || fs.existsSync;
  const statSync = options.statSync || fs.statSync;
  const realpathSync = options.realpathSync || fs.realpathSync;
  const readFileSync = options.readFileSync || fs.readFileSync;
  const fsOps = { existsSync, statSync };

  const resolved = path.resolve(inputPath);
  const st = safeStat(resolved, fsOps);
  if (!st) return resolved;

  if (st.isDirectory()) {
    const candidates = [
      path.join(resolved, 'resources', 'app.asar'),
      path.join(resolved, 'Contents', 'Resources', 'app.asar'),
      path.join(resolved, 'app.asar')
    ];
    for (const cand of candidates) {
      if (safeIsFile(cand, fsOps)) return cand;
    }
    return path.join(
      resolved,
      platform === 'darwin' ? path.join('Contents', 'Resources', 'app.asar') : path.join('resources', 'app.asar')
    );
  }

  if (st.isFile() && !/\.asar$/i.test(resolved)) {
    const fromExe = resolveAsarFromExecutable(resolved, {
      existsSync,
      statSync,
      realpathSync,
      readFileSync
    });
    if (fromExe) return fromExe;
  }

  return resolved;
}

function parseDesktopExecTarget(desktopContent) {
  if (!desktopContent || typeof desktopContent !== 'string') return null;

  let inDesktopEntry = false;
  let sawDesktopEntry = false;
  let fallbackExec = null;
  let entryExec = null;

  for (const rawLine of desktopContent.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      inDesktopEntry = line === '[Desktop Entry]';
      if (inDesktopEntry) sawDesktopEntry = true;
      continue;
    }
    const execMatch = line.match(/^Exec\s*=\s*(.+)$/);
    if (!execMatch) continue;
    if (inDesktopEntry) {
      entryExec = execMatch[1].trim();
      break;
    }
    if (!fallbackExec) fallbackExec = execMatch[1].trim();
  }

  let rawCmd = sawDesktopEntry ? entryExec : fallbackExec;
  if (!rawCmd) return null;

  const takeToken = (str) => {
    const s = str.trimStart();
    if (!s) return { token: '', rest: '' };
    const quote = s[0];
    if (quote === '"' || quote === "'") {
      let out = '';
      for (let i = 1; i < s.length; i++) {
        const ch = s[i];
        if (ch === '\\' && quote === '"' && i + 1 < s.length) {
          out += s[++i];
          continue;
        }
        if (ch === quote) {
          return { token: out, rest: s.slice(i + 1) };
        }
        out += ch;
      }
      return { token: out, rest: '' };
    }
    let out = '';
    let i = 0;
    for (; i < s.length; i++) {
      const ch = s[i];
      if (ch === '\\' && i + 1 < s.length) {
        out += s[++i];
        continue;
      }
      if (/\s/.test(ch)) break;
      out += ch;
    }
    return { token: out, rest: s.slice(i) };
  };

  let remaining = rawCmd;
  while (remaining.trim()) {
    const { token, rest } = takeToken(remaining);
    if (!token) break;
    if (token === 'env' || token === '/usr/bin/env') {
      remaining = rest;
      continue;
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(token)) {
      remaining = rest;
      continue;
    }
    if (/^%[a-zA-Z]$/.test(token)) {
      return null;
    }
    return token;
  }

  return null;
}

function getLinuxCandidateAsarPaths(effectiveHome) {
  return [
    '/opt/antigravity/resources/app.asar',
    '/opt/Antigravity/resources/app.asar',
    '/usr/lib/antigravity/resources/app.asar',
    '/usr/lib64/antigravity/resources/app.asar',
    '/usr/share/antigravity/resources/app.asar',
    '/usr/local/opt/antigravity/resources/app.asar',
    '/usr/local/lib/antigravity/resources/app.asar',
    '/usr/local/share/antigravity/resources/app.asar',
    path.join(effectiveHome, '.local', 'opt', 'antigravity', 'resources', 'app.asar'),
    path.join(effectiveHome, '.local', 'share', 'antigravity', 'resources', 'app.asar'),
    path.join(effectiveHome, 'Applications', 'antigravity', 'resources', 'app.asar'),
    path.join(effectiveHome, 'Applications', 'Antigravity', 'resources', 'app.asar'),
    path.join(effectiveHome, 'antigravity', 'resources', 'app.asar'),
    path.join(effectiveHome, 'Antigravity', 'resources', 'app.asar')
  ];
}

function discoverLinuxTargetAsar(options = {}) {
  const env = options.env || process.env;
  const homedir = options.homedir || os.homedir();
  const sudoInfo =
    options.sudoInfo === undefined ? resolveSudoUserInfo({ platform: 'linux', env }) : options.sudoInfo;
  const effectiveHome = sudoInfo?.homeDir || homedir;
  const existsSync = options.existsSync || fs.existsSync;
  const statSync = options.statSync || fs.statSync;
  const realpathSync = options.realpathSync || fs.realpathSync;
  const readdirSync = options.readdirSync || fs.readdirSync;
  const readFileSync = options.readFileSync || fs.readFileSync;
  const fsOps = { existsSync, statSync };
  const exeOpts = { existsSync, statSync, realpathSync, readFileSync };

  // 1. Existing installation manifest
  if (options.stateDir) {
    const manifestPath = path.join(path.resolve(options.stateDir), 'installation.json');
    if (safeIsFile(manifestPath, fsOps)) {
      try {
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
        if (manifest?.targetAsar && safeIsFile(manifest.targetAsar, fsOps)) {
          return path.resolve(manifest.targetAsar);
        }
      } catch {}
    }
  }

  // 2. PATH + standard bin directories
  const pathDirs = String(env.PATH || '')
    .split(':')
    .map((d) => d.trim())
    .filter(Boolean);
  const binDirs = Array.isArray(options.binDirs)
    ? options.binDirs
    : Array.from(
        new Set([
          ...pathDirs,
          path.join(effectiveHome, '.local', 'bin'),
          '/usr/local/bin',
          '/usr/bin'
        ])
      );
  for (const dir of binDirs) {
    for (const binName of ['antigravity', 'Antigravity']) {
      const binPath = path.join(dir, binName);
      if (!safeStat(binPath, fsOps)) continue;
      const found = resolveAsarFromExecutable(binPath, exeOpts);
      if (found) return found;
    }
  }

  // 3. Desktop launcher files
  let desktopDirs = options.desktopDirs;
  if (!Array.isArray(desktopDirs)) {
    const xdgDataHome = String(env.XDG_DATA_HOME || '').trim();
    desktopDirs = [];
    if (isValidXdgForEffectiveHome(xdgDataHome, effectiveHome, sudoInfo)) {
      desktopDirs.push(path.join(path.resolve(xdgDataHome), 'applications'));
    }
    desktopDirs.push(
      path.join(effectiveHome, '.local', 'share', 'applications'),
      '/usr/local/share/applications',
      '/usr/share/applications'
    );
    desktopDirs = Array.from(new Set(desktopDirs));
  }

  for (const dir of desktopDirs) {
    let entries = [];
    try {
      if (!existsSync(dir)) continue;
      entries = readdirSync(dir).filter((f) => /antigravity.*\.desktop$/i.test(f)).sort();
    } catch {
      continue;
    }
    for (const file of entries) {
      const desktopPath = path.join(dir, file);
      try {
        const content = readFileSync(desktopPath, 'utf8');
        const execTarget = parseDesktopExecTarget(content);
        if (!execTarget || !path.isAbsolute(execTarget)) continue;
        const st = safeStat(execTarget, fsOps);
        if (!st) continue;
        const found = st.isDirectory()
          ? normalizeTargetAsarPath(execTarget, { platform: 'linux', ...exeOpts })
          : resolveAsarFromExecutable(execTarget, exeOpts);
        if (found && safeIsFile(found, fsOps)) return found;
      } catch {}
    }
  }

  // 4. Common Linux system & user-tarball locations
  const candidates = Array.isArray(options.candidatePaths)
    ? options.candidatePaths
    : getLinuxCandidateAsarPaths(effectiveHome);
  for (const cand of candidates) {
    if (safeIsFile(cand, fsOps)) return path.resolve(cand);
  }

  return null;
}

function getDefaultDataDir(options = {}) {
  const env = options.env || process.env;
  const homedir = options.homedir || os.homedir();
  const custom = typeof env.ANTIGRAVITY_APP_DATA_DIR === 'string' ? env.ANTIGRAVITY_APP_DATA_DIR.trim() : '';
  if (custom) return path.resolve(custom);
  return path.join(homedir, '.gemini', 'antigravity');
}

function readHostContextIndicatorSetting(options = {}) {
  const existsSync = options.existsSync || fs.existsSync;
  const readFileSync = options.readFileSync || fs.readFileSync;
  const homedir = options.homedir || os.homedir();
  const configPath = options.configPath || path.join(homedir, '.gemini', 'config', 'config.json');
  try {
    if (!configPath || !existsSync(configPath)) return null;
    const parsed = JSON.parse(readFileSync(configPath, 'utf8'));
    const val = parsed?.userSettings?.contextUsageIndicatorEnabled;
    return typeof val === 'boolean' ? val : null;
  } catch {
    return null;
  }
}

module.exports = {
  MACOS_DEFAULT_TARGET_ASAR,
  LINUX_DEFAULT_TARGET_ASAR,
  getDefaultTargetAsar,
  isPathInsideDir,
  resolveSudoUserInfo,
  getDefaultStateDir,
  getDefaultDataDir,
  readHostContextIndicatorSetting,
  resolveAsarFromExecutable,
  normalizeTargetAsarPath,
  parseDesktopExecTarget,
  getLinuxCandidateAsarPaths,
  discoverLinuxTargetAsar
};
