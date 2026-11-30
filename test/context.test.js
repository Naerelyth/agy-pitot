'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const context = require('../src/core/context');

test('context: computeContextWaterline enforces green/orange/red thresholds', () => {
  assert.equal(context.computeContextWaterline(490000, 1000000).level, 'green');
  assert.equal(context.computeContextWaterline(500000, 1000000).level, 'orange');
  assert.equal(context.computeContextWaterline(794000, 1000000).level, 'orange');
  assert.equal(context.computeContextWaterline(800000, 1000000).level, 'red');
  assert.equal(context.computeContextWaterline(10000, null).level, 'unknown');
});

test('context: classifyPromptSection separates skills, rules, subagents, plugins, memories, and mcp_tools without merges', () => {
  assert.equal(context.classifyPromptSection({ tokenType: 1, title: 'identity' }), 'system_prompt');
  assert.equal(context.classifyPromptSection({ tokenType: 6, title: 'subagents' }), 'subagents');
  assert.equal(context.classifyPromptSection({ tokenType: 9, title: 'featured_plugins' }), 'plugins');
  assert.equal(context.classifyPromptSection({ tokenType: 3, title: 'user_rules' }), 'rules');
  assert.equal(context.classifyPromptSection({ tokenType: 5, title: 'skills' }), 'skills');
  assert.equal(context.classifyPromptSection({ tokenType: 4, title: 'mcp_servers' }), 'mcp_tools');
  // Legacy sessions mark skills/user_rules/subagents/plugins/memories as tokenType=1
  assert.equal(context.classifyPromptSection({ tokenType: 1, title: 'skills' }), 'skills');
  assert.equal(context.classifyPromptSection({ tokenType: 1, title: 'user_rules' }), 'rules');
  assert.equal(context.classifyPromptSection({ tokenType: 1, title: 'subagents' }), 'subagents');
  assert.equal(context.classifyPromptSection({ tokenType: 1, title: 'featured_plugins' }), 'plugins');
  assert.equal(context.classifyPromptSection({ tokenType: 1, title: 'memories' }), 'memories');
  // RPC JSON string enums
  assert.equal(context.classifyPromptSection({ token_type: 'TOKEN_TYPE_MCP_TOOLS', title: 'mcp' }), 'mcp_tools');
  assert.equal(context.classifyPromptSection({ token_type: 'TOKEN_TYPE_SUBAGENTS', title: 'subagents' }), 'subagents');
  assert.equal(context.classifyPromptSection({ token_type: 'TOKEN_TYPE_PLUGINS', title: 'plugins' }), 'plugins');
  assert.equal(context.classifyPromptSection({ token_type: 'TOKEN_TYPE_MEMORIES', title: 'memories' }), 'memories');
});

test('context: computeContextBreakdown handles msgNumTokens > exactPromptTokens without negatives or & merges', () => {
  const res = context.computeContextBreakdown(
    {
      usage: { inputTokens: 10000, cacheReadTokens: 200000 }, // exact = 210,000
      promptSections: [
        { title: 'identity', content: 'A'.repeat(4000), tokenType: 1 },
        { title: 'skills', content: 'B'.repeat(4000), tokenType: 5 },
        { title: 'user_rules', content: 'R'.repeat(3000), tokenType: 3 },
        { title: 'subagents', content: 'C'.repeat(4000), tokenType: 6 },
        { title: 'featured_plugins', content: 'P'.repeat(2000), tokenType: 9 }
      ],
      tools: [
        { name: 'read_file', description: 'D'.repeat(2000), jsonSchemaString: '{}', serverName: '' },
        { name: 'mcp_query', description: 'E'.repeat(2000), jsonSchemaString: '{}', serverName: 'zotero' }
      ],
      messagePrompts: [
        { source: 'CHAT_MESSAGE_SOURCE_USER', numTokens: 40000 },
        { source: 'CHAT_MESSAGE_SOURCE_TOOL', numTokens: 200000 } // deliberately exceeds exactPromptTokens!
      ]
    },
    { contextLimit: 1000000 }
  );

  assert.equal(res.isEstimated, true);
  assert.equal(res.breakdownAvailable, true);
  assert.equal(res.exactPromptTokens, 210000);
  assert.equal(res.waterline.percent, 21);
  assert.equal(res.waterline.level, 'green');

  const sumTokens = res.categories.reduce((s, c) => s + c.tokens, 0);
  assert.equal(sumTokens, 210000);
  for (const cat of res.categories) {
    assert.ok(cat.tokens >= 0, `${cat.key} should be non-negative`);
    assert.equal(cat.label.includes('&'), false, `${cat.label} must not merge categories with &`);
  }
  assert.deepEqual(
    res.categories.map((c) => c.key),
    ['system_prompt', 'mcp_tools', 'subagents', 'skills', 'plugins', 'rules', 'builtin_tools', 'messages_outputs']
  );
  assert.equal(res.categories.find((c) => c.key === 'messages_outputs').label, 'Messages');
  assert.ok(res.categories.find((c) => c.key === 'messages_outputs').children.some((c) => c.label === 'Tool Outputs'));
  assert.ok(res.categories.find((c) => c.key === 'skills').tokens > 0);
  assert.ok(res.categories.find((c) => c.key === 'rules').tokens > 0);
  assert.ok(res.categories.find((c) => c.key === 'subagents').tokens > 0);
  assert.ok(res.categories.find((c) => c.key === 'plugins').tokens > 0);
  assert.ok(res.categories.find((c) => c.key === 'mcp_tools').tokens > 0);
});

