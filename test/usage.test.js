'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const usage = require('../src/core/usage');

test('usage: 7D/30D/ALL summary, heatmap levels, By Model, Top 3 rollup, and day selection', () => {
  const nowMs = Date.parse('2026-11-24T15:00:00+08:00');
  const sessions = [
    {
      conversationId: 'root-a',
      rootConversationId: 'root-a',
      isChild: false,
      title: 'Main Task A',
      lastModifiedMs: Date.parse('2026-11-24T10:00:00+08:00'),
      calls: [
        {
          timestampMs: Date.parse('2026-11-24T10:00:00+08:00'),
          modelDisplayName: 'Gemini 4 Carbon (Medium)',
          inputTokens: 100000,
          outputTokens: 10000,
          cacheReadTokens: 0,
          ttftMs: 1000,
          streamingMs: 4000
        }
      ]
    },
    {
      conversationId: 'child-a-wf',
      rootConversationId: 'root-a',
      isChild: true,
      title: 'Workflow Batch 1',
      lastModifiedMs: Date.parse('2026-11-24T10:05:00+08:00'),
      calls: [
        {
          timestampMs: Date.parse('2026-11-24T10:05:00+08:00'),
          modelDisplayName: 'Gemini 4 Hydrogen (High)',
          inputTokens: 200000,
          outputTokens: 20000,
          cacheReadTokens: 0,
          ttftMs: 2000,
          streamingMs: 5000
        }
      ]
    },
    {
      conversationId: 'root-b',
      rootConversationId: 'root-b',
      isChild: false,
      title: 'Big Old Task B',
      lastModifiedMs: Date.parse('2026-11-10T10:00:00+08:00'),
      calls: [
        {
          timestampMs: Date.parse('2026-11-10T10:00:00+08:00'),
          modelDisplayName: 'Gemini 4 Neon (XHigh)',
          inputTokens: 500000,
          outputTokens: 50000,
          cacheReadTokens: 0,
          ttftMs: 3000,
          streamingMs: 7000
        }
      ]
    },
    {
      conversationId: 'root-c',
      rootConversationId: 'root-c',
      isChild: false,
      title: 'Mid Task C',
      lastModifiedMs: Date.parse('2026-11-22T12:00:00+08:00'),
      calls: [
        {
          timestampMs: Date.parse('2026-11-22T12:00:00+08:00'),
          modelDisplayName: 'Claude Opus 5.5 (High)',
          inputTokens: 50000,
          outputTokens: 5000,
          cacheReadTokens: 0,
          ttftMs: 1000,
          streamingMs: 2000
        }
      ]
    },
    {
      conversationId: 'root-u',
      rootConversationId: 'root-u',
      isChild: false,
      title: 'Unpriced Old Task',
      lastModifiedMs: Date.parse('2026-11-12T10:00:00+08:00'),
      calls: [
        {
          timestampMs: Date.parse('2026-11-12T10:00:00+08:00'),
          modelDisplayName: 'Custom Experimental Model (High)',
          inputTokens: 100000,
          outputTokens: 10000,
          cacheReadTokens: 0,
          ttftMs: 1000,
          streamingMs: 1000
        }
      ]
    }
  ];

  const r7 = usage.computeUsageReport(sessions, { period: '7D', nowMs });
  assert.equal(r7.range.days, 7);
  assert.equal(r7.today.totalTokens, 330000);
  assert.equal(r7.summary.tokens, 330000 + 55000);
  assert.equal(r7.summary.inputTokens, 350000);
  assert.equal(r7.summary.outputTokens, 35000);
  assert.equal(r7.summary.cacheReadTokens, 0);
  assert.equal(r7.summary.cacheHitRate, 0);
  assert.equal(r7.summary.modelTimeMs, 15000);
  assert.equal(r7.summary.activeChats, 2); // root-a (with child) + root-c
  assert.equal(r7.summary.activeDays, 2);
  assert.equal(r7.summary.dailyAvgTokens, (330000 + 55000) / 2);
  // Fixed trailing 30-day heatmap invariant across 7D / 30D / ALL
  assert.equal(r7.heatmap.length, 30);
  assert.equal(r7.heatmap.find((d) => d.dateKey === '2026-11-24').level, 3);
  assert.equal(r7.heatmap.find((d) => d.dateKey === '2026-11-10').level, 4);
  assert.equal(r7.topSessions[0].conversationId, 'root-a');
  assert.equal(r7.topSessions[0].mainTokens, 110000);
  assert.equal(r7.topSessions[0].subagentTokens, 220000);
  assert.equal(r7.topSessions[0].subagentCount, 1);

  const sumByModel7 = r7.byModel.reduce((s, m) => s + m.totalTokens, 0);
  assert.equal(sumByModel7, r7.summary.tokens);

  // Clicking 2026-11-22 scopes BOTH Top 3 AND By Model to that day only
  const rDay = usage.computeUsageReport(sessions, {
    period: '7D',
    nowMs,
    selectedDateKey: '2026-11-22'
  });
  assert.equal(rDay.topSessions.length, 1);
  assert.equal(rDay.topSessions[0].conversationId, 'root-c');
  assert.equal(rDay.byModel.length, 1);
  assert.equal(rDay.byModel[0].modelKey, 'claude-opus-5-5');
  assert.equal(rDay.byModel[0].totalTokens, 55000);
  assert.equal(rDay.byModel[0].shareRatio, 1);

  // Clicking a day >7 days ago (2026-11-10) works directly and prices Gemini 4 Neon
  const rOldDay = usage.computeUsageReport(sessions, {
    period: '30D',
    nowMs,
    selectedDateKey: '2026-11-10'
  });
  assert.equal(rOldDay.topSessions.length, 1);
  assert.equal(rOldDay.topSessions[0].conversationId, 'root-b');
  assert.equal(rOldDay.byModel[0].modelKey, 'gemini-4-neon');
  assert.equal(rOldDay.byModel[0].isPriced, true);
  // 0.5*3 + 0.05*15 = 1.5 + 0.75 = 2.25
  assert.ok(Math.abs(rOldDay.byModel[0].costUsd - 2.25) < 1e-9);

  // 30D includes root-b (Neon, priced) and root-u (unpriced)
  const r30 = usage.computeUsageReport(sessions, { period: '30D', nowMs });
  assert.equal(r30.range.days, 30);
  assert.equal(r30.summary.tokens, 385000 + 550000 + 110000);
  assert.equal(r30.summary.hasUnpriced, true);
  assert.equal(r30.summary.unpricedTokens, 110000);
  assert.equal(r30.summary.dailyAvgTokens, (385000 + 550000 + 110000) / 4);
  assert.equal(r30.topSessions[0].conversationId, 'root-b');
  assert.deepEqual(r7.heatmap, r30.heatmap);

  // ALL starts from 2026-11-10 -> 15 days, while heatmap remains fixed 30 days
  const rAll = usage.computeUsageReport(sessions, { period: 'ALL', nowMs });
  assert.equal(rAll.range.startKey, '2026-11-10');
  assert.equal(rAll.range.days, 15);
  assert.deepEqual(rAll.heatmap, r30.heatmap);
});


