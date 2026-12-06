'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const paths = require('../src/main/paths');

test('paths: getDefaultStateDir handles macOS, Linux XDG, and sudo user resolution', () => {
  assert.equal(
    paths.getDefaultStateDir({ platform: 'darwin', homedir: '/Users/pilot', env: {} }),
    '/Users/pilot/Library/Application Support/agy-pitot'
  );

  assert.equal(
    paths.getDefaultStateDir({ platform: 'linux', homedir: '/home/pilot', env: {}, sudoInfo: null }),
    '/home/pilot/.local/share/agy-pitot'
  );

  assert.equal(
    paths.getDefaultStateDir({
      platform: 'linux',
      homedir: '/home/pilot',
      env: { XDG_DATA_HOME: '/home/pilot/.xdg-data' },
      sudoInfo: null
    }),
    '/home/pilot/.xdg-data/agy-pitot'
  );

  // Relative XDG_DATA_HOME is ignored per XDG Base Directory spec
  assert.equal(
    paths.getDefaultStateDir({
      platform: 'linux',
      homedir: '/home/pilot',
      env: { XDG_DATA_HOME: 'relative/share' },
      sudoInfo: null
    }),
    '/home/pilot/.local/share/agy-pitot'
  );

  // Under sudo (uid 0, SUDO_USER set, HOME=/root), resolves real user's home from /etc/passwd
  const sudoInfo = paths.resolveSudoUserInfo({
    platform: 'linux',
    uid: 0,
    env: { SUDO_USER: 'pilot', SUDO_UID: '1000', SUDO_GID: '1000', HOME: '/root' },
    readFileSync: () => 'root:x:0:0:root:/root:/bin/bash\npilot:x:1000:1000::/home/pilot:/bin/zsh\n',
    allowGetent: false
  });
  assert.deepEqual(sudoInfo, {
    username: 'pilot',
    uid: 1000,
    gid: 1000,
    homeDir: '/home/pilot'
  });

  // Root-owned XDG_DATA_HOME must not leak into sudo user's state dir
  assert.equal(
    paths.getDefaultStateDir({
      platform: 'linux',
      homedir: '/root',
      env: { XDG_DATA_HOME: '/root/.local/share' },
      sudoInfo
    }),
    '/home/pilot/.local/share/agy-pitot'
  );

  // User-scoped XDG_DATA_HOME inside sudo user's home is respected
  assert.equal(
    paths.getDefaultStateDir({
      platform: 'linux',
      homedir: '/root',
      env: { XDG_DATA_HOME: '/home/pilot/.data' },
      sudoInfo
    }),
    '/home/pilot/.data/agy-pitot'
  );

  // Pure root without SUDO_USER falls back to /root/.local/share/agy-pitot
  assert.equal(
    paths.resolveSudoUserInfo({ platform: 'linux', uid: 0, env: {}, allowGetent: false }),
    null
  );
  assert.equal(
    paths.getDefaultStateDir({ platform: 'linux', homedir: '/root', env: {}, sudoInfo: null }),
    '/root/.local/share/agy-pitot'
  );
});