test('context: computeContextBreakdown marks unavailable when payload missing', () => {
  const res = context.computeContextBreakdown({ usage: { inputTokens: 5000, cacheReadTokens: 10000 } });
  assert.equal(res.breakdownAvailable, false);
  assert.equal(res.categories[0].tokens, null);
});

test('context: enforces >1.15x limit sanity guard, host breakdown priority, and post-compact estimate', () => {
  // Slight overflow (<1.15x) stays intact, massive mismatch (>1.15x) drops bogus limit
  const slightOverflow = context.computeContextWaterline(514900, 512000);
  assert.equal(slightOverflow.contextLimit, 512000);
  assert.equal(slightOverflow.level, 'red');

  const mismatch = context.computeContextWaterline(500000, 200000);
  assert.equal(mismatch.contextLimit, null);
  assert.equal(mismatch.percent, null);
  assert.equal(mismatch.level, 'unknown');

  const hostRes = context.computeContextBreakdown(
    {
      usage: { inputTokens: 20000, cacheReadTokens: 80000 },
      contextBreakdown: {
        items: [
          { label: 'System Prompt', tokens: 10000, children: [] },
          { label: 'Skills & Rules', tokens: 5000, children: [] },
          {
            label: 'Tools',
            tokens: 15000,
            children: [
              { label: 'MCP Tools', tokens: 9000 },
              { label: 'Built-in Tools', tokens: 6000 }
            ]
          },
          { label: 'Messages', tokens: 70000, children: [] }
        ]
      }
    },
    { contextLimit: 1000000 }
  );
  assert.equal(hostRes.breakdownAvailable, true);
  assert.equal(hostRes.breakdownSource, 'host');
  assert.equal(hostRes.isEstimated, false);
  assert.equal(hostRes.categories.find((c) => c.key === 'mcp_tools').tokens, 9000);
  assert.equal(hostRes.categories.find((c) => c.key === 'builtin_tools').tokens, 6000);
  assert.equal(hostRes.categories.find((c) => c.key === 'messages_outputs').tokens, 70000);
  assert.equal(hostRes.categories.find((c) => c.key === 'messages_outputs').windowPercent, 7.0);
  assert.equal(hostRes.remainingTokens, 900000);
  assert.equal(hostRes.remainingPercent, 90.0);
  assert.equal(hostRes.promptSplit.cacheReadTokens, 80000);
  assert.equal(hostRes.promptSplit.inputTokens, 20000);
  assert.ok(Math.abs(hostRes.promptSplit.cacheHitRate - 0.8) < 1e-9);

  // Post-compact scaling keeps fixed system/tools overhead and replaces messages with checkpoint estimate
  const postCompactRes = context.computeContextBreakdown(
    {
      usage: { inputTokens: 20000, cacheReadTokens: 80000 },
      contextBreakdown: {
        items: [
          { label: 'System Prompt', tokens: 10000 },
          { label: 'Skills & Rules', tokens: 5000 },
          { label: 'Messages', tokens: 85000 }
        ]
      }
    },
    { contextLimit: 1000000, postCompact: { idx: 50, tokens: 3000 } }
  );
  assert.equal(postCompactRes.isEstimated, true);
  assert.equal(postCompactRes.waterline.isEstimated, true);
  assert.equal(postCompactRes.exactPromptTokens, 18000);
  assert.equal(postCompactRes.promptSplit, null);
  assert.equal(postCompactRes.remainingTokens, 982000);
  assert.equal(postCompactRes.categories.find((c) => c.key === 'messages_outputs').tokens, 3000);
});