test('usage: resolves root title and primaryModel when child appears before parent on selectedDateKey', () => {
  const nowMs = Date.parse('2026-11-24T15:00:00+08:00');
  const sessions = [
    {
      conversationId: 'child-first',
      rootConversationId: 'root-later',
      isChild: true,
      title: 'Subtask',
      lastModifiedMs: nowMs,
      calls: [
        {
          timestampMs: nowMs,
          modelDisplayName: 'Gemini 4 Hydrogen (High)',
          inputTokens: 10000,
          outputTokens: 1000,
          cacheReadTokens: 0
        }
      ]
    },
    {
      conversationId: 'root-later',
      rootConversationId: 'root-later',
      isChild: false,
      title: 'Parent Root Title',
      lastModifiedMs: Date.parse('2026-11-20T10:00:00+08:00'),
      calls: [
        {
          timestampMs: Date.parse('2026-11-20T10:00:00+08:00'),
          modelDisplayName: 'Gemini 4 Neon (XHigh)',
          inputTokens: 5000,
          outputTokens: 500,
          cacheReadTokens: 0
        }
      ]
    }
  ];

  const report = usage.computeUsageReport(sessions, {
    period: '7D',
    nowMs,
    selectedDateKey: '2026-11-24'
  });
  assert.equal(report.topSessions.length, 1);
  assert.equal(report.topSessions[0].conversationId, 'root-later');
  assert.equal(report.topSessions[0].title, 'Parent Root Title');
  assert.equal(report.topSessions[0].primaryModel.modelKey, 'gemini-4-neon');
});

