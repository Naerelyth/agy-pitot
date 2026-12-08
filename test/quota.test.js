'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const quota = require('../src/core/quota');

test('quota: parseUserProfile prioritizes userTier over planInfo', () => {
  const prof = quota.parseUserProfile({
    userStatus: {
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      profilePictureUrl: 'https://example.com/ada.png',
      userTier: { id: 'g1-ultra-lite-tier', name: 'Google AI Ultra' },
      planInfo: { planName: 'Pro', teamsTier: 'TEAMS_TIER_PRO' }
    }
  });
  assert.equal(prof.tier, 'ultra');
  assert.equal(prof.planBadge, 'Ultra');
  assert.equal(prof.planFullName, 'Google AI Ultra (5x)');
  assert.equal(prof.initials, 'AL');
  assert.equal(prof.profilePictureUrl, 'https://example.com/ada.png');

  const ultra20x = quota.parseUserProfile({
    userStatus: {
      userTier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' }
    }
  });
  assert.equal(ultra20x.tier, 'ultra');
  assert.equal(ultra20x.planBadge, 'Ultra');
  assert.equal(ultra20x.planFullName, 'Google AI Ultra (20x)');

  const fallback = quota.parseUserProfile({
    userStatus: {
      email: 'pro@example.com',
      planInfo: { planName: 'Pro', teamsTier: 'TEAMS_TIER_PRO' }
    }
  });
  assert.equal(fallback.tier, 'pro');
  assert.equal(fallback.planBadge, 'Pro');
  assert.equal(fallback.planFullName, 'Google AI Pro');
  assert.equal(fallback.initials, 'PR');
});

test('quota: parseQuotaFraction distinguishes QuotaSummaryBucket vs QuotaInfo proto3 zero omission', () => {
  // QuotaSummaryBucket uses oneof remaining -> missing field means unknown (null), not 0%
  assert.equal(
    quota.parseQuotaFraction({ resetTime: '2026-11-24T12:00:00Z' }, { schemaKind: 'quota_summary_bucket' }),
    null
  );
  // QuotaInfo uses proto3 scalar float -> missing field with resetTime & enabled means 0% exhausted
  assert.equal(
    quota.parseQuotaFraction({ resetTime: '2026-11-24T12:00:00Z' }, { schemaKind: 'codeium_quota_info' }),
    0
  );
  assert.equal(quota.parseQuotaFraction({ remainingFraction: 0.84 }), 0.84);
});

test('quota: buildQuotaSnapshot builds dual rings, pools, Orchestrator matching, and context limits', () => {
  const nowMs = Date.parse('2026-11-24T10:00:00Z');
  const snap = quota.buildQuotaSnapshot({
    nowMs,
    currentModel: 'Orchestrator Gemini 4 Carbon Medium',
    userStatusRes: {
      userStatus: {
        name: 'Test Pilot',
        email: 'pilot@example.com',
        userTier: { id: 'g1-ultra-lite-tier' },
        cascadeModelConfigData: {
          clientModelConfigs: [
            {
              label: 'Gemini 4 Neon (High)',
              modelOrAlias: { model: 'MODEL_PLACEHOLDER_M532' },
              contextWindowOptions: [1000000]
            },
            {
              label: 'Orchestrator (Carbon)',
              modelOrAlias: { model: 'MODEL_PLACEHOLDER_M667' },
              maxContextTokens: 1000000
            },
            {
              label: 'Claude Opus 5.5 (High)',
              modelOrAlias: { model: 'MODEL_PLACEHOLDER_M402' },
              maxContextTokens: 200000
            }
          ]
        }
      }
    },
    quotaSummaryRes: {
      response: {
        groups: [
          {
            groupId: 'gemini-main',
            displayName: 'Gemini',
            buckets: [
              { bucketId: 'b1', window: '5h', remainingFraction: 0.84, resetTime: '2026-11-24T12:30:00Z' },
              { bucketId: 'b2', window: 'weekly', remainingFraction: 0.71, resetTime: '2026-11-28T00:00:00Z' }
            ]
          },
          {
            groupId: 'gemini-carbon',
            displayName: 'Gemini Carbon',
            buckets: [
              { bucketId: 'b3', window: '5h', remainingFraction: 0.92, resetTime: '2026-11-24T13:00:00Z' },
              { bucketId: 'b4', window: 'weekly', remainingFraction: 0.88, resetTime: '2026-11-28T00:00:00Z' }
            ]
          },
          {
            groupId: '3p',
            displayName: 'Claude',
            buckets: [
              { bucketId: 'b5', window: '5h', remainingFraction: 0.65, resetTime: '2026-11-24T14:00:00Z' }
            ]
          }
        ]
      }
    }
  });

  assert.equal(snap.profile.planBadge, 'Ultra');
  assert.equal(snap.pools.length, 3);
  assert.equal(snap.nextReset.countdown, '2h 30m');
  // Current model is Orchestrator Carbon -> rings prefer gemini_carbon pool (92% / 88%)
  assert.equal(snap.summaryRings.window5h.percent, 92);
  assert.equal(snap.summaryRings.window7d.percent, 88);

  assert.equal(
    quota.lookupContextLimit('Orchestrator Gemini 4 Carbon Medium', snap.clientModelConfigs),
    1000000
  );
  assert.equal(
    quota.lookupContextLimit({ modelDisplayName: 'Claude Opus 5.5 (High)' }, snap.clientModelConfigs),
    200000
  );
});

