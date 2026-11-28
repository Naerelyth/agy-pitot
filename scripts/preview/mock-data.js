(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.__AgyPitotPreviewData = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CONV_IDS = Object.freeze({
    MAIN: '11111111-2222-4333-8444-555555555555',
    BTW: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    SUB_VERIFIER: '33333333-4444-4555-8666-777777777777',
    SUB_SECURITY: '77777777-8888-4999-8aaa-bbbbbbbbbbbb',
    SUB_RUNNER: '99999999-aaaa-4bbb-8ccc-dddddddddddd'
  });

  function makeProfile(name, email, initials, planBadge, planFullName) {
    return { name, email, initials, planBadge, planFullName };
  }

  const PLAN_PRESETS = Object.freeze({
    ultra20: {
      profile: makeProfile('Naerelyth Zhou', 'pilot@antigravity.dev', 'NZ', 'Ultra', 'Google AI Ultra (20x)'),
      ring5h: { percent: 88, countdown: '3h 42m' },
      ring7d: { percent: 74, countdown: '4d 18h' },
      claude5h: { percent: 95, countdown: '4h 15m' },
      claude7d: { percent: 89, countdown: '5d 09h' },
      geminiCycle: { totalTokens: 148200000, costUsd: 68.4, isPriced: true, hasUnpriced: false },
      claudeCycle: { totalTokens: 19400000, costUsd: 16.8, isPriced: true, hasUnpriced: false },
      todayTokens: 18400000,
      usageScale: 1.8
    },
    ultra5: {
      profile: makeProfile('Naerelyth Zhou', 'pilot@antigravity.dev', 'NZ', 'Ultra', 'Google AI Ultra (5x)'),
      ring5h: { percent: 79, countdown: '2h 54m' },
      ring7d: { percent: 62, countdown: '3d 21h' },
      claude5h: { percent: 86, countdown: '3h 10m' },
      claude7d: { percent: 71, countdown: '4d 12h' },
      geminiCycle: { totalTokens: 64500000, costUsd: 29.2, isPriced: true, hasUnpriced: false },
      claudeCycle: { totalTokens: 8200000, costUsd: 7.1, isPriced: true, hasUnpriced: false },
      todayTokens: 9600000,
      usageScale: 1.0
    },
    ultra: {
      profile: makeProfile('Naerelyth Zhou', 'pilot@antigravity.dev', 'NZ', 'Ultra', 'Google AI Ultra'),
      ring5h: { percent: 72, countdown: '2h 18m' },
      ring7d: { percent: 58, countdown: '3d 06h' },
      claude5h: { percent: 80, countdown: '2h 45m' },
      claude7d: { percent: 68, countdown: '3d 19h' },
      geminiCycle: { totalTokens: 42800000, costUsd: 19.6, isPriced: true, hasUnpriced: false },
      claudeCycle: { totalTokens: 4100000, costUsd: 3.6, isPriced: true, hasUnpriced: false },
      todayTokens: 6800000,
      usageScale: 0.75
    },
    pro: {
      profile: makeProfile('Studio Developer', 'dev@studio.example', 'SD', 'Pro', 'Google AI Pro'),
      ring5h: { percent: 24, countdown: '48m' },
      ring7d: { percent: 64, countdown: '4d 04h' },
      claude5h: { percent: 52, countdown: '1h 55m' },
      claude7d: { percent: 60, countdown: '4d 04h' },
      geminiCycle: { totalTokens: 21400000, costUsd: 9.85, isPriced: true, hasUnpriced: false },
      claudeCycle: { totalTokens: 2900000, costUsd: 2.45, isPriced: true, hasUnpriced: false },
      todayTokens: 4200000,
      usageScale: 0.45
    },
    plus: {
      profile: makeProfile('Indie Creator', 'creator@indie.example', 'IC', 'Plus', 'Google AI Plus'),
      ring5h: { percent: 54, countdown: '1h 36m' },
      ring7d: { percent: 49, countdown: '2d 15h' },
      claude5h: { percent: 100, countdown: '—' },
      claude7d: { percent: 82, countdown: '5d 02h' },
      geminiCycle: { totalTokens: 12600000, costUsd: 5.4, isPriced: true, hasUnpriced: false },
      claudeCycle: { totalTokens: 0, costUsd: null, isPriced: false, hasUnpriced: false },
      todayTokens: 2300000,
      usageScale: 0.28
    },
    team: {
      profile: makeProfile('Platform Eng', 'eng@acme-corp.example', 'PE', 'Team', 'Google Workspace Team'),
      ring5h: { percent: 83, countdown: '3h 12m' },
      ring7d: { percent: 77, countdown: '5d 11h' },
      claude5h: { percent: 76, countdown: '2h 40m' },
      claude7d: { percent: 70, countdown: '5d 11h' },
      geminiCycle: { totalTokens: 53900000, costUsd: 24.1, isPriced: true, hasUnpriced: true },
      claudeCycle: { totalTokens: 11200000, costUsd: 9.4, isPriced: true, hasUnpriced: false },
      todayTokens: 8100000,
      usageScale: 0.9
    },
    free: {
      profile: makeProfile('Explorer User', 'explorer@example.com', 'EU', 'Free', 'Free'),
      ring5h: { percent: 11, countdown: '19m' },
      ring7d: { percent: 26, countdown: '1d 08h' },
      claude5h: { percent: 100, countdown: '—' },
      claude7d: { percent: 100, countdown: '—' },
      geminiCycle: { totalTokens: 3100000, costUsd: 1.18, isPriced: true, hasUnpriced: false },
      claudeCycle: { totalTokens: 0, costUsd: null, isPriced: false, hasUnpriced: false },
      todayTokens: 920000,
      usageScale: 0.12
    }
  });

  function makeWaterline(usedTokens, contextLimit, isEstimated = false) {
    const ratio = contextLimit > 0 ? usedTokens / contextLimit : 0;
    const level = ratio >= 0.8 ? 'red' : ratio >= 0.5 ? 'orange' : 'green';
    return {
      usedTokens,
      contextLimit,
      ratio,
      percent: Math.round(ratio * 1000) / 10,
      level,
      isEstimated: Boolean(isEstimated)
    };
  }

  function makeCat(key, label, tokens, detail = null) {
    if (!detail) return { key, label, tokens };
    const items = detail.items.map(([itemLabel, itemTok]) => ({ label: itemLabel, tokens: itemTok }));
    const moreCount = detail.moreCount || 0;
    return {
      key,
      label,
      tokens,
      detail: {
        countLabel: detail.countLabel,
        isEstimated: Boolean(detail.isEstimated),
        items,
        moreCount,
        moreLabel: detail.moreLabel ?? (moreCount > 0 ? `+${moreCount} more` : ''),
        moreTokens: detail.moreTokens || 0
      }
    };
  }

  function finalizeCategories(rawCategories, usedTokens, contextLimit, isEstimated) {
    const nonMsgSum = rawCategories
      .filter((c) => c.key !== 'messages_outputs')
      .reduce((sum, c) => sum + c.tokens, 0);
    const msgEntry = rawCategories.find((c) => c.key === 'messages_outputs');
    if (msgEntry) msgEntry.tokens = Math.max(1200, usedTokens - nonMsgSum);

    const exactSum = rawCategories.reduce((sum, c) => sum + c.tokens, 0);
    return rawCategories
      .filter((c) => c.tokens > 0)
      .map((cat) => ({
        ...cat,
        percent: exactSum > 0 ? Math.round((cat.tokens / exactSum) * 1000) / 10 : 0,
        windowPercent: contextLimit > 0 ? Math.round((cat.tokens / contextLimit) * 1000) / 10 : 0,
        detail: cat.detail
          ? { ...cat.detail, isEstimated: Boolean(isEstimated || cat.detail.isEstimated) }
          : undefined
      }));
  }

  function buildQuotaSnapshot(planKey = 'ultra20', nowMs = Date.now()) {
    const tier = PLAN_PRESETS[planKey] || PLAN_PRESETS.ultra20;
    return {
      updatedAtMs: nowMs - 42000,
      profile: { ...tier.profile },
      summaryRings: {
        window5h: {
          remainingFraction: tier.ring5h.percent / 100,
          percent: tier.ring5h.percent,
          countdown: tier.ring5h.countdown,
          poolKey: 'gemini_main',
          poolTitle: 'Gemini Models'
        },
        window7d: {
          remainingFraction: tier.ring7d.percent / 100,
          percent: tier.ring7d.percent,
          countdown: tier.ring7d.countdown,
          poolKey: 'gemini_main',
          poolTitle: 'Gemini Models'
        }
      },
      pools: [
        {
          poolKey: 'gemini_main',
          title: 'Gemini Models',
          bucket5h: { windowKey: '5h', label: '5-hour limit', ...tier.ring5h },
          bucket7d: { windowKey: '7d', label: 'Weekly limit', ...tier.ring7d },
          weeklyCycle: { lastResetAtMs: nowMs - 2.3 * 86400000 },
          cycleUsage: { ...tier.geminiCycle }
        },
        {
          poolKey: 'claude_3p',
          title: 'Claude and GPT models',
          bucket5h: { windowKey: '5h', label: '5-hour limit', ...tier.claude5h },
          bucket7d: { windowKey: '7d', label: 'Weekly limit', ...tier.claude7d },
          weeklyCycle: { lastResetAtMs: tier.claudeCycle.totalTokens > 0 ? nowMs - 3.1 * 86400000 : null },
          cycleUsage: { ...tier.claudeCycle }
        }
      ]
    };
  }

  function buildSubagentItems(scenario, nowMs) {
    const verifierItem = {
      conversationId: CONV_IDS.SUB_VERIFIER,
      title: 'Codebase Architecture Verifier',
      kind: 'subagent',
      swarmRole: scenario === 'orchestrator' ? 'verifier' : '',
      status: 'Done',
      modelDisplayName: 'Gemini 4 Neon',
      modelDisplayNameWithEffort: 'Gemini 4 Neon (xhigh)',
      shortModel: 'Neon',
      turns: 1,
      steps: 11,
      inputTokens: 92000,
      outputTokens: 14200,
      cacheReadTokens: 393800,
      thinkingOutputTokens: 8400,
      totalTokens: 500000,
      currentContextTokens: 108000,
      cacheHitRate: 0.81,
      outputSpeedTps: 112,
      avgTtftMs: 2100,
      modelTimeMs: 96000,
      toolTimeMs: 8200,
      compaction: { compacted: true, count: 1, lastBeforeTokens: 420000, lastAfterTokens: 52000 },
      waterline: makeWaterline(108000, 512000, false),
      cost: { priced: true, costUsd: 0.51 }
    };
    const securityItem = {
      conversationId: CONV_IDS.SUB_SECURITY,
      title: 'Security Gate & SSRF Auditor',
      kind: 'subagent',
      swarmRole: scenario === 'orchestrator' ? 'security' : '',
      status: 'Done',
      modelDisplayName: 'Gemini 4 Carbon',
      modelDisplayNameWithEffort: 'Gemini 4 Carbon (medium)',
      shortModel: 'Carbon',
      turns: 1,
      steps: 6,
      inputTokens: 30000,
      outputTokens: 4500,
      cacheReadTokens: 115500,
      thinkingOutputTokens: 1100,
      totalTokens: 150000,
      currentContextTokens: 64000,
      cacheHitRate: 0.79,
      outputSpeedTps: 138,
      avgTtftMs: 850,
      modelTimeMs: 31000,
      toolTimeMs: 4100,
      compaction: { compacted: false, count: 0 },
      waterline: makeWaterline(64000, 512000, false),
      cost: { priced: true, costUsd: 0.16 }
    };
    if (scenario !== 'critical') return [verifierItem, securityItem];

    const runningItem = {
      conversationId: CONV_IDS.SUB_RUNNER,
      title: 'Live Browser Pixel Inspector',
      kind: 'subagent',
      swarmRole: '',
      status: 'Running',
      modelDisplayName: 'Gemini 4 Flash',
      modelDisplayNameWithEffort: 'Gemini 4 Flash (low)',
      shortModel: 'Flash',
      turns: 2,
      steps: 17,
      inputTokens: 64000,
      outputTokens: 9800,
      cacheReadTokens: 286200,
      thinkingOutputTokens: 2400,
      totalTokens: 360000,
      currentContextTokens: 432000,
      cacheHitRate: 0.82,
      outputSpeedTps: 164,
      avgTtftMs: 540,
      lastCallTimestampMs: nowMs - 4000,
      modelTimeMs: 44000,
      toolTimeMs: 19200,
      compaction: { compacted: false, count: 0 },
      waterline: makeWaterline(432000, 512000, false),
      cost: { priced: true, costUsd: 0.19 }
    };
    return [runningItem, verifierItem, securityItem];
  }

  function buildSessionSnapshot(conversationId, scenario = 'normal', nowMs = Date.now()) {
    if (conversationId === CONV_IDS.BTW) {
      const used = 213000;
      const limit = 1000000;
      return {
        totalTokens: 214200,
        totalCost: { priced: true, costUsd: 0.46, hasUnpriced: false },
        main: {
          conversationId: CONV_IDS.BTW,
          turns: 2,
          steps: 3,
          isRunning: false,
          inputTokens: 14200,
          outputTokens: 1200,
          cacheReadTokens: 198800,
          thinkingOutputTokens: 600,
          totalTokens: 214200,
          cacheHitRate: 0.933,
          lastTurnCacheHitRate: 0.951,
          avgTtftMs: 920,
          p50TtftMs: 880,
          outputSpeedTps: 118,
          latestSpeedTps: 124,
          peakSpeedTps: 132,
          e2eSpeedTps: 101,
          lastCallTimestampMs: nowMs - 28000,
          modelTimeMs: 12400,
          toolTimeMs: 0,
          currentContextTokens: used,
          contextLimits: { compactionLimit: 512000, modelMax: 1000000 },
          waterline: makeWaterline(used, limit, false),
          compaction: { compacted: false, count: 0 },
          primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)' },
          usedModels: [
            { modelKey: 'gemini-4-neon', displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (High)', shortModel: 'Neon', tokens: 214200 }
          ],
          contextTrend: [
            { tokens: 172000, compacted: false },
            { tokens: 194000, compacted: false },
            { tokens: used, compacted: false }
          ],
          contextTrendTotal: 3,
          cost: { priced: true, costUsd: 0.46 }
        },
        subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
      };
    }

    if (conversationId === CONV_IDS.SUB_VERIFIER) {
      const used = 108000;
      const limit = 512000;
      return {
        totalTokens: 500000,
        totalCost: { priced: true, costUsd: 0.51, hasUnpriced: false },
        main: {
          conversationId: CONV_IDS.SUB_VERIFIER,
          turns: 1,
          steps: 11,
          isRunning: false,
          inputTokens: 92000,
          outputTokens: 14200,
          cacheReadTokens: 393800,
          thinkingOutputTokens: 8400,
          totalTokens: 500000,
          cacheHitRate: 0.81,
          lastTurnCacheHitRate: 0.86,
          avgTtftMs: 2100,
          p50TtftMs: 1950,
          outputSpeedTps: 112,
          latestSpeedTps: 116,
          peakSpeedTps: 129,
          e2eSpeedTps: 94,
          lastCallTimestampMs: nowMs - 65000,
          modelTimeMs: 96000,
          toolTimeMs: 8200,
          currentContextTokens: used,
          contextLimits: { compactionLimit: 512000, modelMax: 1000000 },
          shortModel: 'Neon',
          waterline: makeWaterline(used, limit, false),
          compaction: { compacted: true, count: 1, lastBeforeTokens: 420000, lastAfterTokens: 52000, lastSavedTokens: 368000 },
          primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (xhigh)' },
          usedModels: [
            { modelKey: 'gemini-4-neon', displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (xhigh)', shortModel: 'Neon', tokens: 500000 }
          ],
          contextTrend: [
            { tokens: 84000, compacted: false },
            { tokens: 245000, compacted: false },
            { tokens: 420000, compacted: false },
            { tokens: 52000, compacted: true, beforeTokens: 420000, afterTokens: 52000 },
            { tokens: used, compacted: false }
          ],
          contextTrendTotal: 5,
          cost: { priced: true, costUsd: 0.51 }
        },
        subagentSummary: { runningCount: 0, totalCount: 0, hasRunning: false, badgeText: '0', items: [] }
      };
    }

    const isCritical = scenario === 'critical';
    const isCompacted = scenario === 'compacted' || scenario === 'post-compact';
    const isEst = scenario === 'post-compact';
    const isOrch = scenario === 'orchestrator';
    const limit = 512000;
    const usedTok = isCritical ? 468000 : isEst ? 31400 : scenario === 'compacted' ? 148000 : 392000;

    const subItems = buildSubagentItems(scenario, nowMs);
    const runningCount = subItems.filter((i) => i.status === 'Running').length;
    const subTok = subItems.reduce((s, i) => s + i.totalTokens, 0);
    const subCost = Math.round(subItems.reduce((s, i) => s + (i.cost?.costUsd || 0), 0) * 100) / 100;
    const mainCost = isCritical ? 4.62 : 2.17;
    const mainTok = isCritical ? 5840000 : 2770000;

    const trendPoints = isCritical
      ? Array.from({ length: 64 }, (_, idx) => ({
          tokens: Math.round(90000 + (idx / 63) * (usedTok - 90000)),
          compacted: idx === 28,
          beforeTokens: idx === 28 ? 492000 : undefined,
          afterTokens: idx === 28 ? 64000 : undefined
        }))
      : isCompacted
        ? [
            { tokens: 128000, compacted: false },
            { tokens: 310000, compacted: false },
            { tokens: 494000, compacted: false },
            { tokens: 44000, compacted: true, beforeTokens: 494000, afterTokens: 44000 },
            { tokens: 286000, compacted: false },
            { tokens: 486000, compacted: false },
            { tokens: 31400, compacted: true, beforeTokens: 486000, afterTokens: 31400 },
            ...(isEst ? [] : [{ tokens: 94000, compacted: false }, { tokens: usedTok, compacted: false }])
          ]
        : [
            { tokens: 68000, compacted: false },
            { tokens: 124000, compacted: false },
            { tokens: 186000, compacted: false },
            { tokens: 242000, compacted: false },
            { tokens: 298000, compacted: false },
            { tokens: 344000, compacted: false },
            { tokens: usedTok, compacted: false }
          ];

    return {
      totalTokens: mainTok + subTok,
      totalCost: { priced: true, costUsd: Math.round((mainCost + subCost) * 100) / 100, hasUnpriced: false },
      main: {
        conversationId: CONV_IDS.MAIN,
        turns: isCritical ? 14 : 7,
        steps: isCritical ? 58 : 24,
        isRunning: isCritical,
        inputTokens: isCritical ? 610000 : 310000,
        outputTokens: isCritical ? 72000 : 34500,
        cacheReadTokens: isCritical ? 5158000 : 2425500,
        thinkingOutputTokens: isCritical ? 31400 : 18200,
        totalTokens: mainTok,
        cacheHitRate: isCritical ? 0.894 : 0.886,
        lastTurnCacheHitRate: isCritical ? 0.928 : 0.904,
        avgTtftMs: isCritical ? 1820 : 1450,
        p50TtftMs: isCritical ? 1560 : 1280,
        outputSpeedTps: isCritical ? 108 : 114,
        latestSpeedTps: isCritical ? 116 : 121,
        peakSpeedTps: 146,
        e2eSpeedTps: 93,
        cacheMissSurges: isCompacted ? 2 : 0,
        switchColdStarts: isOrch ? 1 : 0,
        lastCallTimestampMs: nowMs - (isCritical ? 6000 : scenario === 'compacted' ? 380000 : 48000),
        modelTimeMs: isCritical ? 342000 : 194000,
        toolTimeMs: isCritical ? 54800 : 28400,
        currentContextTokens: usedTok,
        contextLimits: { compactionLimit: limit, modelMax: 1000000 },
        waterline: makeWaterline(usedTok, limit, isEst),
        compaction: isCompacted
          ? { compacted: true, count: 2, pending: isEst, lastBeforeTokens: 486000, lastAfterTokens: 31400, lastSavedTokens: 454600 }
          : isCritical
            ? { compacted: true, count: 1, pending: false, lastBeforeTokens: 492000, lastAfterTokens: 64000, lastSavedTokens: 428000 }
            : { compacted: false, count: 0 },
        primaryModel: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (XHigh)' },
        usedModels: isOrch
          ? [
              { modelKey: 'gemini-4-neon', displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (XHigh)', shortModel: 'Neon', tokens: 1980000 },
              { modelKey: 'gemini-4-carbon', displayName: 'Gemini 4 Carbon', displayNameWithEffort: 'Gemini 4 Carbon (Medium)', shortModel: 'Carbon', tokens: 790000 }
            ]
          : [{ modelKey: 'gemini-4-neon', displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (XHigh)', shortModel: 'Neon', tokens: mainTok }],
        modelContexts: isOrch
          ? [
              {
                role: 'planner',
                label: 'Plan',
                model: { displayName: 'Gemini 4 Neon', displayNameWithEffort: 'Gemini 4 Neon (XHigh)' },
                usedTokens: usedTok,
                waterline: makeWaterline(usedTok, limit, false),
                compaction: { compacted: true, count: 1, lastBeforeTokens: 486000, lastAfterTokens: 42000 }
              },
              {
                role: 'execution',
                label: 'Exec',
                model: { displayName: 'Gemini 4 Carbon', displayNameWithEffort: 'Gemini 4 Carbon (Medium)' },
                usedTokens: 96000,
                waterline: makeWaterline(96000, limit, false),
                compaction: { compacted: true, count: 2, lastBeforeTokens: 440000, lastAfterTokens: 38000 }
              }
            ]
          : [],
        contextTrendRole: isOrch ? 'planner' : null,
        contextTrend: trendPoints,
        contextTrendTotal: isCritical ? 72 : trendPoints.length,
        cost: { priced: true, costUsd: mainCost }
      },
      subagentSummary: {
        runningCount,
        totalCount: subItems.length,
        hasRunning: runningCount > 0,
        badgeText: runningCount > 0 ? `${runningCount}/${subItems.length}` : `0/${subItems.length}`,
        subagentTokens: subTok,
        subagentCostUsd: subCost,
        subagentHasUnpriced: false,
        items: subItems
      }
    };
  }

  function buildContextBreakdown(conversationId, scenario = 'normal', nowMs = Date.now()) {
    const session = buildSessionSnapshot(conversationId, scenario, nowMs);
    const s = session.main;
    const wl = s.waterline;
    const used = wl.usedTokens;
    const limit = wl.contextLimit;
    const isEst = Boolean(wl.isEstimated);

    let rawCategories;
    if (conversationId === CONV_IDS.BTW) {
      rawCategories = [
        makeCat('system_prompt', 'System Prompt', 4620, {
          countLabel: '6 sections',
          items: [['identity', 120], ['artifacts', 1320], ['communication_style', 490], ['work_efficiently', 380]],
          moreCount: 2,
          moreTokens: 2310
        }),
        makeCat('skills', 'Skills', 3860, {
          countLabel: '25 loaded',
          isEstimated: true,
          items: [['docx', 410], ['planning-with-files-zh', 380], ['antigravity-guide', 290]],
          moreCount: 22,
          moreLabel: '+22 more (incl. guide)',
          moreTokens: 2780
        }),
        makeCat('rules', 'Rules', 720, { countLabel: '1 file', isEstimated: true, items: [['AGENTS.md', 720]] }),
        makeCat('builtin_tools', 'Built-in Tools', 6840, {
          countLabel: '14 read-only tools',
          items: [['read_file', 940], ['search_web', 620], ['ask_question', 510]],
          moreCount: 11,
          moreTokens: 4770
        }),
        makeCat('messages_outputs', 'Messages', 0, {
          countLabel: 'Parent fork + 2 turns',
          isEstimated: true,
          items: [['Forked parent context', 184200], ['Side-question turns (1..2)', 12760]]
        })
      ];
    } else if (conversationId === CONV_IDS.SUB_VERIFIER) {
      rawCategories = [
        makeCat('system_prompt', 'System Prompt', 3420, {
          countLabel: '5 sections',
          items: [['research_agent_prompt', 1480], ['guidelines', 610], ['work_efficiently', 410]],
          moreCount: 2,
          moreTokens: 920
        }),
        makeCat('rules', 'Rules', 720, { countLabel: '1 file', isEstimated: true, items: [['AGENTS.md', 720]] }),
        makeCat('builtin_tools', 'Built-in Tools', 5180, {
          countLabel: '9 research tools',
          items: [['read_file', 940], ['send_message', 490], ['update_focus', 430]],
          moreCount: 6,
          moreTokens: 3320
        }),
        makeCat('messages_outputs', 'Messages', 0, {
          countLabel: '11 steps (compacted 1×)',
          isEstimated: true,
          items: [['Checkpoint summary', 18400], ['Steps 7..11 (file reads & AST checks)', 80280]]
        })
      ];
    } else if (isEst) {
      rawCategories = [
        makeCat('system_prompt', 'System Prompt', 5120, {
          countLabel: '9 sections',
          isEstimated: true,
          items: [['artifacts', 1320], ['slash_commands', 615], ['guidelines', 410]],
          moreCount: 6,
          moreTokens: 2775
        }),
        makeCat('mcp_tools', 'MCP Tools', 240, {
          countLabel: '1 server',
          isEstimated: true,
          items: [['codegraph · 1 lazy', 128], ['MCP instructions', 112]]
        }),
        makeCat('subagents', 'Subagents', 2980, {
          countLabel: '4 agents',
          isEstimated: true,
          items: [['browser', 2040], ['Orchestration guide', 440], ['research', 260], ['self', 240]]
        }),
        makeCat('skills', 'Skills', 3860, {
          countLabel: '25 loaded',
          isEstimated: true,
          items: [['docx', 410], ['planning-with-files-zh', 380], ['antigravity-guide', 290]],
          moreCount: 22,
          moreLabel: '+22 more (incl. guide)',
          moreTokens: 2780
        }),
        makeCat('rules', 'Rules', 720, { countLabel: '1 file', isEstimated: true, items: [['AGENTS.md', 720]] }),
        makeCat('builtin_tools', 'Built-in Tools', 9480, {
          countLabel: '21 tools',
          isEstimated: true,
          items: [['swarm', 1820], ['update_steps', 811], ['search_marketplace', 703]],
          moreCount: 18,
          moreTokens: 6146
        }),
        makeCat('messages_outputs', 'Messages', 0, {
          countLabel: 'Checkpoint summary',
          isEstimated: true,
          items: [['Compaction checkpoint #2', 7600], ['Active user request', 1400]]
        })
      ];
    } else {
      rawCategories = [
        makeCat('system_prompt', 'System Prompt', 5120, {
          countLabel: '9 sections',
          items: [['artifacts', 1320], ['slash_commands', 615], ['messaging', 495], ['guidelines', 410], ['work_efficiently', 385]],
          moreCount: 4,
          moreTokens: 1895
        }),
        makeCat('mcp_tools', 'MCP Tools', 480, {
          countLabel: '1 server',
          isEstimated: true,
          items: [['codegraph · codegraph_explore (lazy)', 290], ['MCP server instructions', 190]]
        }),
        makeCat('subagents', 'Subagents', 2980, {
          countLabel: '4 agents',
          isEstimated: true,
          items: [['browser', 2040], ['Orchestration guide', 440], ['research', 260], ['self', 240]]
        }),
        makeCat('skills', 'Skills', 3860, {
          countLabel: '25 loaded',
          isEstimated: true,
          items: [['docx', 410], ['planning-with-files-zh', 380], ['antigravity-guide', 290], ['agy-customizations', 240], ['plugin', 220]],
          moreCount: 20,
          moreLabel: '+20 more (incl. guide)',
          moreTokens: 2320
        }),
        makeCat('plugins', 'Plugins', 1640, {
          countLabel: '8 shelves',
          items: [['Build with Google', 310], ['Cloud Hosting & Deployment', 265], ['Productivity & PM', 250]],
          moreCount: 5,
          moreTokens: 815
        }),
        makeCat('memories', 'Memories', 1180),
        makeCat('rules', 'Rules', 720, { countLabel: '1 file', isEstimated: true, items: [['AGENTS.md', 720]] }),
        makeCat('builtin_tools', 'Built-in Tools', 9480, {
          countLabel: '21 tools',
          items: [['swarm', 1820], ['update_steps', 811], ['search_marketplace', 703], ['run_workflow', 642], ['run_command', 580]],
          moreCount: 16,
          moreTokens: 4924
        }),
        makeCat('messages_outputs', 'Messages', 0, {
          countLabel: `${s.turns} turns · ${s.steps} steps`,
          isEstimated: true,
          items: [
            ['Tool outputs & file reads', Math.round(used * 0.62)],
            ['Assistant reasoning & edits', Math.round(used * 0.24)],
            ['User prompts & attachments', Math.round(used * 0.06)]
          ]
        })
      ];
    }

    const categories = finalizeCategories(rawCategories, used, limit, isEst);
    const remainingTokens = Math.max(0, limit - used);
    const remainingPercent = limit > 0 ? Math.round((remainingTokens / limit) * 1000) / 10 : 0;
    const hitRate = s.lastTurnCacheHitRate || s.cacheHitRate || 0.89;
    const cachedPromptTokens = Math.round(used * hitRate);

    return {
      breakdownAvailable: true,
      breakdownSource: isEst ? 'heuristic' : 'host',
      isEstimated: isEst,
      exactPromptTokens: used,
      compactionLimit: s.contextLimits?.compactionLimit || 512000,
      modelMaxLimit: s.contextLimits?.modelMax || 1000000,
      remainingTokens,
      remainingPercent,
      waterline: wl,
      promptSplit: isEst
        ? null
        : { cacheReadTokens: cachedPromptTokens, inputTokens: Math.max(0, used - cachedPromptTokens), cacheHitRate: hitRate },
      categories
    };
  }

  function buildUsageReport(planKey = 'ultra20', { period = '7D', selectedDateKey = null } = {}, nowMs = Date.now()) {
    const tier = PLAN_PRESETS[planKey] || PLAN_PRESETS.ultra20;
    const scale = tier.usageScale;
    const heatmap = Array.from({ length: 30 }, (_, idx) => {
      const d = new Date(nowMs - (29 - idx) * 86400000).toISOString().slice(0, 10);
      const pattern = (idx * 7 + 3) % 5;
      const tok = Math.round(pattern * 4800000 * scale);
      return {
        dateKey: d,
        totalTokens: tok,
        costUsd: tok > 0 ? Math.round(tok * 0.00000052 * 100) / 100 : 0,
        hasUnpriced: planKey === 'team' && idx === 28,
        level: pattern
      };
    });

    const periodMult = period === 'ALL' ? 3.8 : period === '30D' ? 2.4 : 1;
    const selectedDay = selectedDateKey ? heatmap.find((h) => h.dateKey === selectedDateKey) : null;
    const baseTokens = selectedDay ? Math.max(420000, selectedDay.totalTokens) : Math.round(96400000 * scale * periodMult);
    const estUsd = Math.round(baseTokens * 0.00000054 * 100) / 100;

    return {
      profile: { ...tier.profile },
      data: {
        today: { totalTokens: tier.todayTokens },
        summary: {
          tokens: baseTokens,
          estUsd,
          hasUnpriced: planKey === 'team',
          dailyAvgTokens: Math.round(baseTokens / (period === 'ALL' ? 45 : period === '30D' ? 30 : 7)),
          avgPerChatTokens: Math.round(4820000 * Math.max(0.25, scale)),
          activeDailyTimeMs: Math.round(5400000 * Math.min(1.6, Math.max(0.3, scale)))
        },
        heatmap,
        byModel: [
          { displayName: 'Gemini 4 Neon', totalTokens: Math.round(baseTokens * 0.68), costUsd: Math.round(estUsd * 0.74 * 100) / 100, isPriced: true },
          { displayName: 'Gemini 4 Carbon', totalTokens: Math.round(baseTokens * 0.22), costUsd: Math.round(estUsd * 0.16 * 100) / 100, isPriced: true },
          {
            displayName: planKey === 'team' ? 'Internal Custom Router' : 'Claude Sonnet 4.6',
            totalTokens: Math.round(baseTokens * 0.1),
            costUsd: planKey === 'team' ? null : Math.round(estUsd * 0.1 * 100) / 100,
            isPriced: planKey !== 'team'
          }
        ],
        topSessions: [
          {
            title: selectedDateKey ? `Session on ${selectedDateKey} · HUD refinement` : 'agy-pitot HUD telemetry & clean-room architecture',
            primaryModel: { displayName: 'Gemini 4 Neon' },
            subagentCount: 4,
            totalTokens: Math.round(baseTokens * 0.28),
            costUsd: Math.round(estUsd * 0.31 * 100) / 100,
            isPriced: true,
            hasUnpriced: false
          },
          {
            title: 'Chromium SkiaGraphite Vulkan SVG damage analysis',
            primaryModel: { displayName: 'Gemini 4 Neon' },
            subagentCount: 2,
            totalTokens: Math.round(baseTokens * 0.17),
            costUsd: Math.round(estUsd * 0.19 * 100) / 100,
            isPriced: true,
            hasUnpriced: false
          },
          {
            title: 'Protobuf CortexStepCheckpoint & streaming TPS audit',
            primaryModel: { displayName: 'Gemini 4 Carbon' },
            subagentCount: 1,
            totalTokens: Math.round(baseTokens * 0.11),
            costUsd: Math.round(estUsd * 0.09 * 100) / 100,
            isPriced: true,
            hasUnpriced: false
          }
        ]
      }
    };
  }

  return {
    CONV_IDS,
    PLAN_PRESETS,
    buildQuotaSnapshot,
    buildSessionSnapshot,
    buildContextBreakdown,
    buildUsageReport
  };
});
