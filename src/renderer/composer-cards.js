(function (root, factory) {
  const styles =
    typeof module === 'object' && module.exports
      ? require('./styles')
      : root.__AgyPitotModules.styles;
  const api = factory(styles);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.composerCards = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (styles) {
  'use strict';

  const CACHE_WINDOW_MS = 5 * 60 * 1000;

  function buildSpeedIconSvg() {
    return [
      '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">',
      '<path d="M2.2 8h2.3l1.6-3.8L8.4 11.8l1.9-5.2L11.7 8H13.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
      '</svg>'
    ].join('');
  }

  function buildSubagentIconSvg() {
    return [
      '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" data-icon="subagent-bot" aria-hidden="true">',
      '<rect x="2.75" y="2.1" width="10.5" height="5.8" rx="2.9" stroke="currentColor" stroke-width="1.35"/>',
      '<circle cx="6.15" cy="5" r="0.85" fill="currentColor"/>',
      '<circle cx="9.85" cy="5" r="0.85" fill="currentColor"/>',
      '<rect x="2.2" y="10.35" width="11.6" height="3.55" rx="1.1" stroke="currentColor" stroke-width="1.35"/>',
      '</svg>'
    ].join('');
  }

  function buildContextTrendSvg(trend = [], palette) {
    if (!Array.isArray(trend) || trend.length < 3) return '';
    const w = 282;
    const h = 30;
    const padX = 3;
    const padY = 4;
    let maxTok = 0;
    for (const pt of trend) {
      if (pt && pt.tokens > maxTok) maxTok = pt.tokens;
    }
    if (maxTok <= 0) return '';

    const n = trend.length;
    const coords = trend.map((pt, idx) => ({
      x: padX + (n > 1 ? (idx / (n - 1)) * (w - padX * 2) : (w - padX * 2) / 2),
      y: h - padY - (Math.max(0, pt.tokens) / maxTok) * (h - padY * 2),
      pt
    }));

    const linePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPts = `${coords[0].x.toFixed(1)},${h - 1} ${linePts} ${coords[coords.length - 1].x.toFixed(1)},${h - 1}`;
    const markers = coords
      .filter((c) => c.pt.compacted)
      .map((c) => {
        const beforeTxt = c.pt.beforeTokens ? styles.formatTokensOneDecimal(c.pt.beforeTokens) : '';
        const afterTxt = c.pt.afterTokens ? styles.formatTokensOneDecimal(c.pt.afterTokens) : '';
        const tip = beforeTxt && afterTxt ? `Compacted: ${beforeTxt} → ${afterTxt}` : 'Compacted';
        return `<line x1="${c.x.toFixed(1)}" y1="2" x2="${c.x.toFixed(1)}" y2="${h - 2}" stroke="${palette.contextLevels.orange}" stroke-width="1" stroke-dasharray="2 2"><title>${styles.escapeHtml(tip)}</title></line>`;
      })
      .join('');

    const last = coords[coords.length - 1];
    return [
      `<svg class="agt-trend-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">`,
      `<polygon points="${areaPts}" fill="${palette.iceBlueSoft}"/>`,
      `<polyline points="${linePts}" fill="none" stroke="${palette.iceBlue}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>`,
      markers,
      `<circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="2" fill="${palette.iceBlue}"/>`,
      '</svg>'
    ].join('');
  }

  function formatCompactionParts(compaction) {
    if (!compaction || !compaction.compacted || !compaction.count) return null;
    const left = `Compacted ${compaction.count}×`;
    const hasDelta = compaction.lastBeforeTokens > 0 && compaction.lastAfterTokens > 0;
    let right = '';
    if (hasDelta) {
      const prefix = compaction.count > 1 ? 'Last ' : '';
      right = `${prefix}${styles.formatTokensOneDecimal(compaction.lastBeforeTokens)} → ${styles.formatTokensOneDecimal(compaction.lastAfterTokens)}`;
    }
    const saved =
      compaction.lastSavedTokens > 0
        ? ` (-${styles.formatTokensCompact(compaction.lastSavedTokens)})`
        : '';
    const ringText = compaction.count > 9 ? '9+' : String(compaction.count);
    const tooltip = right ? `${left} · ${right}${saved}` : left;
    return { count: compaction.count, left, right, saved, ringText, tooltip };
  }

  function renderSessionCard({ sessionData, palette, isSubagentCard }) {
    const main = sessionData?.main;
    if (!main) {
      return `<div class="agt-card"><div class="agt-card-head"><span class="agt-card-title">Session</span><span class="agt-card-sub">Ready</span></div><div class="agt-sec agt-muted">No activity in this session yet</div></div>`;
    }
    const turnsLabel = `${main.turns} ${main.turns === 1 ? 'turn' : 'turns'} · ${main.steps} ${main.steps === 1 ? 'step' : 'steps'}`;
    const mainCostStr = styles.formatUsd(main.cost?.costUsd, { isPriced: main.cost?.priced });
    const totalCostStr = styles.formatUsd(sessionData.totalCost?.costUsd, {
      isPriced: sessionData.totalCost?.priced,
      hasUnpriced: sessionData.totalCost?.hasUnpriced
    });
    const subCount = isSubagentCard ? 0 : sessionData.subagentSummary?.totalCount || 0;
    const hasSub = subCount > 0;
    const cacheTok = main.cacheReadTokens || 0;
    const inputTok = main.inputTokens || 0;
    const outputTok = main.outputTokens || 0;
    const sumTok = cacheTok + inputTok + outputTok;
    const mainTok = main.totalTokens ?? sumTok;
    const heroTokens = hasSub ? sessionData.totalTokens : (main.totalTokens ?? sessionData.totalTokens);
    const heroCostStr = hasSub ? totalCostStr : mainCostStr;

    const modelName =
      main.primaryModel?.displayNameWithEffort || main.primaryModel?.displayName || 'Unknown';
    const distinctModels = (
      Array.isArray(main.usedModels) && main.usedModels.length > 0
        ? main.usedModels.slice()
        : Array.isArray(main.modelContexts) && main.modelContexts.length >= 2
          ? main.modelContexts
              .map((mc) => ({
                displayName: mc.model?.displayName || '',
                displayNameWithEffort: mc.model?.displayNameWithEffort || mc.model?.displayName || '',
                shortModel: styles.shortenModelLabel(mc.model?.displayName),
                tokens: 0
              }))
              .filter((m) => m.displayName)
          : []
    ).sort((a, b) => (b.tokens || 0) - (a.tokens || 0));
    const isMultiModel = distinctModels.length >= 2;
    const totalModelTok = distinctModels.reduce((sum, m) => sum + (m.tokens || 0), 0);
    let multiHeaderText = '';
    if (isMultiModel) {
      const firstShort = distinctModels[0].shortModel || styles.shortenModelLabel(distinctModels[0].displayName);
      if (distinctModels.length === 2) {
        const secondShort = distinctModels[1].shortModel || styles.shortenModelLabel(distinctModels[1].displayName);
        const pair = `${firstShort} · ${secondShort}`;
        multiHeaderText = pair.length <= 18 ? pair : `${firstShort} +1`;
      } else {
        multiHeaderText = `${firstShort} +${distinctModels.length - 1}`;
      }
    }
    const multiTipLines = isMultiModel
      ? distinctModels
          .slice(0, 8)
          .map((m) => {
            const name = m.displayNameWithEffort || m.displayName;
            return m.tokens > 0 ? `${name} · ${styles.formatTokensCompact(m.tokens)}` : name;
          })
          .join('\n')
      : '';
    const headerModelHtml = isMultiModel
      ? `<span class="agt-model-chip" data-tip="${styles.escapeHtml(multiTipLines)}">${styles.escapeHtml(multiHeaderText)}</span>`
      : modelName && modelName !== 'Unknown'
        ? `<span class="agt-model-chip">${styles.escapeHtml(modelName)}</span>`
        : '';

    const nowMs = Date.now();
    let headerStateHtml = '';
    if (main.isRunning) {
      headerStateHtml = `<span class="agt-head-live"><span class="agt-dot" style="background:${palette.iceBlue};"></span><span>Running</span></span>`;
    } else if (main.lastCallTimestampMs) {
      const age = styles.formatRelativeAge(main.lastCallTimestampMs, nowMs);
      if (age !== '—') {
        headerStateHtml = `<span class="agt-head-age agt-num" data-slot="last-call">· ${styles.escapeHtml(age)}</span>`;
      }
    }

    let heroRightSubHtml = '';
    if (hasSub) {
      const rawSubTok = sessionData.subagentSummary?.subagentTokens;
      const subTok =
        rawSubTok !== null && rawSubTok !== undefined
          ? rawSubTok
          : Math.max(0, (sessionData.totalTokens || 0) - mainTok);
      const subWord = `${subCount} ${subCount === 1 ? 'subagent' : 'subagents'}`;
      const subCostVal = sessionData.subagentSummary?.subagentCostUsd;
      const subCostPart =
        subCostVal !== null && subCostVal !== undefined
          ? ` (${styles.formatUsd(subCostVal, { isPriced: true, hasUnpriced: Boolean(sessionData.subagentSummary?.subagentHasUnpriced) })})`
          : '';
      const splitText =
        subTok > 0
          ? `Main ${styles.formatTokensCompact(mainTok)} · Sub ${styles.formatTokensCompact(subTok)}`
          : `+${subCount} sub`;
      const splitTip = `Main: ${styles.formatTokensOneDecimal(mainTok)} (${mainCostStr}) · ${subWord}: ${styles.formatTokensCompact(subTok)}${subCostPart}`;
      heroRightSubHtml = `<span class="agt-hero-split agt-num" data-tip="${styles.escapeHtml(splitTip)}">${styles.escapeHtml(splitText)}</span>`;
    }

    let wCache = 0;
    let wInput = 0;
    let wOutput = 0;
    if (sumTok > 0) {
      wOutput = outputTok > 0 ? Math.max(1.5, (outputTok / sumTok) * 100) : 0;
      const rem = Math.max(0, 100 - wOutput);
      const promptSum = cacheTok + inputTok;
      if (promptSum > 0) {
        wCache = (cacheTok / promptSum) * rem;
        wInput = (inputTok / promptSum) * rem;
      }
    }

    const hitTipParts = [`Session hit: ${styles.formatPercent(main.cacheHitRate, 1)}`];
    if (main.lastTurnCacheHitRate !== null && main.lastTurnCacheHitRate !== undefined) {
      hitTipParts.push(`Last turn: ${styles.formatPercent(main.lastTurnCacheHitRate, 1)}`);
    }
    const remCacheMs = main.lastCallTimestampMs
      ? CACHE_WINDOW_MS - (nowMs - main.lastCallTimestampMs)
      : null;
    const cacheWinInlineHtml = main.lastCallTimestampMs
      ? `<span class="agt-dim" aria-hidden="true">·</span><span class="agt-cache-win-inline ${remCacheMs > 0 ? 'agt-ice' : 'agt-muted'}" data-slot="cache-win" data-tip="5m local cache window since last call (est., not server TTL)">${styles.escapeHtml(styles.formatCacheWarmth(remCacheMs))}</span>`
      : '';

    const cacheSub =
      main.lastTurnCacheHitRate !== null && main.lastTurnCacheHitRate !== undefined
        ? `Last ${styles.formatPercent(main.lastTurnCacheHitRate, 1)}`
        : '';
    let inputSub = '';
    let inputTip = '';
    const surges = main.cacheMissSurges || 0;
    const colds = main.switchColdStarts || 0;
    if (surges > 0) {
      inputSub = `${surges} ${surges === 1 ? 'surge' : 'surges'}`;
      inputTip =
        colds > 0
          ? `Cache-miss surges (>=100K uncached): ${surges} · Switch cold starts: ${colds}`
          : `Cache-miss surges (>=100K uncached): ${surges}`;
    } else if (colds > 0) {
      inputSub = `${colds} cold`;
      inputTip = `Role-switch cold starts: ${colds}`;
    } else if ((main.cacheWriteTokens || 0) > 0) {
      inputSub = `Write ${styles.formatTokensCompact(main.cacheWriteTokens)}`;
      inputTip = `Cache write: ${styles.formatTokensOneDecimal(main.cacheWriteTokens)}`;
    }
    const thinkTok = main.thinkingOutputTokens || 0;
    const outputSub = thinkTok > 0 ? `Think ${styles.formatTokensCompact(thinkTok)}` : '';
    const outputTip =
      thinkTok > 0
        ? `Thinking output: ${styles.formatTokensOneDecimal(thinkTok)}${outputTok > 0 ? ` (${Math.round((thinkTok / outputTok) * 100)}%)` : ''}`
        : '';

    const hasLatestSpeed =
      main.latestSpeedTps !== null &&
      main.latestSpeedTps !== undefined &&
      Number.isFinite(Number(main.latestSpeedTps)) &&
      Number(main.latestSpeedTps) > 0;
    const hasAvgSpeed =
      main.outputSpeedTps !== null &&
      main.outputSpeedTps !== undefined &&
      Number.isFinite(Number(main.outputSpeedTps)) &&
      Number(main.outputSpeedTps) > 0;
    const hasPeakSpeed =
      main.peakSpeedTps !== null &&
      main.peakSpeedTps !== undefined &&
      Number.isFinite(Number(main.peakSpeedTps)) &&
      Number(main.peakSpeedTps) > 0;
    const hasE2eSpeed =
      main.e2eSpeedTps !== null &&
      main.e2eSpeedTps !== undefined &&
      Number.isFinite(Number(main.e2eSpeedTps)) &&
      Number(main.e2eSpeedTps) > 0;
    const primarySpeedStr = styles.formatSpeedCompact(hasLatestSpeed ? main.latestSpeedTps : main.outputSpeedTps);
    let speedSub = '';
    if (hasLatestSpeed && hasAvgSpeed) {
      speedSub = `Avg ${styles.formatSpeedCompact(main.outputSpeedTps)}`;
    } else if (hasPeakSpeed) {
      speedSub = `Peak ${styles.formatSpeedCompact(main.peakSpeedTps)}`;
    } else if (hasE2eSpeed) {
      speedSub = `E2E ${styles.formatSpeedCompact(main.e2eSpeedTps)}`;
    }
    const speedTipParts = [];
    if (hasLatestSpeed) speedTipParts.push(`Latest: ${styles.formatSpeedCompact(main.latestSpeedTps)}`);
    speedTipParts.push(`Avg: ${styles.formatSpeedCompact(main.outputSpeedTps)}`);
    if (hasPeakSpeed) speedTipParts.push(`Peak: ${styles.formatSpeedCompact(main.peakSpeedTps)}`);
    if (hasE2eSpeed) speedTipParts.push(`E2E: ${styles.formatSpeedCompact(main.e2eSpeedTps)}`);

    const hasP50Ttft = main.p50TtftMs !== null && main.p50TtftMs !== undefined;
    const hasAvgTtft = main.avgTtftMs !== null && main.avgTtftMs !== undefined;
    const primaryTtftStr = styles.formatDurationCompact(hasP50Ttft ? main.p50TtftMs : main.avgTtftMs);
    const ttftSub = hasP50Ttft && hasAvgTtft ? `Avg ${styles.formatDurationCompact(main.avgTtftMs)}` : '';
    const ttftTip =
      hasP50Ttft && hasAvgTtft
        ? `P50 median: ${styles.formatDurationCompact(main.p50TtftMs)} · Avg: ${styles.formatDurationCompact(main.avgTtftMs)}`
        : '';

    const hasModelTime =
      main.modelTimeMs !== null && main.modelTimeMs !== undefined && Number.isFinite(Number(main.modelTimeMs));
    const hasToolTime =
      main.toolTimeMs !== null && main.toolTimeMs !== undefined && Number(main.toolTimeMs) > 0;
    const activeTimeMs =
      hasModelTime || hasToolTime
        ? (hasModelTime ? Number(main.modelTimeMs) : 0) + (hasToolTime ? Number(main.toolTimeMs) : 0)
        : null;
    const timeSub = hasToolTime
      ? `Tools ${styles.formatDurationCompact(main.toolTimeMs)}`
      : hasModelTime && Number(main.modelTimeMs) > 0
        ? 'Model only'
        : '';
    const timeTip = hasToolTime
      ? `Model: ${styles.formatDurationCompact(main.modelTimeMs)} · Tools (merged): ${styles.formatDurationCompact(main.toolTimeMs)}`
      : hasModelTime
        ? `Model generation time: ${styles.formatDurationCompact(main.modelTimeMs)}`
        : '';

    const modelsSectionHtml = isMultiModel
      ? (() => {
          const visible = distinctModels.slice(0, 6);
          const overflow = distinctModels.length - visible.length;
          const modelItemsHtml = visible
            .map((m) => {
              const fullName = m.displayNameWithEffort || m.displayName || 'Unknown';
              let metaHtml = '';
              if ((m.tokens || 0) > 0 && totalModelTok > 0) {
                const tokStr = styles.formatTokensOneDecimal(m.tokens);
                const pctStr = `${Math.round((m.tokens / totalModelTok) * 100)}%`;
                metaHtml = `<span class="agt-kv-model-meta-grid agt-num"><span class="agt-kv-model-tok">${styles.escapeHtml(tokStr)}</span><span class="agt-kv-model-pct">${styles.escapeHtml(pctStr)}</span></span>`;
              } else if ((m.tokens || 0) > 0) {
                metaHtml = `<span class="agt-kv-model-meta agt-num">${styles.escapeHtml(styles.formatTokensOneDecimal(m.tokens))}</span>`;
              } else if ((m.calls || 0) > 0) {
                metaHtml = `<span class="agt-kv-model-meta agt-num">${styles.escapeHtml(`${m.calls} calls`)}</span>`;
              }
              return `<div class="agt-kv-model-row"><span class="agt-kv-model-name">${styles.escapeHtml(fullName)}</span>${metaHtml}</div>`;
            })
            .join('');
          const moreModelsHtml = overflow > 0 ? `<div class="agt-kv-model-more">+${overflow} more</div>` : '';
          return `
            <div class="agt-sec agt-sec-models">
              <div class="agt-sec-head agt-sec-head-muted">
                <span>Models</span>
                <span class="agt-num">${distinctModels.length} used</span>
              </div>
              <div class="agt-models-list">${modelItemsHtml}${moreModelsHtml}</div>
            </div>
          `;
        })()
      : '';

    return `
      <div class="agt-card">
        <div class="agt-card-head">
          <span class="agt-card-title-wrap">
            <span class="agt-card-title">Session</span>
            ${headerStateHtml}
          </span>
          ${headerModelHtml}
        </div>
        <div class="agt-sec">
          <div class="agt-hero-top">
            <span class="agt-hero-tok">
              <span class="agt-hero-val agt-num">${styles.formatTokensOneDecimal(heroTokens)}</span>
              <span class="agt-hero-unit">tokens</span>
            </span>
            <span class="agt-hero-cost">
              <span class="agt-est-tag">Est.</span>
              <span class="agt-hero-val agt-num">${styles.escapeHtml(heroCostStr)}</span>
            </span>
          </div>
          <div class="agt-hero-bot">
            <span class="agt-muted agt-num agt-hero-turns">${styles.escapeHtml(turnsLabel)}</span>
            ${heroRightSubHtml}
          </div>
        </div>
        <div class="agt-sec">
          <div class="agt-sec-head agt-sec-head-muted">
            <span>Tokens &amp; Cache</span>
            <span class="agt-sec-head-meta agt-num">
              <span class="agt-ice agt-hit-val" data-tip="${styles.escapeHtml(hitTipParts.join(' · '))}">Hit ${styles.formatPercent(main.cacheHitRate, 1)}</span>
              ${cacheWinInlineHtml}
            </span>
          </div>
          <div class="agt-stack-bar">
            <div style="width:${wCache.toFixed(2)}%;background:${palette.iceBlue};"></div>
            <div style="width:${wInput.toFixed(2)}%;background:${palette.inputSegment};"></div>
            <div style="width:${wOutput.toFixed(2)}%;background:${palette.contextLevels.orange};"></div>
          </div>
          <div class="agt-tok-mix">
            <div class="agt-tok-col">
              <div class="agt-tok-lbl"><span class="agt-dot" style="background:${palette.iceBlue};"></span><span>Cache</span></div>
              <div class="agt-tok-val agt-num">${styles.formatTokensOneDecimal(cacheTok)}</div>
              ${cacheSub ? `<div class="agt-tok-sub agt-num">${styles.escapeHtml(cacheSub)}</div>` : ''}
            </div>
            <div class="agt-tok-col" ${inputTip ? `data-tip="${styles.escapeHtml(inputTip)}"` : ''}>
              <div class="agt-tok-lbl"><span class="agt-dot" style="background:${palette.inputDot};"></span><span>Input</span></div>
              <div class="agt-tok-val agt-num">${styles.formatTokensOneDecimal(inputTok)}</div>
              ${inputSub ? `<div class="agt-tok-sub agt-num">${styles.escapeHtml(inputSub)}</div>` : ''}
            </div>
            <div class="agt-tok-col" ${outputTip ? `data-tip="${styles.escapeHtml(outputTip)}"` : ''}>
              <div class="agt-tok-lbl"><span class="agt-dot" style="background:${palette.contextLevels.orange};"></span><span>Output</span></div>
              <div class="agt-tok-val agt-num">${styles.formatTokensOneDecimal(outputTok)}</div>
              ${outputSub ? `<div class="agt-tok-sub agt-num">${styles.escapeHtml(outputSub)}</div>` : ''}
            </div>
          </div>
        </div>
        <div class="agt-sec">
          <div class="agt-tri-row">
            <div class="agt-tri-cell" data-tip="${styles.escapeHtml(speedTipParts.join(' · '))}">
              <div class="agt-tri-lbl"><span>Speed</span></div>
              <div class="agt-tri-val agt-num">${styles.escapeHtml(primarySpeedStr)}</div>
              ${speedSub ? `<div class="agt-tri-sub agt-num">${styles.escapeHtml(speedSub)}</div>` : ''}
            </div>
            <div class="agt-tri-cell" ${ttftTip ? `data-tip="${styles.escapeHtml(ttftTip)}"` : ''}>
              <div class="agt-tri-lbl"><span>TTFT</span></div>
              <div class="agt-tri-val agt-num">${styles.escapeHtml(primaryTtftStr)}</div>
              ${ttftSub ? `<div class="agt-tri-sub agt-num">${styles.escapeHtml(ttftSub)}</div>` : ''}
            </div>
            <div class="agt-tri-cell" ${timeTip ? `data-tip="${styles.escapeHtml(timeTip)}"` : ''}>
              <div class="agt-tri-lbl"><span>Active Time</span></div>
              <div class="agt-tri-val agt-num">${styles.escapeHtml(styles.formatDurationCompact(activeTimeMs))}</div>
              ${timeSub ? `<div class="agt-tri-sub agt-num">${styles.escapeHtml(timeSub)}</div>` : ''}
            </div>
          </div>
        </div>
        ${modelsSectionHtml}
      </div>
    `;
  }

  function renderOrchestratorRows(modelContexts, palette) {
    if (!Array.isArray(modelContexts) || modelContexts.length <= 1) return '';
    const rows = modelContexts
      .map((mc) => {
        const wl = mc.waterline;
        const usedStr = styles.formatTokensCompact(mc.usedTokens);
        const limitStr = wl?.contextLimit ? styles.formatTokensCompact(wl.contextLimit) : null;
        const pctStr = styles.formatContextPercentOneDecimal(wl);
        const tokStr = limitStr ? `${usedStr} / ${limitStr}` : usedStr;
        const metaHtml = pctStr
          ? `<span class="agt-orch-meta agt-num"><span class="agt-orch-tok">${styles.escapeHtml(tokStr)}</span><span class="agt-ctx-pct">${styles.escapeHtml(pctStr)}</span></span>`
          : `<span class="agt-muted agt-num" style="white-space:nowrap;">${styles.escapeHtml(tokStr)}</span>`;
        const barW = Math.max(0, Math.min(100, (wl?.ratio || 0) * 100));
        const fillColor = palette.contextLevels[wl?.level || 'unknown'] || palette.iceBlue;
        const modelLabel = mc.model?.displayName || '';
        const roleComp = mc.compaction;
        const roleCompCount = roleComp?.count || 0;
        let roleCompPill = '';
        if (roleCompCount > 0) {
          const hasDelta =
            (roleComp.lastBeforeTokens || 0) > 0 && (roleComp.lastAfterTokens || 0) > 0;
          const compTip = hasDelta
            ? `${mc.label} compacted ${roleCompCount}× · Last ${styles.formatTokensCompact(roleComp.lastBeforeTokens)} → ${styles.formatTokensCompact(roleComp.lastAfterTokens)}`
            : `${mc.label} compacted ${roleCompCount}×`;
          roleCompPill = `<span class="agt-orch-compact agt-num" data-tip="${styles.escapeHtml(compTip)}">${roleCompCount}×</span>`;
        }
        return `
          <div>
            <div class="agt-orch-head">
              <span class="agt-orch-role"><span>${styles.escapeHtml(mc.label)}</span><span class="agt-orch-model">${styles.escapeHtml(modelLabel)}</span>${roleCompPill}</span>
              ${metaHtml}
            </div>
            <div class="agt-bar-track"><div class="agt-bar-fill" style="width:${barW.toFixed(1)}%;background:${fillColor};"></div></div>
          </div>
        `;
      })
      .join('');
    return `<div class="agt-orch-list">${rows}</div>`;
  }

  function renderContextCard({ contextState, sessionData, palette }) {
    const ctx = contextState.data;
    const fallbackMain = sessionData?.main;
    const wl = ctx?.waterline || fallbackMain?.waterline;
    const isEstimated = Boolean(wl?.isEstimated);
    const isHeuristicOrEst = Boolean(isEstimated || ctx?.breakdownSource === 'heuristic');
    const usedPrefix = isEstimated && wl?.usedTokens > 0 ? '≈' : '';
    const usedStr = wl ? `${usedPrefix}${styles.formatTokensOneDecimal(wl.usedTokens)}` : '—';
    const limitStr = wl?.contextLimit ? styles.formatTokensCompact(wl.contextLimit) : null;
    const pctStr = styles.formatContextPercentOneDecimal(wl);
    const headerRight = limitStr ? (pctStr ? `${usedStr} / ${limitStr} · ${pctStr}` : `${usedStr} / ${limitStr}`) : usedStr;

    const compCap = ctx?.compactionLimit || fallbackMain?.contextLimits?.compactionLimit || null;
    const modMax = ctx?.modelMaxLimit || fallbackMain?.contextLimits?.modelMax || null;
    const headerTip =
      compCap && modMax && compCap !== modMax
        ? `Compaction cap: ${styles.formatTokensOneDecimal(compCap)} · Model max: ${styles.formatTokensOneDecimal(modMax)}`
        : '';

    const sourceNote = isHeuristicOrEst ? '<span class="agt-est-tag">Est.</span>' : '';
    const compParts = formatCompactionParts(fallbackMain?.compaction);
    const compPillHtml = compParts
      ? `<span class="agt-ctx-compact agt-num" data-tip="${styles.escapeHtml(compParts.tooltip)}">↻ ${compParts.count}×</span>`
      : '';
    const orchHtml = renderOrchestratorRows(fallbackMain?.modelContexts, palette);
    const trendPoints = fallbackMain?.contextTrend;
    const trendSvg = buildContextTrendSvg(trendPoints, palette);
    const trendTitle =
      fallbackMain?.contextTrendRole === 'planner' ? 'Context Trend · Plan' : 'Context Trend';
    const shownTrendCalls = Array.isArray(trendPoints) ? trendPoints.length : 0;
    const rawTotalTrendCalls = Number(fallbackMain?.contextTrendTotal);
    const totalTrendCalls =
      Number.isFinite(rawTotalTrendCalls) && rawTotalTrendCalls >= shownTrendCalls
        ? Math.floor(rawTotalTrendCalls)
        : shownTrendCalls;
    const trendCallsLabel =
      totalTrendCalls > shownTrendCalls
        ? `Last ${shownTrendCalls} / ${totalTrendCalls} calls`
        : `${shownTrendCalls} calls`;
    const trendHtml = trendSvg
      ? `<div class="agt-trend-wrap"><div class="agt-trend-head"><span>${trendTitle}</span><span class="agt-num">${trendCallsLabel}</span></div>${trendSvg}</div>`
      : '';

    if (!ctx && !contextState.loading && !contextState.error && !fallbackMain) {
      return `<div class="agt-card agt-card-ctx"><div class="agt-card-head"><span class="agt-card-title-wrap"><span class="agt-card-title">Context</span></span><span class="agt-card-sub agt-num">${styles.escapeHtml(headerRight)}</span></div><div class="agt-sec agt-muted">No context data yet</div></div>`;
    }
    if (contextState.loading && !ctx) {
      return `<div class="agt-card agt-card-ctx"><div class="agt-card-head"><span class="agt-card-title-wrap"><span class="agt-card-title">Context</span>${sourceNote}${compPillHtml}</span><span class="agt-card-sub agt-num">${styles.escapeHtml(headerRight)}</span></div><div class="agt-sec agt-muted">Calculating breakdown…</div></div>`;
    }
    if (contextState.error && !ctx) {
      return `<div class="agt-card agt-card-ctx"><div class="agt-card-head"><span class="agt-card-title-wrap"><span class="agt-card-title">Context</span>${sourceNote}${compPillHtml}</span><span class="agt-card-sub agt-num">${styles.escapeHtml(headerRight)}</span></div><div class="agt-sec agt-muted">${styles.escapeHtml(contextState.error)}</div></div>`;
    }
    if (!ctx || !ctx.breakdownAvailable) {
      const orchBlock = orchHtml ? `<div class="agt-sec agt-ctx-list">${orchHtml.replace('<div class="agt-orch-list">', '<div>')}</div>` : '';
      return `<div class="agt-card agt-card-ctx"><div class="agt-card-head"><span class="agt-card-title-wrap"><span class="agt-card-title">Context</span>${sourceNote}${compPillHtml}</span><span class="agt-card-sub agt-num">${styles.escapeHtml(headerRight)}</span></div><div class="agt-sec agt-muted">Breakdown unavailable</div>${orchBlock}</div>`;
    }

    const catColors = palette.contextCategories || {};
    const segs = ctx.categories
      .map((cat) => {
        const pctVal =
          wl?.contextLimit && cat.windowPercent !== null && cat.windowPercent !== undefined
            ? cat.windowPercent
            : cat.percent;
        const pct = Number.isFinite(pctVal) ? pctVal : 0;
        if ((cat.tokens || 0) <= 0 || pct <= 0) return '';
        const color = catColors[cat.key] || palette.iceBlue;
        return `<span class="agt-ctx-seg" data-cat="${styles.escapeHtml(cat.key)}" style="width:${Math.max(0.5, Math.min(100, pct)).toFixed(2)}%;background:${color};"></span>`;
      })
      .join('');

    const rows = ctx.categories
      .map((cat) => {
        const pctVal =
          wl?.contextLimit && cat.windowPercent !== null && cat.windowPercent !== undefined
            ? cat.windowPercent
            : cat.percent;
        const pct = Number.isFinite(pctVal) ? pctVal : 0;
        const swatchColor = catColors[cat.key] || palette.iceBlue;
        const detail = resolveCategoryDetail(cat, ctx.breakdownSource !== 'host');
        return `
          <div class="agt-ctx-row" data-cat="${styles.escapeHtml(cat.key)}"${detail ? ` data-ctx-tip="${styles.escapeHtml(cat.key)}"` : ''}>
            <span class="agt-ctx-lbl"><span class="agt-swatch" style="background:${swatchColor};"></span><span>${styles.escapeHtml(cat.label)}</span></span>
            <span class="agt-ctx-meta agt-num">
              <span class="agt-ctx-tok">${styles.formatTokensOneDecimal(cat.tokens)}</span>
              <span class="agt-ctx-pct">${pct.toFixed(1)}%</span>
            </span>
          </div>
        `;
      })
      .join('');

    const remainingRow =
      ctx.remainingTokens !== null && ctx.remainingTokens !== undefined && wl?.contextLimit
        ? `
          <div class="agt-ctx-row agt-muted">
            <span class="agt-ctx-lbl"><span class="agt-swatch-hollow"></span><span>Remaining</span></span>
            <span class="agt-ctx-meta agt-num">
              <span class="agt-ctx-tok">${styles.formatTokensOneDecimal(ctx.remainingTokens)}</span>
              <span class="agt-ctx-pct">${Number(ctx.remainingPercent || 0).toFixed(1)}%</span>
            </span>
          </div>
        `
        : '';

    const promptSplitHtml =
      ctx.promptSplit && !isEstimated
        ? (() => {
            const hitPct = Math.max(0, Math.min(100, Number(ctx.promptSplit.cacheHitRate || 0) * 100));
            const newPct = Math.max(0, 100 - hitPct);
            return `
              <div class="agt-ctx-sublist">
                <div class="agt-ctx-row">
                  <span class="agt-ctx-lbl"><span class="agt-dot" style="background:${palette.iceBlue};"></span><span>Cached Prompt</span></span>
                  <span class="agt-ctx-meta agt-num">
                    <span class="agt-ctx-tok">${styles.formatTokensOneDecimal(ctx.promptSplit.cacheReadTokens)}</span>
                    <span class="agt-ctx-pct">${hitPct.toFixed(1)}%</span>
                  </span>
                </div>
                <div class="agt-ctx-row">
                  <span class="agt-ctx-lbl"><span class="agt-dot" style="background:${palette.inputDot};"></span><span>New Input</span></span>
                  <span class="agt-ctx-meta agt-num">
                    <span class="agt-ctx-tok">${styles.formatTokensOneDecimal(ctx.promptSplit.inputTokens)}</span>
                    <span class="agt-ctx-pct">${newPct.toFixed(1)}%</span>
                  </span>
                </div>
              </div>
            `;
          })()
        : '';

    const barPct = wl?.ratio !== null && wl?.ratio !== undefined ? Math.round(wl.ratio * 100) : 0;

    return `
      <div class="agt-card agt-card-ctx">
        <div class="agt-card-head">
          <span class="agt-card-title-wrap"><span class="agt-card-title">Context</span>${sourceNote}${compPillHtml}</span>
          <span class="agt-card-sub agt-num" ${headerTip ? `data-tip="${styles.escapeHtml(headerTip)}"` : ''}>${styles.escapeHtml(headerRight)}</span>
        </div>
        <div class="agt-sec agt-ctx-list">
          <div class="agt-ctx-bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${barPct}">${segs}</div>
          ${rows}
          ${remainingRow}
          ${promptSplitHtml}
          ${orchHtml}
          ${trendHtml}
        </div>
      </div>
    `;
  }

  function renderSubagentsCard({ sessionData, palette, expandedSubagentId, canOpenSubagent }) {
    const summary = sessionData?.subagentSummary;
    const items = summary?.items || [];
    const subHead = summary ? `${summary.runningCount} active · ${summary.totalCount} total` : '0 total';
    if (!items.length) {
      return `
        <div class="agt-card">
          <div class="agt-card-head">
            <span class="agt-card-title">Subagents</span>
            <span class="agt-card-sub agt-num">${subHead}</span>
          </div>
          <div class="agt-sec agt-muted">No subagents in this session</div>
        </div>
      `;
    }

    const countTip = `${summary.runningCount} active · ${summary.totalCount} total`;
    const countPillHtml =
      summary.runningCount > 0
        ? `<span class="agt-sub-count agt-num" data-active="true" data-tip="${styles.escapeHtml(countTip)}"><span class="agt-dot" style="background:${palette.statusColors.Running};"></span><span>${summary.runningCount}/${summary.totalCount}</span></span>`
        : `<span class="agt-sub-count agt-num" data-tip="${styles.escapeHtml(countTip)}">${summary.totalCount}</span>`;

    let headRightHtml = `<span class="agt-card-sub agt-num">${styles.escapeHtml(countTip)}</span>`;
    if ((summary.subagentTokens || 0) > 0) {
      let headCostPill = '';
      if (summary.subagentCostUsd !== null && summary.subagentCostUsd !== undefined) {
        headCostPill = `<span class="agt-sub-cost">${styles.escapeHtml(
          styles.formatUsd(summary.subagentCostUsd, {
            isPriced: true,
            hasUnpriced: Boolean(summary.subagentHasUnpriced)
          })
        )}</span>`;
      } else if (summary.subagentHasUnpriced) {
        headCostPill = `<span class="agt-sub-cost" data-unpriced="true">Unpriced</span>`;
      }
      headRightHtml = `<span class="agt-card-sub agt-sub-head-meta agt-num"><span class="agt-sub-head-tok">${styles.formatTokensCompact(summary.subagentTokens)} tokens</span>${headCostPill}</span>`;
    }

    const listHtml = items
      .map((item) => {
        const dotColor = palette.statusColors[item.status] || palette.statusColors.Done;
        const barColor = palette.contextLevels[item.waterline?.level || 'unknown'] || palette.iceBlue;
        const barW = Math.max(0, Math.min(100, (item.waterline?.ratio || 0) * 100));
        const rolePill = item.swarmRole
          ? `<span class="agt-sub-role">[${styles.escapeHtml(item.swarmRole)}]</span>`
          : '';
        const compCount = item.compaction?.count || 0;
        const subCompParts = compCount > 0 ? formatCompactionParts({ ...item.compaction, compacted: true }) : null;
        const compPill = subCompParts
          ? `<span class="agt-sub-compact agt-num" data-tip="${styles.escapeHtml(subCompParts.tooltip)}">↻ ${subCompParts.count}×</span>`
          : '';

        const fullModel =
          item.modelDisplayNameWithEffort || item.modelDisplayName || 'Unknown';
        const turns = item.turns || 0;
        const steps = item.steps || 0;
        const activeMs = (item.modelTimeMs || 0) + (item.toolTimeMs || 0);
        const actParts = [];
        if (turns > 0) actParts.push(`${turns}t · ${steps} ${steps === 1 ? 'step' : 'steps'}`);
        else if (steps > 0) actParts.push(`${steps} ${steps === 1 ? 'step' : 'steps'}`);
        if (activeMs > 0) actParts.push(styles.formatDurationCompact(activeMs));
        const activityTxt = actParts.join(' · ');

        const ctxUsedStr = styles.formatTokensCompact(item.currentContextTokens);
        const ctxLimitStr = item.waterline?.contextLimit
          ? styles.formatTokensCompact(item.waterline.contextLimit)
          : null;
        const ctxPct =
          item.waterline?.percent !== null && item.waterline?.percent !== undefined
            ? `${item.waterline.percent}%`
            : null;
        const ctxTxt = ctxLimitStr
          ? ctxPct
            ? `${ctxUsedStr} / ${ctxLimitStr} · ${ctxPct}`
            : `${ctxUsedStr} / ${ctxLimitStr}`
          : ctxPct
            ? `${ctxUsedStr} · ${ctxPct}`
            : ctxUsedStr;

        const hasTokens = (item.totalTokens || 0) > 0;
        let costHtml = '';
        if (item.cost?.priced && item.cost.costUsd !== null && item.cost.costUsd !== undefined) {
          costHtml = `<span class="agt-sub-cost agt-num">${styles.escapeHtml(styles.formatUsd(item.cost.costUsd, { isPriced: true }))}</span>`;
        } else if (hasTokens) {
          costHtml = `<span class="agt-sub-cost agt-num" data-unpriced="true">Unpriced</span>`;
        }
        const metaRightHtml =
          hasTokens || costHtml
            ? `<span class="agt-sub-meta agt-num">${hasTokens ? `<span class="agt-sub-tok">${styles.formatTokensCompact(item.totalTokens)}</span>` : ''}${costHtml}</span>`
            : '';

        const perfParts = [];
        if (item.cacheHitRate !== null && item.cacheHitRate !== undefined && Number.isFinite(item.cacheHitRate)) {
          perfParts.push(`Hit ${Math.round(item.cacheHitRate * 100)}%`);
        }
        if (item.outputSpeedTps !== null && item.outputSpeedTps !== undefined && item.outputSpeedTps > 0) {
          perfParts.push(`${Math.round(item.outputSpeedTps)} t/s`);
        }
        if (item.avgTtftMs !== null && item.avgTtftMs !== undefined && item.avgTtftMs > 0) {
          perfParts.push(`TTFT ${styles.formatDurationCompact(item.avgTtftMs)}`);
        }

        const isExpanded = Boolean(item.conversationId && expandedSubagentId === item.conversationId);
        let detailsHtml = '';
        if (isExpanded) {
          let tokGridHtml = '';
          if (hasTokens) {
            const thinkTok = item.thinkingOutputTokens || 0;
            const hasThink = thinkTok > 0;
            const thinkCellHtml = hasThink
              ? `<div class="agt-sub-tok-cell"><div class="agt-sub-tok-lbl"><span class="agt-dot" style="background:${palette.perfDot};"></span><span>Thinking</span></div><div class="agt-sub-tok-val agt-num">${styles.formatTokensCompact(thinkTok)}</div></div>`
              : '';
            tokGridHtml = `
              <div class="agt-sub-tok-grid" data-cols="${hasThink ? '4' : '3'}">
                <div class="agt-sub-tok-cell"><div class="agt-sub-tok-lbl"><span class="agt-dot" style="background:${palette.iceBlue};"></span><span>Cache</span></div><div class="agt-sub-tok-val agt-num">${styles.formatTokensCompact(item.cacheReadTokens || 0)}</div></div>
                <div class="agt-sub-tok-cell"><div class="agt-sub-tok-lbl"><span class="agt-dot" style="background:${palette.inputDot};"></span><span>Input</span></div><div class="agt-sub-tok-val agt-num">${styles.formatTokensCompact(item.inputTokens || 0)}</div></div>
                <div class="agt-sub-tok-cell"><div class="agt-sub-tok-lbl"><span class="agt-dot" style="background:${palette.contextLevels.orange};"></span><span>Output</span></div><div class="agt-sub-tok-val agt-num">${styles.formatTokensCompact(item.outputTokens || 0)}</div></div>
                ${thinkCellHtml}
              </div>
            `;
          }

          const detailRows = [];
          if (perfParts.length > 0) {
            detailRows.push(['Performance', perfParts.join(' · ')]);
          }
          if (turns > 0 || steps > 0) {
            const actFull =
              turns > 0
                ? `${turns} ${turns === 1 ? 'turn' : 'turns'} · ${steps} ${steps === 1 ? 'step' : 'steps'}`
                : `${steps} ${steps === 1 ? 'step' : 'steps'}`;
            detailRows.push(['Activity', actFull]);
          }
          if ((item.modelTimeMs || 0) > 0 || (item.toolTimeMs || 0) > 0) {
            const timeParts = [];
            if ((item.modelTimeMs || 0) > 0) timeParts.push(`Model ${styles.formatDurationCompact(item.modelTimeMs)}`);
            if ((item.toolTimeMs || 0) > 0) timeParts.push(`Tools ${styles.formatDurationCompact(item.toolTimeMs)}`);
            detailRows.push(['Timing', timeParts.join(' · ')]);
          }
          if (compCount > 0) {
            const hasDelta =
              (item.compaction?.lastBeforeTokens || 0) > 0 &&
              (item.compaction?.lastAfterTokens || 0) > 0;
            const compVal = hasDelta
              ? `${compCount}× · ${styles.formatTokensCompact(item.compaction.lastBeforeTokens)} → ${styles.formatTokensCompact(item.compaction.lastAfterTokens)}`
              : `${compCount}×`;
            detailRows.push(['Compacted', compVal]);
          }
          const canOpen =
            Boolean(item.conversationId) &&
            typeof canOpenSubagent === 'function' &&
            Boolean(canOpenSubagent(item.conversationId));
          const rowsHtml = detailRows.length
            ? `<div class="agt-sub-detail-list">${detailRows
                .map(
                  ([lbl, val]) =>
                    `<div class="agt-sub-detail-row"><span class="agt-sub-detail-lbl">${styles.escapeHtml(lbl)}</span><span class="agt-sub-detail-val agt-num">${styles.escapeHtml(val)}</span></div>`
                )
                .join('')}</div>`
            : '';
          const openBtnHtml = canOpen
            ? `<button type="button" class="agt-sub-open-btn" data-open-subagent-id="${styles.escapeHtml(item.conversationId)}">Open in timeline ↗</button>`
            : '';
          if (tokGridHtml || rowsHtml || openBtnHtml) {
            detailsHtml = `<div class="agt-sub-details">${tokGridHtml}${rowsHtml}${openBtnHtml}</div>`;
          }
        }

        return `
          <div class="agt-sub-card" data-expanded="${String(isExpanded)}">
            <button type="button" class="agt-sub-item" data-subagent-id="${styles.escapeHtml(item.conversationId)}" aria-expanded="${String(isExpanded)}">
              <div class="agt-sub-top">
                <span class="agt-sub-title-wrap"><span class="agt-sub-title">${styles.escapeHtml(item.title)}</span>${rolePill}</span>
                <span class="agt-sub-badges">
                  ${compPill}
                  <span class="agt-sub-status"><span class="agt-dot" style="background:${dotColor}"></span><span>${styles.escapeHtml(item.status)}</span></span>
                  <span class="agt-sub-chev" aria-hidden="true">${isExpanded ? '▾' : '▸'}</span>
                </span>
              </div>
              <div class="agt-sub-model-row">
                <span class="agt-sub-model">${styles.escapeHtml(fullModel)}</span>
                ${metaRightHtml}
              </div>
              <div class="agt-sub-bar"><div class="agt-sub-bar-fill" style="width:${barW.toFixed(1)}%;background:${barColor};"></div></div>
              <div class="agt-sub-ctx-row">
                <span class="agt-sub-ctx agt-num">Context ${styles.escapeHtml(ctxTxt)}</span>
                ${activityTxt ? `<span class="agt-sub-activity agt-num">${styles.escapeHtml(activityTxt)}</span>` : ''}
              </div>
            </button>
            ${detailsHtml}
          </div>
        `;
      })
      .join('');

    return `
      <div class="agt-card agt-card-sub">
        <div class="agt-card-head">
          <span class="agt-card-title-wrap"><span class="agt-card-title">Subagents</span>${countPillHtml}</span>
          ${headRightHtml}
        </div>
        <div class="agt-sub-list">${listHtml}</div>
      </div>
    `;
  }

  function resolveCategoryDetail(cat, defaultEstimated = false) {
    if (cat?.detail && Array.isArray(cat.detail.items) && cat.detail.items.length > 0) {
      return cat.detail;
    }
    const children = Array.isArray(cat?.children) ? cat.children.filter((c) => c && c.label && (c.tokens || 0) > 0) : [];
    if (children.length === 0) return null;
    if (
      children.length === 1 &&
      String(children[0].label).trim().toLowerCase() === String(cat?.label || '').trim().toLowerCase()
    ) {
      return null;
    }
    const top = children.slice(0, 6);
    const overflow = children.slice(6);
    const moreTokens = overflow.reduce((s, c) => s + (Number(c.tokens) || 0), 0);
    return {
      countLabel: `${children.length} ${children.length === 1 ? 'item' : 'items'}`,
      isEstimated: Boolean(defaultEstimated),
      items: top.map((c) => ({ label: c.label, tokens: c.tokens })),
      moreCount: overflow.length,
      moreLabel: overflow.length > 0 ? `+${overflow.length} more` : '',
      moreTokens
    };
  }

  function renderContextDetailTipHtml(cat, palette, defaultEstimated = false) {
    const d = resolveCategoryDetail(cat, defaultEstimated);
    if (!d || !Array.isArray(d.items) || d.items.length === 0) return '';
    const catColors = palette?.contextCategories || {};
    const swatchColor = catColors[cat.key] || palette?.iceBlue || '#7db8e8';
    const isEst = Boolean(d.isEstimated);
    const estBadge = isEst ? '<span class="agt-tip-est">est.</span>' : '';
    const countPart = d.countLabel ? `<span class="agt-tip-cnt">· ${styles.escapeHtml(d.countLabel)}</span>` : '';
    const rowsHtml = d.items
      .map(
        (it) =>
          `<div class="agt-tip-row"><span class="agt-tip-lbl">${styles.escapeHtml(it.label)}</span><span class="agt-tip-val agt-num">${styles.formatDetailTokens(it.tokens, { isEstimated: isEst })}</span></div>`
      )
      .join('');
    const moreHtml =
      d.moreCount > 0 && d.moreLabel
        ? `<div class="agt-tip-more"><span>${styles.escapeHtml(d.moreLabel)}</span><span class="agt-tip-more-val agt-num">${styles.formatDetailTokens(d.moreTokens, { isEstimated: isEst })}</span></div>`
        : '';
    return `<div class="agt-tip-head"><span class="agt-tip-head-main"><span class="agt-swatch" style="background:${swatchColor};"></span><span class="agt-tip-cat">${styles.escapeHtml(cat.label)}</span>${countPart}</span>${estBadge}</div><div class="agt-tip-rows">${rowsHtml}</div>${moreHtml}`;
  }

  return {
    CACHE_WINDOW_MS,
    buildSpeedIconSvg,
    buildSubagentIconSvg,
    buildContextTrendSvg,
    formatCompactionParts,
    renderSessionCard,
    renderContextCard,
    renderContextDetailTipHtml,
    renderSubagentsCard
  };
});