test('quota: deduplicates clientModelConfigs under authoritative groups and never leaks Claude 7d into Gemini rings', () => {
  const nowMs = Date.parse('2026-11-24T10:00:00Z');
  const snap = quota.buildQuotaSnapshot({
    nowMs,
    currentModel: 'Orchestrator Gemini 4 Neon Extra High',
    userStatusRes: {
      userStatus: {
        userTier: { id: 'g1-ultra-lite-tier' },
        cascadeModelConfigData: {
          clientModelConfigs: [
            { label: 'Gemini 4 Neon (High)', quotaInfo: { remainingFraction: 0.91 } },
            { label: 'Orchestrator (Carbon)', quotaInfo: { remainingFraction: 0.92 } },
            { label: 'Gemini 4 Argon (Medium)', quotaInfo: { remainingFraction: 0.91 } },
            { label: 'Claude Opus 5.5 (High)', quotaInfo: { remainingFraction: 0.30 } }
          ]
        }
      }
    },
    quotaSummaryRes: {
      response: {
        groups: [
          {
            groupId: 'gemini',
            displayName: 'Gemini',
            description: 'Models within this group: Gemini 4 Neon, Gemini 4 Hydrogen, Gemini 4 Carbon, Gemini 4 Argon',
            buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.91, resetTime: '2026-11-24T12:44:00Z' }]
          },
          {
            groupId: '3p',
            displayName: 'Claude',
            description: 'Models within this group: Claude Opus 5.5, Claude Sonnet 5.5',
            buckets: [
              { bucketId: 'c-5h', window: '5h', remainingFraction: 1.0, resetTime: '2026-11-24T14:58:00Z' },
              { bucketId: 'c-7d', window: 'weekly', remainingFraction: 0.30, resetTime: '2026-11-25T07:46:00Z' }
            ]
          }
        ]
      }
    }
  });

  // Only 2 pools (Gemini Models + Claude and GPT models) — no redundant Gemini Carbon / Gemini Argon duplication
  assert.equal(snap.pools.length, 2);
  assert.deepEqual(snap.pools.map((p) => p.title), ['Gemini Models', 'Claude and GPT models']);
  assert.equal(snap.pools[0].bucket5h.label, '5h limit');
  assert.equal(snap.pools[1].bucket7d.label, 'Weekly limit');
  // Active model is Gemini -> 5h is 91%, 7d must be null (NOT Claude's 30%!)
  assert.equal(snap.summaryRings.window5h.percent, 91);
  assert.equal(snap.summaryRings.window7d, null);
});

