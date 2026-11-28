'use strict';

/**
 * Outbound HTTPS security guardrails: SSRF private/loopback/metadata IP blocking,
 * DNS-rebinding verification, redirect re-validation, and size-bounded fetching.
 */

const dns = require('node:dns');
const https = require('node:https');
const net = require('node:net');

const MAX_PRICING_DOC_BYTES = 512 * 1024;
const MAX_AVATAR_BYTES = 256 * 1024;
const OFFICIAL_PRICING_HOSTS = new Set([
  'ai.google.dev',
  'platform.claude.com',
  'docs.anthropic.com',
  'www.anthropic.com'
]);

function isDisallowedIpv4(ip) {
  const parts = String(ip || '').split('.');
  if (parts.length !== 4) return true;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return true;
  const [a, b, c, d] = nums;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 100 && b === 100 && c === 100 && d === 200) return true;
  return false;
}

function isDisallowedIpv6(rawIp) {
  let s = String(rawIp || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zoneIdx = s.indexOf('%');
  if (zoneIdx >= 0) s = s.slice(0, zoneIdx);
  if (!s || s === '::' || s === '::1') return true;
  if (s.startsWith('fe8') || s.startsWith('fe9') || s.startsWith('fea') || s.startsWith('feb')) return true;
  if (s.startsWith('fc') || s.startsWith('fd') || s.startsWith('ff')) return true;
  const v4Mapped = s.match(/^(?:::ffff:|0:0:0:0:0:ffff:)(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4Mapped) return isDisallowedIpv4(v4Mapped[1]);
  const v4Hex = s.match(/^(?:::ffff:|0:0:0:0:0:ffff:)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (v4Hex) {
    const hi = parseInt(v4Hex[1], 16);
    const lo = parseInt(v4Hex[2], 16);
    return isDisallowedIpv4(`${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`);
  }
  return false;
}

function isDisallowedOutboundHost(rawHost) {
  const host = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || /[\r\n\0\s]/.test(host)) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata' ||
    host === 'metadata.goog' ||
    host === 'instance-data'
  ) {
    return true;
  }
  const ipKind = net.isIP(host);
  if (ipKind === 4) return isDisallowedIpv4(host);
  if (ipKind === 6) return isDisallowedIpv6(host);
  return false;
}

async function verifyOutboundTarget(parsed, { allowedHosts = null, dnsLookupFn = null } = {}) {
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS URLs are permitted');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in outbound URLs are not permitted');
  }
  const port = parsed.port ? Number(parsed.port) : 443;
  if (port !== 443) {
    throw new Error('Non-standard HTTPS port is not permitted');
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (isDisallowedOutboundHost(host)) {
    throw new Error('Disallowed private, loopback, or reserved outbound host');
  }
  if (allowedHosts && !allowedHosts.has(host)) {
    throw new Error(`Outbound host not in allowlist: ${host}`);
  }
  if (typeof dnsLookupFn === 'function' && net.isIP(host) === 0) {
    const records = await dnsLookupFn(host, { all: true });
    const list = Array.isArray(records) ? records : records ? [records] : [];
    if (list.length === 0) throw new Error('Outbound host resolved to no addresses');
    for (const rec of list) {
      const addr = typeof rec === 'string' ? rec : rec?.address || '';
      if (!addr || isDisallowedOutboundHost(addr)) {
        throw new Error('Outbound host resolved to disallowed private or loopback IP');
      }
    }
  }
}

async function httpsGetLimited(
  url,
  {
    timeoutMs = 6000,
    maxBytes = MAX_PRICING_DOC_BYTES,
    redirectsLeft = 3,
    requireImage = false,
    allowedHosts = null,
    dnsLookupFn = undefined,
    getFn = https.get
  } = {}
) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Invalid URL');
  }
  const effectiveLookup =
    dnsLookupFn !== undefined ? dnsLookupFn : getFn === https.get ? dns.promises.lookup : null;
  await verifyOutboundTarget(parsed, { allowedHosts, dnsLookupFn: effectiveLookup });

  return new Promise((resolve, reject) => {
    let aborted = false;
    const req = getFn(parsed, { timeout: timeoutMs, headers: { 'User-Agent': 'agy-pitot' } }, (res) => {
      if (
        (res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 307 || res.statusCode === 308) &&
        res.headers?.location &&
        redirectsLeft > 0
      ) {
        let nextUrl;
        try {
          nextUrl = new URL(res.headers.location, parsed).toString();
        } catch {
          res.resume?.();
          reject(new Error('Invalid redirect URL'));
          return;
        }
        res.resume?.();
        resolve(
          httpsGetLimited(nextUrl, {
            timeoutMs,
            maxBytes,
            redirectsLeft: redirectsLeft - 1,
            requireImage,
            allowedHosts,
            dnsLookupFn,
            getFn
          })
        );
        return;
      }
      if (res.statusCode !== 200) {
        res.resume?.();
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const contentType = String(res.headers?.['content-type'] || 'image/png').split(';')[0].trim();
      if (requireImage && !contentType.startsWith('image/')) {
        res.resume?.();
        reject(new Error('Non-image content type'));
        return;
      }
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        if (aborted) return;
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += buf.length;
        if (total > maxBytes) {
          aborted = true;
          req.destroy(new Error('Response exceeds size limit'));
          return;
        }
        chunks.push(buf);
      });
      res.on('end', () => {
        if (aborted) return;
        const buffer = Buffer.concat(chunks);
        resolve(requireImage ? { contentType, buffer } : buffer.toString('utf8'));
      });
    });
    req.setTimeout(timeoutMs, () => {
      aborted = true;
      req.destroy(new Error('Request timeout'));
    });
    req.on('error', reject);
  });
}

module.exports = {
  MAX_PRICING_DOC_BYTES,
  MAX_AVATAR_BYTES,
  OFFICIAL_PRICING_HOSTS,
  isDisallowedIpv4,
  isDisallowedIpv6,
  isDisallowedOutboundHost,
  verifyOutboundTarget,
  httpsGetLimited
};