test('context: granular host breakdown splits skills from System Prompt and preserves distinct non-zero categories', () => {
  const granular = context.computeContextBreakdown(
    {
      usage: { inputTokens: 10000, cacheReadTokens: 90000 }, // exact = 100000
      contextBreakdown: {
        items: [
          { label: 'Messages', tokens: 60000 },
          {
            label: 'System Prompt',
            tokens: 15000,
            children: [
              { label: 'identity', tokens: 9000 },
              { label: 'skills', tokens: 6000 }
            ]
          },
          { label: 'Rules', tokens: 4000 },
          { label: 'Subagents', tokens: 3000 },
          { label: 'Plugins', tokens: 2000 },
          { label: 'Memories', tokens: 1000 },
          { label: 'Built-in Tools', tokens: 10000 },
          { label: 'MCP Tools', tokens: 5000 }
        ]
      }
    },
    { contextLimit: 512000, compactionLimit: 256000, modelMaxLimit: 1000000 }
  );

  assert.equal(granular.breakdownSource, 'host');
  assert.equal(granular.isEstimated, false);
  assert.equal(granular.compactionLimit, 256000);
  assert.equal(granular.modelMaxLimit, 1000000);
  assert.deepEqual(
    granular.categories.map((c) => c.key),
    ['system_prompt', 'mcp_tools', 'subagents', 'skills', 'plugins', 'rules', 'memories', 'builtin_tools', 'messages_outputs']
  );
  assert.equal(granular.categories.find((c) => c.key === 'system_prompt').tokens, 9000);
  assert.equal(granular.categories.find((c) => c.key === 'skills').tokens, 6000);
  assert.equal(granular.categories.find((c) => c.key === 'rules').tokens, 4000);
  assert.equal(granular.categories.find((c) => c.key === 'subagents').tokens, 3000);
  assert.equal(granular.categories.find((c) => c.key === 'plugins').tokens, 2000);
  assert.equal(granular.categories.find((c) => c.key === 'memories').tokens, 1000);
  assert.equal(granular.categories.reduce((sum, c) => sum + c.tokens, 0), 100000);
});