test('quota: computeWeeklyCycleInfo computes lastResetAtMs and elapsedMs without synthetic pace projection', () => {
  const HOUR = 3600 * 1000;
  const WEEK = 7 * 24 * HOUR;
  const nowMs = Date.parse('2026-11-24T12:00:00Z');

  // 1. Active cycle -> exact lastResetAtMs and elapsedMs, no pace heuristic
  const active = quota.computeWeeklyCycleInfo(
    { remainingFraction: 0.94, resetAtMs: nowMs + WEEK - 2 * HOUR },
    nowMs
  );
  assert.equal(active.lastResetAtMs, nowMs - 2 * HOUR);
  assert.equal(active.elapsedMs, 2 * HOUR);
  assert.equal(active.pace, undefined);

  // 2. Full (100%) untouched cycle -> lastResetAtMs is null, elapsedMs is 0
  const full = quota.computeWeeklyCycleInfo(
    { remainingFraction: 1, resetAtMs: nowMs + WEEK },
    nowMs
  );
  assert.equal(full.lastResetAtMs, null);
  assert.equal(full.elapsedMs, 0);

  // 3. Depleted (0%) mid-cycle -> still reports exact lastResetAtMs
  const depleted = quota.computeWeeklyCycleInfo(
    { remainingFraction: 0, resetAtMs: nowMs + 24 * HOUR },
    nowMs
  );
  assert.equal(depleted.lastResetAtMs, nowMs + 24 * HOUR - WEEK);
  assert.equal(depleted.elapsedMs, WEEK - 24 * HOUR);

  // 4. Haiku & GPT map to claude_3p pool; Orchestrator variants route to their respective Gemini pools
  assert.equal(quota.resolveQuotaPoolKey('Claude Haiku 4.5'), 'claude_3p');
  assert.equal(quota.resolveQuotaPoolKey('GPT-5 Mini'), 'claude_3p');
  assert.equal(quota.resolveQuotaPoolKey({ modelId: 'gemini-pro-orchestrator-neon', modelEnum: 'MODEL_PLACEHOLDER_M537' }), 'gemini_main');
  assert.equal(quota.resolveQuotaPoolKey({ modelId: 'gemini-pro-orchestrator', modelEnum: 'MODEL_PLACEHOLDER_M667' }), 'gemini_carbon');
  assert.equal(quota.resolveQuotaPoolKey({ modelId: 'gemini-pro-orchestrator-argon', modelEnum: 'MODEL_PLACEHOLDER_M681' }), 'gemini_argon');
});