test('usage: computePoolCycleUsage aggregates local tokens & Est. cost per pool strictly since Last reset', () => {
  const nowMs = Date.parse('2026-11-26T17:00:00+08:00');
  const geminiResetMs = Date.parse('2026-11-26T16:08:00+08:00');

  const pools = [
    { poolKey: 'gemini_main', weeklyCycle: { lastResetAtMs: geminiResetMs } },
    { poolKey: 'claude_3p', weeklyCycle: { lastResetAtMs: null } }
  ];

  const sessions = [
    {
      conversationId: 'gem-1',
      rootConversationId: 'gem-1',
      isChild: false,
      calls: [
        // Before Last reset -> must be excluded
        {
          timestampMs: geminiResetMs - 60_000,
          modelDisplayName: 'Gemini 4 Neon (High)',
          inputTokens: 900_000,
          outputTokens: 100_000,
          cacheReadTokens: 0
        },
        // After Last reset -> included in gemini_main
        {
          timestampMs: geminiResetMs + 10 * 60_000,
          modelDisplayName: 'Gemini 4 Neon (High)',
          inputTokens: 500_000,
          outputTokens: 50_000,
          cacheReadTokens: 0
        }
      ]
    },
    {
      conversationId: 'gem-sub-carbon',
      rootConversationId: 'gem-1',
      isChild: true,
      calls: [
        // Gemini Carbon rolls up into gemini_main when no dedicated gemini_carbon pool exists
        {
          timestampMs: geminiResetMs + 20 * 60_000,
          modelDisplayName: 'Gemini 4 Carbon (Medium)',
          inputTokens: 200_000,
          outputTokens: 20_000,
          cacheReadTokens: 0
        }
      ]
    },
    {
      conversationId: 'claude-1',
      rootConversationId: 'claude-1',
      isChild: false,
      calls: [
        {
          timestampMs: geminiResetMs + 15 * 60_000,
          modelDisplayName: 'Claude Opus 5.5 (High)',
          inputTokens: 300_000,
          outputTokens: 30_000,
          cacheReadTokens: 0
        }
      ]
    }
  ];

  const byPool = usage.computePoolCycleUsage(pools, sessions, { nowMs });
  const gemUsage = byPool.get('gemini_main');
  assert.equal(gemUsage.sinceMs, geminiResetMs);
  assert.equal(gemUsage.totalTokens, 550_000 + 220_000);
  assert.equal(gemUsage.callCount, 2);
  assert.equal(gemUsage.isPriced, true);
  assert.equal(gemUsage.hasUnpriced, false);
  assert.ok(gemUsage.costUsd > 0);

  // Claude pool has lastResetAtMs === null -> untouched cycle -> 0 usage
  const claudeUsage = byPool.get('claude_3p');
  assert.equal(claudeUsage.sinceMs, null);
  assert.equal(claudeUsage.totalTokens, 0);
  assert.equal(claudeUsage.costUsd, null);
});