test('context: extracts Antigravity RPC tokenBreakdown.groups, StreamAgentStateUpdates tokenGroups, Unspecified -> Other, and GetTokenBase drilldown', () => {
  const tokenBaseChildren = context.extractTokenBaseChildren({
    customizationTokenBase: {
      totalTokens: 12000,
      groups: [
        {
          name: 'Rules',
          type: 'TOKEN_TYPE_RULES',
          numTokens: 6000,
          children: [{ name: '/home/moon/.gemini/config/AGENTS.md', numTokens: 6000 }]
        },
        {
          name: 'Skills',
          type: 'TOKEN_TYPE_SKILLS',
          numTokens: 6000,
          children: [{ name: 'tdd', numTokens: 4000 }, { name: 'write-spec', numTokens: 2000 }]
        }
      ]
    }
  });

  const rpcRes = context.computeContextBreakdown(
    {
      usage: { inputTokens: 10000, cacheReadTokens: 90000 },
      chatStartMetadata: {
        contextWindowMetadata: {
          estimatedTokensUsed: 100000,
          maxContextTokens: 512000,
          tokenBreakdown: {
            groups: [
              { name: 'System Prompt', type: 'TOKEN_TYPE_SYSTEM_PROMPT', numTokens: 5000 },
              { name: 'Mcp Tools', type: 'TOKEN_TYPE_MCP_TOOLS', numTokens: 1000 },
              { name: 'Subagents', type: 'TOKEN_TYPE_SUBAGENTS', numTokens: 2000 },
              { name: 'Skills', type: 'TOKEN_TYPE_SKILLS', numTokens: 6000 },
              { name: 'Plugins', type: 'TOKEN_TYPE_PLUGINS', numTokens: 1500 },
              { name: 'Rules', type: 'TOKEN_TYPE_RULES', numTokens: 6000 },
              { name: 'Tools', type: 'TOKEN_TYPE_TOOLS', numTokens: 8000 },
              { name: 'Chat Messages', type: 'TOKEN_TYPE_CHAT_MESSAGES', numTokens: 70000 },
              { name: 'Unspecified', type: '', numTokens: 500 }
            ]
          }
        }
      }
    },
    { tokenBaseChildren }
  );

  assert.equal(rpcRes.breakdownSource, 'host');
  assert.equal(rpcRes.isEstimated, false);
  assert.equal(rpcRes.categories.length, 9);
  for (const cat of rpcRes.categories) {
    assert.equal(cat.label.includes('&'), false);
  }
  assert.deepEqual(
    rpcRes.categories.map((c) => c.key),
    ['system_prompt', 'mcp_tools', 'subagents', 'skills', 'plugins', 'rules', 'other', 'builtin_tools', 'messages_outputs']
  );
  assert.equal(rpcRes.categories.find((c) => c.key === 'messages_outputs').label, 'Messages');
  assert.equal(rpcRes.categories.find((c) => c.key === 'other').label, 'Other');
  assert.equal(rpcRes.categories.find((c) => c.key === 'rules').children[0].label, 'AGENTS.md');
  assert.equal(rpcRes.categories.find((c) => c.key === 'skills').children.length, 2);

  // StreamAgentStateUpdates tokenGroups format
  const streamRes = context.computeContextBreakdown({
    usage: { inputTokens: 5000, cacheReadTokens: 45000 },
    contextWindowUsage: {
      estimatedTokensUsed: 50000,
      maxContextTokens: 256000,
      tokenGroups: [
        { name: 'System Prompt', type: 'TOKEN_TYPE_SYSTEM_PROMPT', numTokens: 4000 },
        { name: 'Skills', type: 'TOKEN_TYPE_SKILLS', numTokens: 3000 },
        { name: 'Rules', type: 'TOKEN_TYPE_RULES', numTokens: 2000 },
        { name: 'Chat Messages', type: 'TOKEN_TYPE_CHAT_MESSAGES', numTokens: 41000 }
      ]
    }
  });
  assert.equal(streamRes.breakdownSource, 'host');
  assert.deepEqual(
    streamRes.categories.map((c) => c.key),
    ['system_prompt', 'skills', 'rules', 'messages_outputs']
  );
  assert.equal(streamRes.categories.find((c) => c.key === 'skills').tokens, 3000);
  assert.equal(streamRes.categories.find((c) => c.key === 'rules').tokens, 2000);
});

test('context: preserves physical prompt order across defaults and post-compact tail insertion', () => {
  assert.deepEqual(
    context.CONTEXT_CATEGORIES.map((c) => c.key),
    ['system_prompt', 'mcp_tools', 'subagents', 'skills', 'plugins', 'rules', 'memories', 'builtin_tools', 'messages_outputs']
  );

  const postCompactWithoutInitialMessages = context.computeContextBreakdown(
    {
      usage: { inputTokens: 5000, cacheReadTokens: 15000 },
      contextBreakdown: {
        items: [
          { label: 'Built-in Tools', tokens: 10000 },
          { label: 'Rules', tokens: 2000 },
          { label: 'Skills', tokens: 4000 },
          { label: 'System Prompt', tokens: 4000 }
        ]
      }
    },
    { contextLimit: 512000, postCompact: { idx: 12, tokens: 3500 } }
  );

  assert.deepEqual(
    postCompactWithoutInitialMessages.categories.map((c) => c.key),
    ['system_prompt', 'skills', 'rules', 'builtin_tools', 'messages_outputs']
  );
  assert.equal(postCompactWithoutInitialMessages.categories.at(-1).tokens, 3500);
  assert.equal(postCompactWithoutInitialMessages.exactPromptTokens, 23500);
});

