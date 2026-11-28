'use strict';

/**
 * Read-only Antigravity 2.0 host compatibility verifier for agy-pitot.
 * Inspects app.asar injection anchors and embedded language_server webview bundles
 * strictly in memory without writing to or modifying any host file.
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const asarLib = require('./asar-lib');
const { findWindowLoadAnchor } = require('./install');
const {
  getDefaultStateDir,
  getDefaultTargetAsar,
  discoverLinuxTargetAsar,
  normalizeTargetAsarPath
} = require('../src/main/paths');
const { HOST_DOM_CONTRACTS } = require('../src/renderer/dom-anchors');

const EOCD_SIG = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const CD_SIG = Buffer.from([0x50, 0x4b, 0x01, 0x02]);
const LFH_SIG = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

function resolveHostTargets({ targetAsar = null, languageServerPath = null, stateDir = getDefaultStateDir() } = {}) {
  let asarPath = targetAsar ? normalizeTargetAsarPath(targetAsar) : null;
  if (!asarPath) {
    asarPath =
      process.platform === 'linux'
        ? discoverLinuxTargetAsar({ stateDir }) || getDefaultTargetAsar()
        : getDefaultTargetAsar();
  }
  const resolvedAsar = asarPath && fs.existsSync(asarPath) ? path.resolve(asarPath) : null;

  let binPath = languageServerPath ? path.resolve(languageServerPath) : null;
  if (!binPath && resolvedAsar) {
    const resourcesDir = path.dirname(resolvedAsar);
    const candidates = [
      path.join(resourcesDir, 'bin', 'language_server'),
      path.join(resourcesDir, 'app', 'extensions', 'antigravity', 'bin', 'language_server')
    ];
    binPath = candidates.find((p) => fs.existsSync(p)) || null;
  }
  if (binPath && !fs.existsSync(binPath)) binPath = null;

  return { targetAsar: resolvedAsar, languageServerPath: binPath };
}

function extractEmbeddedZipTextEntries(
  binaryPath,
  targetSuffixes = ['main.js', 'compiled_tailwind.css', 'jetbox.css']
) {
  const fd = fs.openSync(binaryPath, 'r');
  try {
    const stat = fs.fstatSync(fd);
    const fileSize = stat.size;
    if (fileSize < 22) throw new Error('Binary too small to contain embedded ZIP');

    const CHUNK_BYTES = 16 * 1024 * 1024;
    const OVERLAP_BYTES = 64 * 1024;

    let zipStart = -1;
    let cdPos = -1;
    let cdSize = 0;

    let chunkEnd = fileSize;
    while (chunkEnd > 22 && cdPos < 0) {
      const chunkStart = Math.max(0, chunkEnd - CHUNK_BYTES);
      const readLen = chunkEnd - chunkStart;
      const buf = Buffer.allocUnsafe(readLen);
      fs.readSync(fd, buf, 0, readLen, chunkStart);

      let searchEnd = buf.length;
      while (searchEnd >= 22) {
        const idx = buf.lastIndexOf(EOCD_SIG, searchEnd - 22);
        if (idx < 0) break;
        const candCdSize = buf.readUInt32LE(idx + 12);
        const candCdOffset = buf.readUInt32LE(idx + 16);
        const absEocd = chunkStart + idx;
        const candCdPos = absEocd - candCdSize;
        if (candCdPos >= 0 && candCdSize >= 46 && candCdPos >= candCdOffset) {
          const sigBuf = Buffer.allocUnsafe(4);
          fs.readSync(fd, sigBuf, 0, 4, candCdPos);
          if (sigBuf.equals(CD_SIG)) {
            cdPos = candCdPos;
            cdSize = candCdSize;
            zipStart = candCdPos - candCdOffset;
            break;
          }
        }
        searchEnd = idx;
      }

      if (chunkStart === 0) break;
      chunkEnd = Math.min(fileSize, chunkStart + OVERLAP_BYTES);
    }

    if (cdPos < 0 || zipStart < 0) {
      throw new Error('Embedded webview ZIP archive not found in language_server');
    }

    const cdBuf = Buffer.allocUnsafe(cdSize);
    fs.readSync(fd, cdBuf, 0, cdSize, cdPos);

    const extracted = new Map();
    let pos = 0;
    while (pos + 46 <= cdBuf.length) {
      if (!cdBuf.subarray(pos, pos + 4).equals(CD_SIG)) break;
      const compression = cdBuf.readUInt16LE(pos + 10);
      const compSize = cdBuf.readUInt32LE(pos + 20);
      const nameLen = cdBuf.readUInt16LE(pos + 28);
      const extraLen = cdBuf.readUInt16LE(pos + 30);
      const commentLen = cdBuf.readUInt16LE(pos + 32);
      const relHeaderOffset = cdBuf.readUInt32LE(pos + 42);
      const entryName = cdBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
      pos += 46 + nameLen + extraLen + commentLen;

      if (!targetSuffixes.some((suf) => entryName === suf || entryName.endsWith(`/${suf}`))) {
        continue;
      }

      const lfhPos = zipStart + relHeaderOffset;
      const lfh = Buffer.allocUnsafe(30);
      fs.readSync(fd, lfh, 0, 30, lfhPos);
      if (!lfh.subarray(0, 4).equals(LFH_SIG)) {
        throw new Error(`Invalid ZIP local header for ${entryName}`);
      }
      const lfhNameLen = lfh.readUInt16LE(26);
      const lfhExtraLen = lfh.readUInt16LE(28);
      const dataPos = lfhPos + 30 + lfhNameLen + lfhExtraLen;
      const rawData = Buffer.allocUnsafe(compSize);
      fs.readSync(fd, rawData, 0, compSize, dataPos);

      let contentBuf;
      if (compression === 0) {
        contentBuf = rawData;
      } else if (compression === 8) {
        contentBuf = zlib.inflateRawSync(rawData);
      } else {
        throw new Error(`Unsupported ZIP compression method ${compression} on ${entryName}`);
      }
      extracted.set(entryName, contentBuf.toString('utf8'));
    }

    return extracted;
  } finally {
    fs.closeSync(fd);
  }
}

function evaluateAsarAnchor(asarPath) {
  if (!asarPath || !fs.existsSync(asarPath)) {
    return { status: 'SKIPPED', version: null, detail: 'app.asar not found' };
  }
  try {
    const pkg = JSON.parse(asarLib.extractAsarFile(asarPath, 'package.json').toString('utf8'));
    const version = typeof pkg?.version === 'string' ? pkg.version : null;
    const utils = asarLib.extractAsarFile(asarPath, 'dist/utils.js').toString('utf8');
    const preload = asarLib.extractAsarFile(asarPath, 'dist/preload.js').toString('utf8');
    const alreadyPatched = utils.includes('[AGY-PITOT:UTILS:START]');
    const strippedUtils = alreadyPatched
      ? utils.replace(/\/\/ \[AGY-PITOT:UTILS:START\][\s\S]*?\/\/ \[AGY-PITOT:UTILS:END\]\n?/g, '')
      : utils;
    const anchor = findWindowLoadAnchor(strippedUtils);
    return {
      status: preload.length > 0 && anchor ? 'OK' : 'MISSING',
      version,
      patched: alreadyPatched,
      detail: `anchor matched (${anchor.text.trim()})${alreadyPatched ? ' · agy-pitot installed' : ''}`
    };
  } catch (err) {
    return { status: 'MISSING', version: null, detail: err?.message || 'asar check failed' };
  }
}

function evaluateDomContracts(bundleText, contracts = HOST_DOM_CONTRACTS) {
  const results = [];
  for (const c of contracts) {
    const matched = [];
    const missing = [];
    for (const tok of c.tokens) {
      if (bundleText.includes(tok)) matched.push(tok);
      else missing.push(tok);
    }
    let status;
    if (missing.length === 0) {
      status = 'OK';
    } else if (c.anyOf && matched.length > 0) {
      status = 'FALLBACK';
    } else {
      status = 'MISSING';
    }
    results.push({
      id: c.id,
      tier: c.tier,
      status,
      matched,
      missing,
      sinceHostVersion: c.sinceHostVersion,
      description: c.description
    });
  }
  return results;
}

function probeHostCompatibility({
  targetAsar = null,
  languageServerPath = null,
  bundleText = null,
  stateDir = getDefaultStateDir()
} = {}) {
  const resolved = resolveHostTargets({ targetAsar, languageServerPath, stateDir });
  const asarReport = evaluateAsarAnchor(resolved.targetAsar);

  let combinedBundle = typeof bundleText === 'string' ? bundleText : null;
  let bundleEntries = [];
  let bundleError = null;
  if (combinedBundle === null && resolved.languageServerPath) {
    try {
      const map = extractEmbeddedZipTextEntries(resolved.languageServerPath);
      bundleEntries = Array.from(map.keys());
      combinedBundle = Array.from(map.values()).join('\n');
    } catch (err) {
      bundleError = err?.message || String(err);
    }
  }

  const domResults = combinedBundle !== null ? evaluateDomContracts(combinedBundle) : [];
  const criticalBroken =
    asarReport.status === 'MISSING' ||
    (resolved.languageServerPath && combinedBundle === null) ||
    domResults.some((r) => r.tier === 'critical' && r.status === 'MISSING');

  return {
    ok: !criticalBroken,
    hostVersion: asarReport.version,
    targetAsar: resolved.targetAsar,
    languageServerPath: resolved.languageServerPath,
    asar: asarReport,
    bundleEntries,
    bundleError,
    contracts: domResults
  };
}

function parseCliArgs(argv) {
  const opts = { targetAsar: null, languageServerPath: null, json: false };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--asar' && argv[i + 1]) opts.targetAsar = argv[++i];
    else if (arg === '--binary' && argv[i + 1]) opts.languageServerPath = argv[++i];
    else if (arg === '--json') opts.json = true;
  }
  return opts;
}

if (require.main === module) {
  const opts = parseCliArgs(process.argv);
  const report = probeHostCompatibility(opts);
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`Antigravity Host Compatibility Check${report.hostVersion ? ` (v${report.hostVersion})` : ''}`);
    console.log(`  ASAR   : ${report.targetAsar || 'not found'} -> [${report.asar.status}] ${report.asar.detail}`);
    console.log(
      `  Binary : ${report.languageServerPath || 'not found'}${
        report.bundleEntries.length ? ` (${report.bundleEntries.join(', ')})` : report.bundleError ? ` -> ${report.bundleError}` : ''
      }`
    );
    for (const c of report.contracts) {
      const miss = c.missing.length ? ` (missing: ${c.missing.join(', ')})` : '';
      console.log(`  [${c.status.padEnd(8)}] ${c.tier.padEnd(8)} ${c.id.padEnd(24)} ${c.matched.length}/${c.tokens?.length || c.matched.length + c.missing.length} tokens${miss}`);
    }
  }
  process.exit(report.ok ? 0 : 2);
}

module.exports = {
  resolveHostTargets,
  extractEmbeddedZipTextEntries,
  evaluateAsarAnchor,
  evaluateDomContracts,
  probeHostCompatibility
};