test('quota: live LoadCodeAssist tier supersedes stale UserStatus.userTier across Google One upgrades and downgrades', () => {
  const staleFreeStatus = {
    userStatus: {
      name: 'Pilot',
      email: 'pilot@example.com',
      userTier: { id: 'free-tier', name: 'Free' }
    }
  };

  // 1. Upgrade Free -> Google AI Pro via LoadCodeAssist paidTier
  const upgradedPro = quota.buildQuotaSnapshot({
    userStatusRes: staleFreeStatus,
    loadCodeAssistRes: {
      response: {
        paidTier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
        currentTier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
        g1Tier: 'g1-pro-tier'
      }
    }
  });
  assert.equal(upgradedPro.profile.tier, 'pro');
  assert.equal(upgradedPro.profile.planBadge, 'Pro');
  assert.equal(upgradedPro.profile.planFullName, 'Google AI Pro');

  // 2. Upgrade Pro -> Google AI Ultra (20x)
  const upgradedUltra = quota.parseUserProfile(staleFreeStatus, {
    response: {
      paidTier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' },
      g1Tier: 'g1-ultra-tier'
    }
  });
  assert.equal(upgradedUltra.tier, 'ultra');
  assert.equal(upgradedUltra.planBadge, 'Ultra');
  assert.equal(upgradedUltra.planFullName, 'Google AI Ultra (20x)');

  // 3. Downgrade / expiration Pro -> Free (paidTier absent, currentTier is Free even if UserStatus still says Pro)
  const downgradedFree = quota.parseUserProfile(
    { userStatus: { name: 'Pilot', userTier: { id: 'g1-pro-tier', name: 'Google AI Pro' } } },
    { response: { currentTier: { id: 'free-tier', name: 'Free' } } }
  );
  assert.equal(downgradedFree.tier, 'free');
  assert.equal(downgradedFree.planBadge, 'Free');
  assert.equal(downgradedFree.planFullName, 'Free');

  // 4. Google One AI Premium description, Starter Quota, & Enterprise tier recognition
  const g1Premium = quota.parseUserProfile({
    userStatus: { userTier: { id: 'g1-ai-premium', description: 'Google One AI Premium' } }
  });
  assert.equal(g1Premium.tier, 'pro');
  assert.equal(g1Premium.planBadge, 'Pro');

  const starterQuota = quota.parseUserProfile({
    userStatus: { userTier: { id: 'free-tier', description: 'Starter Quota' } }
  });
  assert.equal(starterQuota.planBadge, 'Starter');
  assert.equal(starterQuota.planFullName, 'Starter Quota');

  const bareFreeId = quota.parseUserProfile({
    userStatus: { userTier: { id: 'free-tier' } }
  });
  assert.equal(bareFreeId.planBadge, 'Starter');
  assert.equal(bareFreeId.planFullName, 'Starter Quota');

  const enterpriseStd = quota.parseUserProfile({
    userStatus: { userTier: { id: 'gcp-ge-standard-tier', description: 'Gemini Enterprise' } }
  });
  assert.equal(enterpriseStd.tier, 'team');
  assert.equal(enterpriseStd.planBadge, 'Team');
  assert.equal(enterpriseStd.planFullName, 'Gemini Enterprise');

  // v2.38.0 collapsed Orchestrator trigger hints route to appropriate pools
  assert.equal(quota.resolveQuotaPoolKey('Orchestrator Default (Gemini Pro)'), 'gemini_main');
  assert.equal(quota.resolveQuotaPoolKey('Orchestrator'), 'gemini_main');
  assert.equal(quota.resolveQuotaPoolKey('Orchestrator Claude Opus 5.5'), 'claude_3p');
});

test('quota: extracts and sanitizes v2.38.0 native Gemini iconDetails from clientModelConfigs', () => {
  assert.equal(quota.sanitizeModelIconUri('javascript:alert(1)'), null);
  assert.equal(quota.sanitizeModelIconUri('http://example.com/icon.svg'), null);
  assert.equal(quota.sanitizeModelIconUri('https://user:pass@example.com/icon.svg'), null);
  assert.equal(quota.sanitizeModelIconUri('data:image/svg+xml;base64,PHN2 Zy8+'), null);
  assert.equal(
    quota.sanitizeModelIconUri('data:image/svg+xml;base64,PHN2Zy8+'),
    'data:image/svg+xml;base64,PHN2Zy8+'
  );
  assert.equal(
    quota.sanitizeModelIconUri('https://www.gstatic.com/antigravity/icons/gemini.svg'),
    'https://www.gstatic.com/antigravity/icons/gemini.svg'
  );

  const snap = quota.buildQuotaSnapshot({
    nowMs: 1700000000000,
    userStatusRes: {
      userStatus: {
        name: 'Pilot',
        cascadeModelConfigData: {
          clientModelConfigs: [
            {
              label: 'Claude Sonnet 4.6',
              modelId: 'claude-sonnet-4-6',
              iconDetails: { uri: 'https://www.gstatic.com/antigravity/icons/claude.svg' }
            },
            {
              label: 'Gemini 4 Flash',
              modelId: 'gemini-4-flash',
              iconDetails: { uri: 'data:image/svg+xml;base64,R0VNSU5JX0xJR0hU' }
            },
            {
              label: 'Gemini 4 Neon',
              modelId: 'gemini-4-neon',
              icon_details: {
                uri: 'data:image/svg+xml;base64,R0VNSU5JX0xJR0hU',
                dark_uri: 'data:image/svg+xml;base64,R0VNSU5JX0RBUks='
              }
            }
          ]
        }
      }
    }
  });

  assert.deepEqual(snap.geminiIcon, {
    uri: 'data:image/svg+xml;base64,R0VNSU5JX0xJR0hU',
    darkUri: 'data:image/svg+xml;base64,R0VNSU5JX0RBUks='
  });
});