test('context: parses promptSections drilldowns, aggregates Messages step buckets, and enforces closed-loop overflow accounting', () => {
  const skillsBody = [
    '<skills>',
    'You can use specialized skills to help you with complex tasks.',
    'Available skills:',
    ...Array.from({ length: 8 }, (_, i) => `- skill-${i + 1} (/path/skill-${i + 1}/SKILL.md): ${'S'.repeat((8 - i) * 60)}`),
    '</skills>'
  ].join('\n');

  const subagentsBody = [
    '<subagents>',
    '## Invoking Subagents',
    'General orchestration guidance '.repeat(12),
    'Available subagents:',
    '- self: Inherits parent tools.',
    '- research: Read-only research agent.',
    '- browser: ' + 'Browser UI automation rules '.repeat(30),
    '- image-generator: Generates images.',
    '',
    'After launching a subagent, do NOT poll.',
    '</subagents>'
  ].join('\n');

  const mcpBody = [
    '<mcp_servers>',
    'Each MCP server has a directory:',
    '```',
    '# <serverName>',
    'Eager:',
    '<toolName>',
    'Lazy:',
    '<toolName>',
    '```',
    '# codegraph',
    'Lazy:',
    'codegraph_explore',
    '</mcp_servers>'
  ].join('\n');

  const pluginsBody = [
    '<featured_plugins>',
    'When a plugin fits, suggest it.',
    'Shelves, each as "name: description":',
    'Google Workspace: Docs and Sheets.\n- Google Docs (id/gdocs): Read docs.',
    'Developer Tools: APIs and services.\n- Auth0 (id/auth0): Auth setup.',
    '</featured_plugins>'
  ].join('\n');

  const rulesBody = [
    '<user_rules>',
    'Always obey these rules:',
    '<RULE[/home/moon/.gemini/AGENTS.md]>\nGlobal rule\n</RULE[/home/moon/.gemini/AGENTS.md]>',
    '<RULE[/home/moon/project/AGENTS.md]>\nWorkspace rule ' + 'R'.repeat(300) + '\n</RULE[/home/moon/project/AGENTS.md]>',
    '</user_rules>'
  ].join('\n');

  const sectionDetails = context.parsePromptSectionDetails([
    { title: 'mcp_servers', tokenType: 4, content: mcpBody },
    { title: 'subagents', tokenType: 6, content: subagentsBody },
    { title: 'skills', tokenType: 5, content: skillsBody },
    { title: 'featured_plugins', tokenType: 9, content: pluginsBody },
    { title: 'user_rules', tokenType: 3, content: rulesBody }
  ]);

  const builtinChildren = Array.from({ length: 10 }, (_, i) => ({
    label: `tool_${i + 1}`,
    tokens: (10 - i) * 100
  }));

  const res = context.computeContextBreakdown(
    {
      usage: { inputTokens: 10000, cacheReadTokens: 90000 }, // exact = 100,000
      contextBreakdown: {
        items: [
          {
            label: 'System Prompt',
            type: 1,
            tokens: 2000,
            children: [
              { label: 'artifacts', tokens: 1300 },
              { label: 'guidelines', tokens: 450 },
              { label: 'identity', tokens: 250 }
            ]
          },
          { label: 'Mcp Tools', type: 4, tokens: 200, children: [{ label: 'mcp_servers', tokens: 200 }] },
          { label: 'Subagents', type: 6, tokens: 3000, children: [{ label: 'subagents', tokens: 3000 }] },
          { label: 'Skills', type: 5, tokens: 4000, children: [{ label: 'skills', tokens: 4000 }] },
          { label: 'Plugins', type: 9, tokens: 1500, children: [{ label: 'featured_plugins', tokens: 1500 }] },
          { label: 'Rules', type: 3, tokens: 800, children: [{ label: 'user_rules', tokens: 800 }] },
          { label: 'Memories', type: 8, tokens: 500, children: [{ label: 'memories', tokens: 500 }] },
          { label: 'Tools', type: 2, tokens: 5500, children: builtinChildren },
          {
            label: 'Chat Messages',
            type: 7,
            tokens: 82500,
            children: [
              { label: '10: CHECKPOINT', tokens: 17000 },
              { label: '11: PLANNER_RESPONSE', tokens: 10000 },
              { label: '12: GENERIC', tokens: 30000 },
              { label: '13: GENERIC', tokens: 24000 },
              { label: '14: SYSTEM_MESSAGE', tokens: 500 },
              { label: '15: USER_INPUT', tokens: 1000 }
            ]
          }
        ]
      }
    },
    { contextLimit: 512000, sectionDetails }
  );

  // Closed-loop accounting across every category with detail
  for (const cat of res.categories) {
    if (!cat.detail) continue;
    const sumShown = cat.detail.items.reduce((s, x) => s + x.tokens, 0);
    assert.equal(sumShown + cat.detail.moreTokens, cat.tokens, `closed-loop sum mismatch on ${cat.key}`);
  }

  // System Prompt: exact host sections
  const sys = res.categories.find((c) => c.key === 'system_prompt');
  assert.equal(sys.detail.isEstimated, false);
  assert.equal(sys.detail.countLabel, '3 sections');

  // MCP Tools: ignores fenced # <serverName> example, counts 1 real server + instructions
  const mcp = res.categories.find((c) => c.key === 'mcp_tools');
  assert.equal(mcp.detail.isEstimated, true);
  assert.equal(mcp.detail.countLabel, '1 server');
  assert.ok(mcp.detail.items.some((x) => x.label === 'codegraph · 1 lazy'));
  assert.ok(mcp.detail.items.some((x) => x.label === 'MCP instructions'));

  // Subagents: 4 agents + Orchestration guide, browser is largest
  const sub = res.categories.find((c) => c.key === 'subagents');
  assert.equal(sub.detail.countLabel, '4 agents');
  assert.equal(sub.detail.items[0].label, 'browser');
  assert.ok(sub.detail.items.some((x) => x.label === 'Orchestration guide'));

  // Skills: 8 loaded + guide -> Top 6 + "+2 more (incl. guide)"
  const skills = res.categories.find((c) => c.key === 'skills');
  assert.equal(skills.detail.countLabel, '8 loaded');
  assert.equal(skills.detail.items.length, 6);
  assert.equal(skills.detail.moreLabel, '+2 more (incl. guide)');

  // Plugins: 2 shelves + Catalog guidelines
  const plugins = res.categories.find((c) => c.key === 'plugins');
  assert.equal(plugins.detail.countLabel, '2 shelves');
  assert.ok(plugins.detail.items.some((x) => x.label === 'Catalog guidelines'));

  // Rules: disambiguates duplicate AGENTS.md filenames with parent dirs
  const rules = res.categories.find((c) => c.key === 'rules');
  assert.equal(rules.detail.countLabel, '2 files');
  assert.ok(rules.detail.items.some((x) => x.label === 'project/AGENTS.md'));
  assert.ok(rules.detail.items.some((x) => x.label === '.gemini/AGENTS.md'));
  assert.ok(rules.detail.items.some((x) => x.label === 'Rule preamble'));

  // Memories: single redundant block produces no tooltip detail
  const mem = res.categories.find((c) => c.key === 'memories');
  assert.equal(mem.detail, undefined);

  // Built-in Tools: 10 tools -> Top 6 + "+4 more"
  const tools = res.categories.find((c) => c.key === 'builtin_tools');
  assert.equal(tools.detail.isEstimated, false);
  assert.equal(tools.detail.countLabel, '10 tools');
  assert.equal(tools.detail.moreLabel, '+4 more');

  // Messages: 6 steps aggregated semantically instead of raw GENERIC step indices
  const msgs = res.categories.find((c) => c.key === 'messages_outputs');
  assert.equal(msgs.detail.isEstimated, false);
  assert.equal(msgs.detail.countLabel, '6 steps');
  assert.equal(msgs.detail.items[0].label, 'Tool Results & Calls (2)');
  assert.equal(msgs.detail.items[0].tokens, 54000);
  assert.ok(msgs.detail.items.some((x) => x.label === 'Compaction Summary (1)' && x.tokens === 17000));
  assert.ok(msgs.detail.items.some((x) => x.label === 'Assistant Replies (1)' && x.tokens === 10000));
});

test('context: classifies v2.36.0 numeric and unprefixed TokenType variants cleanly', () => {
  assert.equal(context.classifyTokenType(2), 'builtin_tools');
  assert.equal(context.classifyTokenType(7), 'messages_outputs');
  assert.equal(context.classifyTokenType(8), 'other');
  assert.equal(context.classifyTokenType(10), 'other');
  assert.equal(context.classifyTokenType('WORKFLOWS'), 'other');
  assert.equal(context.classifyTokenType('TOKEN_TYPE_FLOWS'), 'other');
  assert.equal(context.classifyTokenType('SKILLS'), 'skills');
});
