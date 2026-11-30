'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const session = require('../src/core/session');

test('session: computeSessionStats skips 0-token calls and aggregates metrics accurately', () => {
  const stats = session.computeSessionStats({
    conversationId: 'main-1',
    title: 'Test Session',
    turns: 3,
    contextLimit: 1000000,
    calls: [
      // aborted 0-token call should be skipped
      { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, modelDisplayName: 'Gemini 4 Carbon (Medium)' },
      {
        timestampMs: Date.parse('2026-11-24T10:00:00+08:00'),
        modelDisplayName: 'Gemini 4 Carbon (Medium)',
        usage: { input_tokens: '10000', output_tokens: '500', cache_read_tokens: '30000' },
        timeToFirstToken: '2.0s',
        streamingDuration: '5.0s'
      },
      {
        timestampMs: Date.parse('2026-11-24T10:01:00+08:00'),
        modelDisplayName: 'Gemini 4 Hydrogen (High)', // switched mid-session; still billed as Carbon!
        usage: { inputTokens: 20000, outputTokens: 1500, cacheReadTokens: 70000 },
        ttftMs: 4000,
        streamingMs: 15000
      }
    ]
  });

  assert.equal(stats.turns, 3);
  assert.equal(stats.steps, 2);
  assert.equal(stats.inputTokens, 30000);
  assert.equal(stats.outputTokens, 2000);
  assert.equal(stats.cacheReadTokens, 100000);
  assert.equal(stats.totalTokens, 132000);
  assert.ok(Math.abs(stats.cacheHitRate - 100000 / 130000) < 1e-9);
  assert.equal(stats.avgTtftMs, 3000);
  // weighted speed = 2000 / (20s) = 100 tok/s
  assert.equal(stats.outputSpeedTps, 100);
  assert.equal(stats.modelTimeMs, 26000);
  assert.equal(stats.currentContextTokens, 90000);
  assert.equal(stats.waterline.percent, 9);
  assert.equal(stats.waterline.level, 'green');
  assert.equal(stats.primaryModel.modelKey, 'gemini-4-carbon');
  assert.equal(stats.cost.priced, true);
  // Carbon Nov rate: (30000*2 + 100000*0.10 + 2000*10) / 1e6 = (60000 + 10000 + 20000)/1e6 = 0.09
  assert.ok(Math.abs(stats.cost.costUsd - 0.09) < 1e-9);
});

test('session: combineSessionWithSubagents aggregates running/done/error and mixed pricing', () => {
  const mainStats = session.computeSessionStats({
    conversationId: 'main-1',
    turns: 2,
    calls: [
      {
        timestampMs: Date.parse('2026-11-24T10:00:00+08:00'),
        modelDisplayName: 'Gemini 4 Carbon (Medium)',
        inputTokens: 100000,
        outputTokens: 10000,
        cacheReadTokens: 0
      }
    ]
  });

  const sub1 = {
    ...session.computeSessionStats({
      conversationId: 'sub-1',
      title: 'PDF Verifier',
      calls: [
        {
          timestampMs: Date.parse('2026-11-24T10:01:00+08:00'),
          modelDisplayName: 'Gemini 4 Hydrogen (High)',
          inputTokens: 100000,
          outputTokens: 10000,
          cacheReadTokens: 0
        }
      ]
    }),
    kind: 'subagent',
    status: 'CASCADE_RUN_STATUS_RUNNING'
  };

  const sub2 = {
    ...session.computeSessionStats({
      conversationId: 'sub-2',
      title: 'Experimental Worker',
      calls: [
        {
          timestampMs: Date.parse('2026-11-24T10:02:00+08:00'),
          modelDisplayName: 'Custom Experimental Model (High)',
          inputTokens: 50000,
          outputTokens: 5000,
          cacheReadTokens: 0
        }
      ]
    }),
    kind: 'workflow',
    status: 'CASCADE_RUN_STATUS_IDLE',
    lastStepHasError: true
  };

  const combinedEmpty = session.combineSessionWithSubagents(mainStats, []);
  assert.equal(combinedEmpty.subagentSummary.badgeText, '0');

  const combined = session.combineSessionWithSubagents(mainStats, [sub1, sub2]);
  assert.equal(combined.totalTokens, 110000 + 110000 + 55000);
  assert.equal(combined.subagentSummary.runningCount, 1);
  assert.equal(combined.subagentSummary.totalCount, 2);
  assert.equal(combined.subagentSummary.badgeText, '1/2');
  assert.equal(combined.subagentSummary.items[0].status, 'Running');
  assert.equal(combined.subagentSummary.items[1].status, 'Error');
  assert.equal(combined.totalCost.priced, true);
  assert.equal(combined.totalCost.hasUnpriced, true);
  assert.equal(combined.totalCost.unpricedTokens, 55000);
  // main Carbon (0.2 + 0.1 = 0.3) + sub1 Hydrogen (0.15 + 0.075 = 0.225) = 0.525
  assert.ok(Math.abs(combined.totalCost.costUsd - 0.525) < 1e-9);

  // Automatic contextLimit resolution from chatStartMetadata.contextWindowMetadata.maxContextTokens
  const autoCtx = session.computeSessionStats({
    conversationId: 'auto-ctx',
    calls: [
      {
        chatModel: {
          modelDisplayName: 'Gemini 4 Neon (XHigh)',
          usage: { inputTokens: 16000, cacheReadTokens: 240000 },
          chatStartMetadata: { contextWindowMetadata: { maxContextTokens: 512000 } }
        }
      }
    ]
  });
  assert.equal(autoCtx.waterline.contextLimit, 512000);
  assert.equal(autoCtx.waterline.percent, 50);
  assert.equal(autoCtx.waterline.level, 'orange');
  assert.equal(autoCtx.compaction.compacted, false);
  assert.equal(autoCtx.compaction.count, 0);
});