test('paths: normalizeTargetAsarPath resolves directories, bundles, symlinks, and wrapper scripts', () => {
  const rawTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-paths-norm-'));
  const tmpRoot = fs.realpathSync(rawTmp);
  try {
    // 1. Linux extracted tarball directory
    const tarballDir = path.join(tmpRoot, 'antigravity-tarball');
    const tarballAsar = path.join(tarballDir, 'resources', 'app.asar');
    const tarballBin = path.join(tarballDir, 'antigravity');
    fs.mkdirSync(path.dirname(tarballAsar), { recursive: true });
    fs.writeFileSync(tarballAsar, 'asar');
    fs.writeFileSync(tarballBin, '#!/bin/sh\necho binary\n');

    assert.equal(paths.normalizeTargetAsarPath(tarballAsar, { platform: 'linux' }), tarballAsar);
    assert.equal(paths.normalizeTargetAsarPath(tarballDir, { platform: 'linux' }), tarballAsar);
    assert.equal(paths.normalizeTargetAsarPath(path.join(tarballDir, 'resources'), { platform: 'linux' }), tarballAsar);
    assert.equal(paths.normalizeTargetAsarPath(tarballBin, { platform: 'linux' }), tarballAsar);

    // Ancestor directory symlink (mirrors macOS /var -> /private/var and versioned /opt symlinks)
    const aliasParent = path.join(tmpRoot, 'alias-parent');
    fs.symlinkSync(tarballDir, aliasParent);
    assert.equal(paths.normalizeTargetAsarPath(path.join(aliasParent, 'antigravity'), { platform: 'linux' }), tarballAsar);

    // 2. Symlink in ~/.local/bin -> tarball/antigravity
    const binDir = path.join(tmpRoot, 'bin');
    fs.mkdirSync(binDir, { recursive: true });
    const symlinkBin = path.join(binDir, 'antigravity');
    fs.symlinkSync(tarballBin, symlinkBin);
    assert.equal(paths.normalizeTargetAsarPath(symlinkBin, { platform: 'linux' }), tarballAsar);

    // 3. Wrapper shell script (typical for repackaged RPM/DEB/AUR /usr/bin/antigravity)
    const wrapperBin = path.join(binDir, 'antigravity-wrapper');
    fs.writeFileSync(wrapperBin, `#!/usr/bin/env sh\nexec "${tarballBin}" "$@"\n`);
    assert.equal(paths.normalizeTargetAsarPath(wrapperBin, { platform: 'linux' }), tarballAsar);

    // 4. macOS .app bundle directory
    const macBundle = path.join(tmpRoot, 'Antigravity.app');
    const macAsar = path.join(macBundle, 'Contents', 'Resources', 'app.asar');
    fs.mkdirSync(path.dirname(macAsar), { recursive: true });
    fs.writeFileSync(macAsar, 'asar');
    assert.equal(paths.normalizeTargetAsarPath(macBundle, { platform: 'darwin' }), macAsar);

    // 5. Non-existent path returns resolved path as-is
    const missing = path.join(tmpRoot, 'does-not-exist', 'app.asar');
    assert.equal(paths.normalizeTargetAsarPath(missing, { platform: 'linux' }), missing);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('paths: parseDesktopExecTarget handles quoted paths, env prefixes, and field codes', () => {
  assert.equal(
    paths.parseDesktopExecTarget('[Desktop Entry]\nName=Antigravity\nExec=/opt/antigravity/antigravity %U\n'),
    '/opt/antigravity/antigravity'
  );
  assert.equal(
    paths.parseDesktopExecTarget('[Desktop Entry]\nExec="/home/moon/My Apps/Antigravity/antigravity" --ozone-platform=wayland %F\n'),
    '/home/moon/My Apps/Antigravity/antigravity'
  );
  assert.equal(
    paths.parseDesktopExecTarget('[Desktop Entry]\nExec=env ELECTRON_OZONE_PLATFORM_HINT=auto /usr/lib/antigravity/antigravity %U\n'),
    '/usr/lib/antigravity/antigravity'
  );
  assert.equal(
    paths.parseDesktopExecTarget('[Desktop Entry]\nExec=antigravity %U\n'),
    'antigravity'
  );
});

test('paths: discoverLinuxTargetAsar follows manifest > PATH > .desktop > candidates precedence', () => {
  const tmpRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pitot-paths-disc-')));
  try {
    const stateDir = path.join(tmpRoot, 'state');
    const pathBinDir = path.join(tmpRoot, 'path-bin');
    const desktopDir = path.join(tmpRoot, 'applications');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.mkdirSync(pathBinDir, { recursive: true });
    fs.mkdirSync(desktopDir, { recursive: true });

    const candAsar = path.join(tmpRoot, 'cand-opt', 'resources', 'app.asar');
    const desktopAsar = path.join(tmpRoot, 'desktop-app', 'resources', 'app.asar');
    const pathAsar = path.join(tmpRoot, 'path-app', 'resources', 'app.asar');
    const manifestAsar = path.join(tmpRoot, 'manifest-app', 'resources', 'app.asar');
    for (const p of [candAsar, desktopAsar, pathAsar, manifestAsar]) {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, 'asar');
    }

    // 4. Candidate fallback when manifest, PATH, and desktop are empty
    assert.equal(
      paths.discoverLinuxTargetAsar({
        env: { PATH: '' },
        binDirs: [],
        homedir: tmpRoot,
        sudoInfo: null,
        stateDir,
        desktopDirs: [desktopDir],
        candidatePaths: [candAsar]
      }),
      candAsar
    );

    // 3. .desktop beats candidate list
    const desktopExe = path.join(path.dirname(path.dirname(desktopAsar)), 'antigravity');
    fs.writeFileSync(desktopExe, '#!/bin/sh\n');
    fs.writeFileSync(
      path.join(desktopDir, 'antigravity.desktop'),
      `[Desktop Entry]\nName=Antigravity\nExec="${desktopExe}" %U\n`
    );
    assert.equal(
      paths.discoverLinuxTargetAsar({
        env: { PATH: '' },
        binDirs: [],
        homedir: tmpRoot,
        sudoInfo: null,
        stateDir,
        desktopDirs: [desktopDir],
        candidatePaths: [candAsar]
      }),
      desktopAsar
    );

    // 2. PATH binary beats .desktop
    const pathExe = path.join(path.dirname(path.dirname(pathAsar)), 'antigravity');
    fs.writeFileSync(pathExe, '#!/bin/sh\n');
    fs.symlinkSync(pathExe, path.join(pathBinDir, 'antigravity'));
    assert.equal(
      paths.discoverLinuxTargetAsar({
        env: { PATH: pathBinDir },
        binDirs: [pathBinDir],
        homedir: tmpRoot,
        sudoInfo: null,
        stateDir,
        desktopDirs: [desktopDir],
        candidatePaths: [candAsar]
      }),
      pathAsar
    );

    // 1. Existing installation.json manifest beats everything else
    fs.writeFileSync(
      path.join(stateDir, 'installation.json'),
      JSON.stringify({ targetAsar: manifestAsar }),
      'utf8'
    );
    assert.equal(
      paths.discoverLinuxTargetAsar({
        env: { PATH: pathBinDir },
        homedir: tmpRoot,
        sudoInfo: null,
        stateDir,
        desktopDirs: [desktopDir],
        candidatePaths: [candAsar]
      }),
      manifestAsar
    );

    // Returns null when nothing is found
    assert.equal(
      paths.discoverLinuxTargetAsar({
        env: { PATH: '' },
        binDirs: [],
        homedir: path.join(tmpRoot, 'empty-home'),
        sudoInfo: null,
        stateDir: path.join(tmpRoot, 'missing-state'),
        desktopDirs: [path.join(tmpRoot, 'missing-desktop')],
        candidatePaths: [path.join(tmpRoot, 'missing', 'app.asar')]
      }),
      null
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('paths: getDefaultDataDir honors ANTIGRAVITY_APP_DATA_DIR with home fallback', () => {
  assert.equal(
    paths.getDefaultDataDir({
      env: { ANTIGRAVITY_APP_DATA_DIR: ' /tmp/custom-ag-data ' },
      homedir: '/home/moon'
    }),
    path.resolve('/tmp/custom-ag-data')
  );
  assert.equal(
    paths.getDefaultDataDir({ env: {}, homedir: '/home/moon' }),
    path.join('/home/moon', '.gemini', 'antigravity')
  );
});

test('paths: readHostContextIndicatorSetting reads ~/.gemini/config/config.json safely read-only', () => {
  assert.equal(
    paths.readHostContextIndicatorSetting({
      existsSync: () => true,
      readFileSync: () => JSON.stringify({ userSettings: { contextUsageIndicatorEnabled: true } })
    }),
    true
  );
  assert.equal(
    paths.readHostContextIndicatorSetting({
      existsSync: () => true,
      readFileSync: () => JSON.stringify({ userSettings: { contextUsageIndicatorEnabled: false } })
    }),
    false
  );
  assert.equal(
    paths.readHostContextIndicatorSetting({
      existsSync: () => true,
      readFileSync: () => JSON.stringify({ userSettings: { conversationWidth: 'CONVERSATION_WIDTH_WIDE' } })
    }),
    null
  );
  assert.equal(
    paths.readHostContextIndicatorSetting({
      existsSync: () => false
    }),
    null
  );
  assert.equal(
    paths.readHostContextIndicatorSetting({
      existsSync: () => true,
      readFileSync: () => '{corrupt-json'
    }),
    null
  );
});
