'use strict';

/**
 * Strictly bounded outbound HTTPS fetchers for daily official pricing sync and
 * host-reported profile avatar caching. Never sends user data or telemetry.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const pricing = require('../core/pricing');
const pricingSync = require('../core/pricing-sync');
const sqliteReader = require('./sqlite-reader');
const {
  MAX_PRICING_DOC_BYTES,
  MAX_AVATAR_BYTES,
  OFFICIAL_PRICING_HOSTS,
  isDisallowedOutboundHost,
  verifyOutboundTarget,
  httpsGetLimited
} = require('./net-guard');

const DEFAULT_PRICING_TTL_MS = 24 * 60 * 60 * 1000;
const PRICING_RETRY_MS = 6 * 60 * 60 * 1000;
const PRICING_CACHE_VERSION = 1;
const AVATAR_POS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const AVATAR_NEG_TTL_MS = 6 * 60 * 60 * 1000;

function defaultFetchText(url, timeoutMs = 6000, redirectsLeft = 3) {
  return httpsGetLimited(url, {
    timeoutMs,
    maxBytes: MAX_PRICING_DOC_BYTES,
    redirectsLeft,
    requireImage: false,
    allowedHosts: OFFICIAL_PRICING_HOSTS
  });
}

function defaultFetchImage(url, timeoutMs = 4000, redirectsLeft = 3) {
  return httpsGetLimited(url, { timeoutMs, maxBytes: MAX_AVATAR_BYTES, redirectsLeft, requireImage: true });
}

function readCustomAvatar(stateDir) {
  const candidates = [
    ['avatar-custom.png', 'image/png'],
    ['avatar-custom.jpg', 'image/jpeg'],
    ['avatar-custom.jpeg', 'image/jpeg'],
    ['avatar-custom.webp', 'image/webp']
  ];
  for (const [filename, mime] of candidates) {
    const filePath = path.join(stateDir, filename);
    try {
      if (!fs.existsSync(filePath)) continue;
      const lst = fs.lstatSync(filePath);
      if (lst.isSymbolicLink() || !lst.isFile() || lst.size <= 0 || lst.size > MAX_AVATAR_BYTES) continue;
      const b64 = fs.readFileSync(filePath).toString('base64');
      return `data:${mime};base64,${b64}`;
    } catch {}
  }
  return null;
}

function createPricingSyncController({
  stateDir,
  pricingTtlMs = DEFAULT_PRICING_TTL_MS,
  pricingSyncEnabled = true,
  fetchTextFn = defaultFetchText,
  nowFn = Date.now
}) {
  const pricingCachePath = path.join(stateDir, 'pricing-cache-v1.json');
  let pricingState = {
    fetchedAtMs: 0,
    lastAttemptAtMs: 0,
    byVendor: {},
    models: {}
  };
  let pricingRefreshInFlight = null;

  try {
    if (fs.existsSync(pricingCachePath)) {
      const cached = JSON.parse(fs.readFileSync(pricingCachePath, 'utf8'));
      if (cached && cached.version === PRICING_CACHE_VERSION && cached.models && typeof cached.models === 'object') {
        pricingState = {
          fetchedAtMs: Number(cached.fetchedAtMs) || 0,
          lastAttemptAtMs: Number(cached.fetchedAtMs) || 0,
          byVendor: cached.byVendor && typeof cached.byVendor === 'object' ? cached.byVendor : {},
          models: cached.models
        };
        pricing.setDynamicPricing(pricingState.models);
      }
    }
  } catch {}

  async function refreshPricing({ force = false } = {}) {
    if (pricingRefreshInFlight) return pricingRefreshInFlight;
    const nowMs = nowFn();
    if (!force) {
      if (pricingState.fetchedAtMs > 0 && nowMs - pricingState.fetchedAtMs < pricingTtlMs) {
        return {
          ok: true,
          updated: false,
          cached: true,
          count: Object.keys(pricingState.models).length,
          sources: { gemini: false, claude: false }
        };
      }
      if (pricingState.lastAttemptAtMs > 0 && nowMs - pricingState.lastAttemptAtMs < PRICING_RETRY_MS) {
        return {
          ok: false,
          updated: false,
          throttled: true,
          count: Object.keys(pricingState.models).length,
          sources: { gemini: false, claude: false }
        };
      }
    }

    pricingRefreshInFlight = (async () => {
      pricingState.lastAttemptAtMs = nowMs;
      const [gemRes, cldRes] = await Promise.allSettled([
        fetchTextFn(pricingSync.OFFICIAL_PRICING_URLS.gemini),
        fetchTextFn(pricingSync.OFFICIAL_PRICING_URLS.claude)
      ]);

      let gemModels = null;
      let cldModels = null;
      if (gemRes.status === 'fulfilled' && typeof gemRes.value === 'string') {
        try {
          const parsed = pricingSync.parseGeminiPricingMarkdown(gemRes.value);
          if (Object.keys(parsed).length > 0) gemModels = parsed;
        } catch {}
      }
      if (cldRes.status === 'fulfilled' && typeof cldRes.value === 'string') {
        try {
          const parsed = pricingSync.parseClaudePricingMarkdown(cldRes.value);
          if (Object.keys(parsed).length > 0) cldModels = parsed;
        } catch {}
      }

      const sources = { gemini: Boolean(gemModels), claude: Boolean(cldModels) };
      if (!sources.gemini && !sources.claude) {
        return {
          ok: false,
          updated: false,
          count: Object.keys(pricingState.models).length,
          sources
        };
      }

      const merged = pricingSync.mergeSyncedPricing(pricingState.byVendor, {
        gemini: gemModels,
        claude: cldModels
      });
      pricingState = {
        fetchedAtMs: nowMs,
        lastAttemptAtMs: nowMs,
        byVendor: merged.byVendor,
        models: merged.models
      };
      try {
        sqliteReader.saveCacheAtomic(pricingCachePath, {
          version: PRICING_CACHE_VERSION,
          fetchedAtMs: nowMs,
          sources,
          byVendor: merged.byVendor,
          models: merged.models
        });
      } catch {}
      pricing.setDynamicPricing(merged.models);

      return {
        ok: true,
        updated: true,
        count: Object.keys(merged.models).length,
        sources
      };
    })().finally(() => {
      pricingRefreshInFlight = null;
    });

    return pricingRefreshInFlight;
  }

  function maybeRefreshPricing() {
    if (!pricingSyncEnabled || pricingRefreshInFlight) return;
    const nowMs = nowFn();
    if (pricingState.fetchedAtMs > 0 && nowMs - pricingState.fetchedAtMs < pricingTtlMs) return;
    if (pricingState.lastAttemptAtMs > 0 && nowMs - pricingState.lastAttemptAtMs < PRICING_RETRY_MS) return;
    void refreshPricing({ force: false }).catch(() => {});
  }

  return { refreshPricing, maybeRefreshPricing };
}

function createAvatarResolver({ stateDir, fetchUrlFn = defaultFetchImage, nowFn = Date.now }) {
  return async function resolveAvatarDataUrl({ profilePictureUrl = null } = {}) {
    const custom = readCustomAvatar(stateDir);
    if (custom) return custom;

    const cleanUrl = String(profilePictureUrl || '').trim();
    if (
      /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(cleanUrl) &&
      cleanUrl.length <= MAX_AVATAR_BYTES * 1.4
    ) {
      return cleanUrl;
    }
    if (!cleanUrl.startsWith('https://')) return null;

    const nowMs = nowFn();
    const hash = crypto.createHash('sha256').update(cleanUrl).digest('hex');
    const cacheFile = path.join(stateDir, 'avatars', `${hash}.json`);

    try {
      if (fs.existsSync(cacheFile)) {
        const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        const age = nowMs - Number(cached?.fetchedAtMs || 0);
        if (cached.dataUrl && age < AVATAR_POS_TTL_MS) return cached.dataUrl;
        if (cached.dataUrl === null && age < AVATAR_NEG_TTL_MS) return null;
      }
    } catch {}

    try {
      const res = await fetchUrlFn(cleanUrl);
      if (res && res.buffer && res.buffer.length > 0) {
        const mime = res.contentType || 'image/png';
        const dataUrl = `data:${mime};base64,${res.buffer.toString('base64')}`;
        try {
          sqliteReader.saveCacheAtomic(cacheFile, { dataUrl, fetchedAtMs: nowMs });
        } catch {}
        return dataUrl;
      }
    } catch {}

    try {
      sqliteReader.saveCacheAtomic(cacheFile, { dataUrl: null, fetchedAtMs: nowMs });
    } catch {}
    return null;
  };
}

module.exports = {
  DEFAULT_PRICING_TTL_MS,
  OFFICIAL_PRICING_HOSTS,
  isDisallowedOutboundHost,
  verifyOutboundTarget,
  httpsGetLimited,
  defaultFetchText,
  defaultFetchImage,
  readCustomAvatar,
  createPricingSyncController,
  createAvatarResolver
};