test('session: computeSessionStats tracks 0x, 1x, 3x compaction and checkpoint-only state', () => {
  const oneCompact = session.computeSessionStats({
    conversationId: 'c-1x',
    checkpointCount: 1,
    calls: [
      {
        chatModel: {
          modelDisplayName: 'Gemini 4 Neon (XHigh)',
          usage: { inputTokens: 14867, cacheReadTokens: 500000 },
          chatStartMetadata: { checkpointIndex: -1, contextWindowMetadata: { maxContextTokens: 512000 } }
        }
      },
      {
        chatModel: {
          modelDisplayName: 'Gemini 4 Neon (XHigh)',
          usage: { inputTokens: 23014, cacheReadTokens: 0 },
          chatStartMetadata: {
            startStepIndex: 44,
            contextWindowMetadata: {
              truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT',
              maxContextTokens: 512000
            }
          }
        }
      }
    ]
  });
  assert.equal(oneCompact.compaction.compacted, true);
  assert.equal(oneCompact.compaction.count, 1);
  assert.equal(oneCompact.compaction.lastBeforeTokens, 514867);
  assert.equal(oneCompact.compaction.lastAfterTokens, 23014);
  assert.equal(oneCompact.compaction.lastTruncationReason, 'TRUNCATION_REASON_MAX_TOKEN_LIMIT');
  assert.equal(oneCompact.compaction.lastStartStepIndex, 44);

  const threeCompacts = session.computeSessionStats({
    conversationId: 'c-3x',
    checkpointCount: 3,
    calls: [
      { chatModel: { usage: { inputTokens: 164300, cacheReadTokens: 0 }, chatStartMetadata: { checkpointIndex: -1 } } },
      { chatModel: { usage: { inputTokens: 21220, cacheReadTokens: 0 }, chatStartMetadata: { startStepIndex: 44, contextWindowMetadata: { truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT' } } } },
      { chatModel: { usage: { inputTokens: 17348, cacheReadTokens: 500000 }, chatStartMetadata: { startStepIndex: 44 } } },
      { chatModel: { usage: { inputTokens: 26617, cacheReadTokens: 0 }, chatStartMetadata: { startStepIndex: 159, checkpointIndex: 1, contextWindowMetadata: { truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT' } } } },
      { chatModel: { usage: { inputTokens: 14867, cacheReadTokens: 500000 }, chatStartMetadata: { startStepIndex: 159, checkpointIndex: 1 } } },
      { chatModel: { usage: { inputTokens: 23014, cacheReadTokens: 0 }, chatStartMetadata: { startStepIndex: 208, checkpointIndex: 2, contextWindowMetadata: { truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT' } } } }
    ]
  });
  assert.equal(threeCompacts.compaction.compacted, true);
  assert.equal(threeCompacts.compaction.count, 3);
  assert.equal(threeCompacts.compaction.lastBeforeTokens, 514867);
  assert.equal(threeCompacts.compaction.lastAfterTokens, 23014);
  assert.equal(threeCompacts.compaction.lastStartStepIndex, 208);

  const cpOnly = session.computeSessionStats({
    conversationId: 'c-cp-only',
    checkpointCount: 1,
    calls: [{ chatModel: { usage: { inputTokens: 400000, cacheReadTokens: 0 } } }]
  });
  assert.equal(cpOnly.compaction.compacted, true);
  assert.equal(cpOnly.compaction.count, 1);
  assert.equal(cpOnly.compaction.lastBeforeTokens, null);
  assert.equal(cpOnly.compaction.lastAfterTokens, null);
});


test('session: pickFirstValidModel short-circuits to first valid call and falls back cleanly', () => {
  const model1 = session.pickFirstValidModel([
    { inputTokens: 0, outputTokens: 0, modelDisplayName: 'Gemini 4 Carbon (Medium)' },
    { inputTokens: 100, outputTokens: 20, modelDisplayName: 'Gemini 4 Hydrogen (High)' },
    { inputTokens: 500, outputTokens: 50, modelDisplayName: 'Gemini 4 Neon (XHigh)' }
  ]);
  assert.equal(model1.modelKey, 'gemini-4-hydrogen');

  const fallback = session.pickFirstValidModel([
    { inputTokens: 0, outputTokens: 0, modelDisplayName: 'Gemini 4 Carbon (Medium)' },
    { inputTokens: 0, outputTokens: 0, modelDisplayName: 'Gemini 4 Neon (XHigh)' }
  ]);
  assert.equal(fallback.modelKey, 'gemini-4-carbon');

  assert.equal(session.pickFirstValidModel([]).modelKey, 'unknown');
});

test('session: anti-spike TPS, post-compact pending estimate, and multi-model orchestrator contexts', () => {
  // Short stream burst (<500ms & <20 tok) falls back to ttft + streamingMs
  const tpsStats = session.computeSessionStats({
    conversationId: 'tps-1',
    calls: [
      {
        modelDisplayName: 'Gemini 4 Carbon (Medium)',
        inputTokens: 1000,
        outputTokens: 10,
        cacheReadTokens: 0,
        ttftMs: 1980,
        streamingMs: 20
      }
    ]
  });
  assert.equal(tpsStats.outputSpeedTps, 5);

  // Pending post-compact estimate when completed checkpoint idx > max gen step idx
  const pendingStats = session.computeSessionStats({
    conversationId: 'cp-pending',
    checkpointCount: 1,
    latestCheckpoint: { idx: 20, tokens: 2400 },
    contextLimit: 100000,
    calls: [
      {
        stepIndices: [10],
        modelDisplayName: 'Gemini 4 Carbon (Medium)',
        inputTokens: 80000,
        outputTokens: 500,
        cacheReadTokens: 0,
        contextBreakdown: {
          items: [
            { label: 'System Prompt', tokens: 6000 },
            { label: 'Messages', tokens: 74000 }
          ]
        }
      }
    ]
  });
  assert.equal(pendingStats.currentContextTokens, 8400);
  assert.equal(pendingStats.waterline.isEstimated, true);
  assert.equal(pendingStats.compaction.pending, true);
  assert.equal(pendingStats.compaction.pendingTokens, 8400);

  // Single-model returns empty modelContexts; multi-model Orchestrator returns Plan + Exec
  assert.deepEqual(tpsStats.modelContexts, []);

  const orchStats = session.computeSessionStats({
    conversationId: 'orch-1',
    contextLimit: 1000000,
    calls: [
      {
        role: 'planner',
        modelDisplayName: 'Gemini 4 Neon (XHigh)',
        inputTokens: 10000,
        outputTokens: 200,
        cacheReadTokens: 40000,
        maxContextTokens: 1000000
      },
      {
        role: 'execution',
        modelDisplayName: 'Gemini 4 Carbon (Medium)',
        inputTokens: 5000,
        outputTokens: 300,
        cacheReadTokens: 15000,
        maxContextTokens: 512000
      }
    ]
  });
  assert.equal(orchStats.modelContexts.length, 2);
  assert.equal(orchStats.modelContexts[0].label, 'Plan');
  assert.equal(orchStats.modelContexts[0].usedTokens, 50000);
  assert.equal(orchStats.modelContexts[1].label, 'Exec');
  assert.equal(orchStats.modelContexts[1].usedTokens, 20000);
  assert.equal(orchStats.modelContexts[1].waterline.contextLimit, 512000);

  // Extended speed & secondary session stats + subagent rollup metrics
  const ts1 = Date.parse('2026-11-26T00:00:00+08:00');
  const ts2 = Date.parse('2026-11-26T00:10:00+08:00');
  const richMain = session.computeSessionStats({
    conversationId: 'rich-main',
    calls: [
      {
        timestampMs: ts1,
        modelDisplayName: 'Gemini 4 Carbon (Medium)',
        inputTokens: 1000,
        outputTokens: 100,
        cacheReadTokens: 9000,
        thinkingOutputTokens: 40,
        ttftMs: 500,
        streamingMs: 1000
      },
      {
        timestampMs: ts2,
        modelDisplayName: 'Gemini 4 Carbon (Medium)',
        inputTokens: 500,
        outputTokens: 50,
        cacheReadTokens: 9500,
        thinkingOutputTokens: 25,
        ttftMs: 300,
        streamingMs: 2000
      }
    ]
  });
  assert.equal(richMain.peakSpeedTps, 100);
  assert.equal(richMain.latestSpeedTps, 25);
  assert.equal(richMain.thinkingOutputTokens, 65);
  assert.equal(richMain.lastCallTimestampMs, ts2);

  const rolled = session.combineSessionWithSubagents(richMain, [
    {
      ...richMain,
      conversationId: 'sub-rich',
      title: 'Worker',
      normalizedStatus: 'Done'
    }
  ]);
  assert.equal(rolled.subagentSummary.subagentTokens, richMain.totalTokens);
  assert.ok(rolled.subagentSummary.subagentCostUsd > 0);
  assert.equal(rolled.subagentSummary.items[0].steps, 2);
  assert.ok(Math.abs(rolled.subagentSummary.items[0].cacheHitRate - 0.925) < 1e-9);
  assert.equal(rolled.subagentSummary.items[0].outputSpeedTps, 50);
});

test('session: shortModelName, interval-merged toolTimeMs, MAD outlier guard, surge counters, and contextTrend', () => {
  assert.equal(session.shortModelName('Gemini 4 Carbon (Medium)'), 'Carbon');
  assert.equal(session.shortModelName('Claude Sonnet 4.6 (High)'), 'Sonnet 4.6');
  assert.equal(session.shortModelName('Gemini 3.5 Flash'), '3.5 Flash');

  // Overlapping intervals [1000, 3000] and [2000, 5000] -> 4000ms; disjoint [6000, 7000] -> +1000ms = 5000ms
  assert.equal(
    session.mergeIntervalsMs([[1000, 3000], [2000, 5000], [6000, 7000]]),
    5000
  );
  assert.equal(session.median([100, 500, 300]), 300);

  // 5 sustained calls ~50 t/s + 1 short <1000ms outlier burst -> MAD quarantines spike using ttft + stream
  const calls = [];
  for (let i = 0; i < 5; i++) {
    calls.push({
      modelDisplayName: 'Gemini 4 Neon (XHigh)',
      role: 'planner',
      inputTokens: 1000,
      cacheReadTokens: 9000,
      outputTokens: 100,
      ttftMs: 500,
      streamingMs: 2000 // 50 t/s
    });
  }
  calls.push({
    modelDisplayName: 'Gemini 4 Carbon (Medium)',
    role: 'execution',
    startStepIndex: 20,
    inputTokens: 120000, // large surge (>=100K) + planner->execution switch cold-start (0 cache read)
    cacheReadTokens: 0,
    outputTokens: 25,
    ttftMs: 2000,
    streamingMs: 25 // without MAD guard 25/0.025=1000 t/s! With MAD falls back to 2025ms -> ~12.3 t/s
  });

  const stats = session.computeSessionStats({
    conversationId: 'mad-test',
    turns: 2,
    isRunning: true,
    toolIntervals: [[1000, 3000], [2500, 5000]],
    calls
  });

  assert.equal(stats.shortModel, 'Neon');
  assert.equal(stats.isRunning, true);
  assert.equal(stats.toolTimeMs, 4000);
  assert.equal(stats.p50TtftMs, 500);
  assert.equal(stats.lastTurnCacheHitRate, 0);
  assert.equal(stats.cacheMissSurges, 1);
  assert.equal(stats.switchColdStarts, 1);
  assert.ok(stats.peakSpeedTps < 100, `expected MAD outlier quarantine, got peak ${stats.peakSpeedTps}`);
  assert.equal(stats.contextTrend.length, 5);
  assert.equal(stats.contextTrendTotal, 5);
  assert.equal(stats.contextTrendRole, 'planner');
  assert.equal(stats.usedModels.length, 2);
  assert.equal(stats.compaction.count, 0);
  assert.equal(stats.compaction.lastSavedTokens, null);

  const manyCalls = Array.from({ length: 80 }, (_, idx) => ({
    modelDisplayName: 'Gemini 4 Neon (High)',
    inputTokens: 1000 + idx * 100,
    cacheReadTokens: 5000,
    outputTokens: 50
  }));
  const windowedStats = session.computeSessionStats({ conversationId: 'windowed-trend', calls: manyCalls });
  assert.equal(windowedStats.contextTrend.length, 64);
  assert.equal(windowedStats.contextTrendTotal, 80);
});

test('session: RPC timestamp recovery, SQLite fallbackLastCallTimestampMs, and hidden-thinking / buffered 8990 t/s spike prevention', () => {
  const isoTs = '2026-11-28T07:15:00Z';
  const expectedIsoMs = Date.parse(isoTs);

  // 1. normalizeCall extracts chatStartMetadata.createdAt (ISO string or seconds/nanos object)
  const rpcIsoStats = session.computeSessionStats({
    conversationId: 'rpc-iso-ts',
    calls: [
      {
        chatModel: {
          modelDisplayName: 'Gemini 4 Neon (XHigh)',
          usage: { inputTokens: 2000, cacheReadTokens: 18000, outputTokens: 120 },
          chatStartMetadata: { createdAt: isoTs },
          timeToFirstToken: '1.2s',
          streamingDuration: '2.0s'
        }
      }
    ]
  });
  assert.equal(rpcIsoStats.lastCallTimestampMs, expectedIsoMs);

  // 2. When RPC ChatModel lacks timestamps completely, fallbackLastCallTimestampMs from SQLite steps backfills it
  const fallbackMs = 1795850100000;
  const rpcFallbackStats = session.computeSessionStats({
    conversationId: 'rpc-step-fallback',
    fallbackLastCallTimestampMs: fallbackMs,
    calls: [
      {
        chatModel: {
          modelDisplayName: 'Gemini 4 Neon (XHigh)',
          usage: { inputTokens: 2000, cacheReadTokens: 18000, outputTokens: 120 },
          timeToFirstToken: '1.2s',
          streamingDuration: '2.0s'
        }
      }
    ]
  });
  assert.equal(rpcFallbackStats.lastCallTimestampMs, fallbackMs);

  // Empty session with 0 valid calls does NOT fabricate lastCallTimestampMs from step 0 user input
  const emptyWithFallback = session.computeSessionStats({
    conversationId: 'empty-with-step',
    fallbackLastCallTimestampMs: fallbackMs,
    calls: []
  });
  assert.equal(emptyWithFallback.lastCallTimestampMs, null);

  // 3. Hidden-thinking tool call (8990 outputTokens = 8940 thinking + 50 tool args, buffered inside 90s TTFT + 1s stream)
  //    must subtract thinking tokens (50 t/s) instead of reporting Peak Speed: 8990 t/s!
  const spikeCalls = [
    {
      modelDisplayName: 'Gemini 4 Neon (XHigh)',
      inputTokens: 4000,
      cacheReadTokens: 80000,
      outputTokens: 120,
      thinkingOutputTokens: 0,
      ttftMs: 1200,
      streamingMs: 2000 // 60 t/s sustained
    },
    {
      modelDisplayName: 'Gemini 4 Neon (XHigh)',
      inputTokens: 2000,
      cacheReadTokens: 84000,
      outputTokens: 8990,
      thinkingOutputTokens: 8940,
      responseOutputTokens: 0,
      ttftMs: 90000,
      streamingMs: 1000 // only post-thinking 50 tokens streamed in 1s -> 50 t/s, NOT 8990 t/s!
    },
    {
      modelDisplayName: 'Gemini 4 Neon (XHigh)',
      inputTokens: 1500,
      cacheReadTokens: 92000,
      outputTokens: 4495,
      thinkingOutputTokens: 0,
      ttftMs: 500,
      streamingMs: 0 // unstreamed whole-turn 500ms fallback -> quarantined from sustained peak!
    }
  ];
  const antiSpike = session.computeSessionStats({
    conversationId: 'anti-spike-8990',
    calls: spikeCalls
  });
  assert.equal(antiSpike.peakSpeedTps, 60);

  // 4. Buffered >=1s flush after long TTFT (ttftMs >= 3x streamingMs) is MAD-quarantined across sustained sessions
  const bufferedFlushCalls = Array.from({ length: 5 }, () => ({
    modelDisplayName: 'Gemini 4 Neon (XHigh)',
    inputTokens: 1000,
    cacheReadTokens: 50000,
    outputTokens: 130,
    ttftMs: 1500,
    streamingMs: 2000 // 65 t/s
  }));
  bufferedFlushCalls.push({
    modelDisplayName: 'Gemini 4 Neon (XHigh)',
    inputTokens: 1000,
    cacheReadTokens: 60000,
    outputTokens: 8990,
    ttftMs: 60000,
    streamingMs: 1000 // buffered flush after 60s wait
  });
  const madLongTtft = session.computeSessionStats({
    conversationId: 'mad-long-ttft',
    calls: bufferedFlushCalls
  });
  assert.equal(madLongTtft.peakSpeedTps, 65);
});

test('session: role-aware compaction avoids truncation inflation, cross-role delta mixing, double-counting, and Exec phase reset false positives', () => {
  // 1. Consecutive truncationReason flags on full window count as 1 run (fallback), never 4x; and when hard checkpoint=1 exists, count stays 1
  const truncStats = session.computeSessionStats({
    conversationId: 'trunc-dedup',
    checkpointCount: 1,
    calls: [
      { inputTokens: 450000, cacheReadTokens: 0, outputTokens: 100 },
      { inputTokens: 480000, cacheReadTokens: 0, outputTokens: 100, truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT' },
      { inputTokens: 490000, cacheReadTokens: 0, outputTokens: 100, truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT' },
      { inputTokens: 495000, cacheReadTokens: 0, outputTokens: 100, truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT' }
    ]
  });
  assert.equal(truncStats.compaction.count, 1);
  assert.equal(truncStats.compaction.truncated, true);

  const truncFallbackOnly = session.computeSessionStats({
    conversationId: 'trunc-fallback',
    checkpointCount: 0,
    calls: [
      { inputTokens: 450000, cacheReadTokens: 0, outputTokens: 100 },
      { inputTokens: 480000, cacheReadTokens: 0, outputTokens: 100, truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT' },
      { inputTokens: 485000, cacheReadTokens: 0, outputTokens: 100, truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT' }
    ]
  });
  assert.equal(truncFallbackOnly.compaction.count, 1);

  // 2. Orchestrator: interleaved Plan/Exec never mixes before->after, never double-counts divergent startStepIndex,
  //    ignores small Exec phase resets, detects real Exec compaction independently, and builds Plan-only contextTrend
  const orch = session.computeSessionStats({
    conversationId: 'orch-compaction',
    checkpointCount: 1,
    calls: [
      { role: 'planner', modelDisplayName: 'Gemini 4 Neon (High)', inputTokens: 200000, cacheReadTokens: 280000, outputTokens: 500 },
      // Intervening Exec call right before Plan compacts (must NOT pollute Plan's beforeTokens=480K!)
      { role: 'execution', modelDisplayName: 'Gemini 4 Carbon (Medium)', inputTokens: 20000, cacheReadTokens: 40000, outputTokens: 400 },
      // Small Exec phase reset with new startStepIndex (60K -> 42K, drop 18K < 30K, no checkpoint/trunc) -> NOT Exec compaction
      { role: 'execution', modelDisplayName: 'Gemini 4 Carbon (Medium)', startStepIndex: 12, inputTokens: 12000, cacheReadTokens: 30000, outputTokens: 300 },
      // Planner compacts from 480K -> 45K at startStepIndex 40, checkpointIndex 0
      { role: 'planner', modelDisplayName: 'Gemini 4 Neon (High)', startStepIndex: 40, checkpointIndex: 0, inputTokens: 45000, cacheReadTokens: 0, outputTokens: 600, truncationReason: 'TRUNCATION_REASON_MAX_TOKEN_LIMIT' },
      // Exec grows to 420K and later undergoes a real in-role compaction to 40K at startStepIndex 88 (distinct from Plan's 40)
      { role: 'execution', modelDisplayName: 'Gemini 4 Carbon (Medium)', startStepIndex: 42, inputTokens: 20000, cacheReadTokens: 400000, outputTokens: 400 },
      { role: 'execution', modelDisplayName: 'Gemini 4 Carbon (Medium)', startStepIndex: 88, inputTokens: 40000, cacheReadTokens: 0, outputTokens: 300 },
      { role: 'planner', modelDisplayName: 'Gemini 4 Neon (High)', startStepIndex: 40, checkpointIndex: 0, inputTokens: 15000, cacheReadTokens: 50000, outputTokens: 500 }
    ]
  });

  // Main count reflects 1 session-level compaction (NOT double-counted by Exec's startStepIndex 12/42/88)
  assert.equal(orch.compaction.count, 1);
  // Same-role Plan delta: 480K -> 45K (saved 435K), NOT Exec's 42K or 60K
  assert.equal(orch.compaction.lastBeforeTokens, 480000);
  assert.equal(orch.compaction.lastAfterTokens, 45000);
  assert.equal(orch.compaction.lastSavedTokens, 435000);

  // Per-role modelContexts compaction: Plan = 1x, Exec = 1x (only the real 420K -> 40K compaction, not the 60K -> 42K phase reset)
  assert.equal(orch.modelContexts.length, 2);
  assert.equal(orch.modelContexts[0].label, 'Plan');
  assert.equal(orch.modelContexts[0].compaction.count, 1);
  assert.equal(orch.modelContexts[1].label, 'Exec');
  assert.equal(orch.modelContexts[1].compaction.count, 1);
  assert.equal(orch.modelContexts[1].compaction.lastBeforeTokens, 420000);
  assert.equal(orch.modelContexts[1].compaction.lastAfterTokens, 40000);

  // Context trend contains strictly the 3 Plan calls with no Exec sawtooth
  assert.equal(orch.contextTrendRole, 'planner');
  assert.equal(orch.contextTrend.length, 3);
  assert.deepEqual(
    orch.contextTrend.map((p) => p.tokens),
    [480000, 45000, 65000]
  );
  assert.equal(orch.contextTrend[1].compacted, true);
  assert.equal(orch.contextTrend[1].beforeTokens, 480000);

  // Distinct usedModels captures Neon + Carbon
  assert.deepEqual(
    orch.usedModels.map((m) => m.shortModel),
    ['Neon', 'Carbon']
  );
});

test('combineSessionWithSubagents preserves enriched model effort, turns, timing, compaction, and unpriced flag', () => {
  const mainStats = session.computeSessionStats({
    conversationId: 'main-1',
    turns: 1,
    calls: [
      {
        modelDisplayName: 'Gemini 4 Neon (High)',
        pricingModel: 'MODEL_GEMINI_4_NEON',
        inputTokens: 1000,
        outputTokens: 200,
        cacheReadTokens: 8000,
        ttftMs: 400,
        streamingMs: 2000
      }
    ]
  });

  const subPriced = session.computeSessionStats({
    conversationId: 'sub-1',
    title: 'Code Reviewer',
    turns: 3,
    toolIntervals: [[1000, 4000]],
    calls: [
      {
        modelDisplayName: 'Gemini 4 Neon (High)',
        pricingModel: 'MODEL_GEMINI_4_NEON',
        startStepIndex: 0,
        inputTokens: 5000,
        outputTokens: 500,
        cacheReadTokens: 20000,
        ttftMs: 500,
        streamingMs: 5000
      },
      {
        modelDisplayName: 'Gemini 4 Neon (High)',
        pricingModel: 'MODEL_GEMINI_4_NEON',
        startStepIndex: 8,
        inputTokens: 3000,
        outputTokens: 300,
        cacheReadTokens: 10000,
        ttftMs: 300,
        streamingMs: 3000
      }
    ]
  });

  const subUnpriced = session.computeSessionStats({
    conversationId: 'sub-2',
    title: 'Unknown Worker',
    turns: 1,
    calls: [
      {
        modelDisplayName: 'Custom Experimental',
        inputTokens: 1000,
        outputTokens: 100,
        cacheReadTokens: 0,
        ttftMs: 200,
        streamingMs: 1000
      }
    ]
  });

  const combined = session.combineSessionWithSubagents(mainStats, [
    { ...subPriced, normalizedStatus: 'Done', swarmRole: 'reviewer' },
    { ...subUnpriced, normalizedStatus: 'Running' }
  ]);

  assert.equal(combined.subagentSummary.subagentHasUnpriced, true);
  assert.equal(combined.subagentSummary.items[0].modelDisplayNameWithEffort, 'Gemini 4 Neon (high)');
  assert.equal(combined.subagentSummary.items[0].turns, 3);
  assert.equal(combined.subagentSummary.items[0].inputTokens, 8000);
  assert.equal(combined.subagentSummary.items[0].outputTokens, 800);
  assert.equal(combined.subagentSummary.items[0].cacheReadTokens, 30000);
  assert.equal(combined.subagentSummary.items[0].avgTtftMs, 400);
  assert.equal(combined.subagentSummary.items[0].modelTimeMs, 8800);
  assert.equal(combined.subagentSummary.items[0].toolTimeMs, 3000);
  assert.equal(combined.subagentSummary.items[0].compaction.count, 1);
  assert.equal(combined.subagentSummary.items[1].cost.priced, false);
});

test('session: computeMaxGenStepIdx parses string/number stepIndices and post-compact total matches computeContextBreakdown exactly', () => {
  const context = require('../src/core/context');

  // Handles numeric strings from ProtoJSON and ignores null/empty values (never treats null as 0)
  assert.equal(session.computeMaxGenStepIdx([{ startStepIndex: null, stepIndices: [] }]), -1);
  assert.equal(
    session.computeMaxGenStepIdx([
      { stepIndices: ['12', '414'], chatModel: { chatStartMetadata: { startStepIndex: '315' } } }
    ]),
    414
  );

  // Genuine post-compact where raw host breakdown total (170,000) != exactPromptTokens (164,333):
  // session.computeSessionStats and context.computeContextBreakdown must agree to the exact single token!
  const chatModel = {
    stepIndices: [234],
    modelDisplayName: 'Gemini 4 Neon (High)',
    usage: { inputTokens: 4333, outputTokens: 200, cacheReadTokens: 160000 },
    contextBreakdown: {
      items: [
        { label: 'System Prompt', tokens: 12000 },
        { label: 'Tools', tokens: 18323 },
        { label: 'Messages', tokens: 139677 }
      ]
    }
  };
  const cp = { idx: 235, tokens: 2151 };
  const stats = session.computeSessionStats({
    conversationId: 'post-compact-parity',
    checkpointCount: 1,
    latestCheckpoint: cp,
    contextLimit: 256000,
    calls: [chatModel]
  });
  const bd = context.computeContextBreakdown(chatModel, {
    contextLimit: 256000,
    postCompact: cp
  });
  assert.equal(stats.waterline.isEstimated, true);
  assert.equal(bd.waterline.isEstimated, true);
  assert.equal(stats.currentContextTokens, bd.exactPromptTokens);
  assert.deepEqual(stats.waterline, bd.waterline);
});

test('session: pairs visible responseOutputTokens with streamingMs, quarantines retryInfos & short tool windows, and deduplicates responseId', () => {
  // 1. Long thinking phase (4,000 tok in 18s TTFT) + 200 visible responseOutputTokens in 2s streamingMs:
  //    streaming decode speed MUST be 200 / 2s = 100 t/s (NOT 4200 / 2s = 2100 t/s!)
  const thinkingStats = session.computeSessionStats({
    conversationId: 'thinking-tps',
    calls: [
      {
        modelDisplayName: 'Gemini 4 Neon (XHigh)',
        usage: {
          inputTokens: 20000,
          cacheReadTokens: 80000,
          outputTokens: 4200,
          thinkingOutputTokens: 4000,
          responseOutputTokens: 200,
          responseId: 'resp-think-1'
        },
        ttftMs: 18000,
        streamingMs: 2000
      },
      // Duplicate pagination record with identical responseId must NOT double-count tokens, steps, or cost
      {
        modelDisplayName: 'Gemini 4 Neon (XHigh)',
        usage: {
          inputTokens: 20000,
          cacheReadTokens: 80000,
          outputTokens: 4200,
          thinkingOutputTokens: 4000,
          responseOutputTokens: 200,
          responseId: 'resp-think-1'
        },
        ttftMs: 18000,
        streamingMs: 2000
      }
    ]
  });
  assert.equal(thinkingStats.steps, 1);
  assert.equal(thinkingStats.outputTokens, 4200);
  assert.equal(thinkingStats.thinkingOutputTokens, 4000);
  assert.equal(thinkingStats.outputSpeedTps, 100);
  assert.equal(thinkingStats.peakSpeedTps, 100);
  assert.equal(thinkingStats.latestSpeedTps, 100);
  assert.equal(thinkingStats.e2eSpeedTps, 210); // 4200 / 20s

  // 2. Pure thinking / tool-only turn (responseOutputTokens = 0, thinkingOutputTokens === outputTokens) uses wholeTurnMs
  const pureThinkStats = session.computeSessionStats({
    conversationId: 'pure-think',
    calls: [
      {
        modelDisplayName: 'Gemini 4 Neon (XHigh)',
        usage: {
          inputTokens: 10000,
          outputTokens: 1500,
          thinkingOutputTokens: 1500,
          responseOutputTokens: 0
        },
        ttftMs: 9500,
        streamingMs: 500
      }
    ]
  });
  assert.equal(pureThinkStats.outputSpeedTps, 150); // 1500 / 10s (NOT 1500 / 0.5s = 3000 t/s)

  // 3. Multi-attempt retryInfos ambiguity is excluded from streaming t/s while preserving tokens/cost/e2e
  const retryStats = session.computeSessionStats({
    conversationId: 'retry-ambiguous',
    calls: [
      {
        modelDisplayName: 'Gemini 4 Neon (High)',
        usage: { inputTokens: 5000, outputTokens: 200, responseOutputTokens: 200, messageId: 'msg-clean-1' },
        ttftMs: 1000,
        streamingMs: 2000 // clean 100 t/s
      },
      {
        modelDisplayName: 'Gemini 4 Neon (High)',
        usage: { inputTokens: 6000, outputTokens: 400, responseOutputTokens: 400, messageId: 'msg-retry-2' },
        ttftMs: 2000,
        streamingMs: 500, // would be 800 t/s if unquarantined!
        retryInfos: [
          { error: 'UNAVAILABLE', usage: { outputTokens: 50 } },
          { usage: { outputTokens: 400 } }
        ]
      }
    ]
  });
  assert.equal(retryStats.steps, 2);
  assert.equal(retryStats.outputTokens, 600);
  assert.equal(retryStats.outputSpeedTps, 100);
  assert.equal(retryStats.peakSpeedTps, 100);
  assert.equal(retryStats.latestSpeedTps, 100);

  // 4. Single-call short tool-waiting window spike (ttftMs=10000, streamingMs=520, 25 tok) falls back to wholeTurnMs even without 5 MAD calls
  const shortWindowStats = session.computeSessionStats({
    conversationId: 'short-tool-win',
    calls: [
      {
        modelDisplayName: 'Gemini 4 Carbon (Medium)',
        inputTokens: 4000,
        outputTokens: 25,
        ttftMs: 10000,
        streamingMs: 520
      }
    ]
  });
  assert.ok(shortWindowStats.outputSpeedTps < 5, `expected wholeTurnMs fallback, got ${shortWindowStats.outputSpeedTps}`);

  // 5. Tail-only executionModelEnum (stripped from earlier SQLite rows) propagates across session for modelContexts & Plan/Exec roles
  const tailExecOrch = session.computeSessionStats({
    conversationId: 'tail-exec-orch',
    calls: [
      {
        modelNum: 1537,
        modelDisplayName: 'Orchestrator (Neon)',
        responseModel: 'gemini-pro-orchestrator-neon',
        inputTokens: 12000,
        cacheReadTokens: 60000,
        outputTokens: 300
      },
      {
        modelNum: 1669,
        modelDisplayName: 'Gemini 4 Hydrogen (Orchestrator)',
        responseModel: 'gemini-flash-worker-agy',
        inputTokens: 8000,
        cacheReadTokens: 20000,
        outputTokens: 500
      },
      {
        modelNum: 1537,
        modelDisplayName: 'Orchestrator (Neon)',
        responseModel: 'gemini-pro-orchestrator-neon',
        executionModelEnum: 1669,
        inputTokens: 5000,
        cacheReadTokens: 80000,
        outputTokens: 400
      }
    ]
  });
  assert.equal(tailExecOrch.modelContexts.length, 2);
  assert.equal(tailExecOrch.modelContexts[0].label, 'Plan');
  assert.equal(tailExecOrch.modelContexts[0].usedTokens, 85000);
  assert.equal(tailExecOrch.modelContexts[1].label, 'Exec');
  assert.equal(tailExecOrch.modelContexts[1].usedTokens, 28000);

  // Same-family planner and execution modelKey skips duplicate Plan/Exec split cleanly
  const sameFamilyOrch = session.computeSessionStats({
    conversationId: 'same-family-orch',
    calls: [
      { role: 'planner', modelDisplayName: 'Gemini 4 Neon (High)', inputTokens: 10000, outputTokens: 200 },
      { role: 'execution', modelDisplayName: 'Gemini 4 Neon (Low)', inputTokens: 8000, outputTokens: 200 }
    ]
  });
  assert.deepEqual(sameFamilyOrch.modelContexts, []);
});
