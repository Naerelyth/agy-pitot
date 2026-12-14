(function (root, factory) {
  const mod =
    typeof module === 'object' && module.exports
      ? { hostContracts: require('./host-contracts') }
      : { hostContracts: root.__AgyPitotModules.hostContracts };
  const api = factory(mod.hostContracts);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const mods = (root.__AgyPitotModules = root.__AgyPitotModules || {});
  mods.domAnchors = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (hostContracts) {
  'use strict';

  const {
    UUID_RE,
    HOST_DOM_CONTRACTS,
    CONTEXT_INDICATOR_PREF_KEY,
    HOST_OVERRIDE_STYLE_ID,
    PANE_BOUNDARY_SELECTOR,
    AUX_PANE_SELECTOR,
    SIDE_QUESTION_SCOPE_SELECTOR,
    SIDE_QUESTION_MARKER_SELECTOR,
    AUX_OWNER_MARKER_SELECTOR,
    parseConversationIdsFromUrl,
    parseActiveConversationFromUrl,
    isComposerHostEl,
    parseContextWindowHint,
    extractModelHint,
    extractGeminiIconFromAnchors,
    parseIndicatorBool,
    createHostIndicatorGate
  } = hostContracts;

  function isGenuineChildRect(rect, parentRect) {
    return Boolean(
      rect &&
      parentRect &&
      Number.isFinite(rect.width) &&
      rect.width > 0 &&
      Number.isFinite(rect.left) &&
      Number.isFinite(rect.right) &&
      rect.right >= rect.left &&
      Math.abs((rect.right - rect.left) - rect.width) <= 2 &&
      rect.left >= parentRect.left - 6 &&
      rect.right <= parentRect.right + 6
    );
  }

  function computeComposerLayout({
    footerWidth = null,
    nativeLeftWidth = null,
    nativeRightWidth = null,
    hasSubagents = false,
    hasModelPill = false,
    modelTruncated = false,
    canFallbackRow = true,
    prevLayout = null
  } = {}) {
    const HYSTERESIS = 16;
    const neededFull = 148 + (hasSubagents ? 46 : 0) + (hasModelPill ? 76 : 0);
    const neededCompact = 126 + (hasSubagents ? 40 : 0) + (hasModelPill ? 64 : 0);
    const neededTight = 92 + (hasSubagents ? 36 : 0) + (hasModelPill ? 56 : 0);
    const neededIcons = 58 + (hasSubagents ? 26 : 0);

    const pickFallbackDensity = (w) => {
      if (w === null || w >= 260) return 'full';
      if (w >= 210) return 'compact';
      if (w >= 165) return 'tight';
      return 'icons';
    };

    const TIER_RANK = { minimal: 0, icons: 1, tight: 2, compact: 3, full: 4 };
    const prevInlineRank = prevLayout
      ? prevLayout.useFallback
        ? 0
        : (TIER_RANK[prevLayout.density] ?? 4)
      : 4;

    if (
      footerWidth !== null &&
      nativeLeftWidth !== null &&
      nativeRightWidth !== null &&
      Number.isFinite(footerWidth) &&
      Number.isFinite(nativeLeftWidth) &&
      Number.isFinite(nativeRightWidth)
    ) {
      const room = footerWidth - nativeLeftWidth - nativeRightWidth - 16;
      const needWithHyst = (base, targetRank) => (prevInlineRank < targetRank ? base + HYSTERESIS : base);

      if (!modelTruncated) {
        if (room >= needWithHyst(neededFull, 4)) return { useFallback: false, density: 'full' };
        if (room >= needWithHyst(neededCompact, 3)) return { useFallback: false, density: 'compact' };
        if (room >= needWithHyst(neededTight, 2)) return { useFallback: false, density: 'tight' };
      }
      if (room >= needWithHyst(neededIcons, 1)) return { useFallback: false, density: 'icons' };
      if (canFallbackRow) return { useFallback: true, density: pickFallbackDensity(footerWidth) };
      return { useFallback: false, density: 'minimal' };
    }

    if (footerWidth !== null && footerWidth < 220 && canFallbackRow) {
      return { useFallback: true, density: footerWidth >= 165 ? 'tight' : 'icons' };
    }
    if (modelTruncated || (footerWidth !== null && footerWidth < 360)) {
      if (footerWidth !== null && footerWidth < 180 && !canFallbackRow) {
        return { useFallback: false, density: 'minimal' };
      }
      return { useFallback: false, density: 'icons' };
    }
    if (footerWidth !== null && footerWidth < 460) return { useFallback: false, density: 'tight' };
    if (footerWidth !== null && footerWidth < 560) return { useFallback: false, density: 'compact' };
    return { useFallback: false, density: 'full' };
  }

  function isHorizontalFlexContainer(el, win = null) {
    if (!el) return false;
    try {
      const cs = win && typeof win.getComputedStyle === 'function' ? win.getComputedStyle(el) : null;
      if (cs && cs.display) {
        return (
          (cs.display === 'flex' || cs.display === 'inline-flex') &&
          cs.flexDirection !== 'column' &&
          cs.flexDirection !== 'column-reverse'
        );
      }
    } catch {}
    const cls = String(el.className || '');
    return !/\bflex-col\b/.test(cls) && /\b(?:inline-)?flex\b/.test(cls);
  }

  function resolveModelFlexAnchor(el, composerFooter, inputBox, win = null) {
    if (!el) return null;
    let hasFlexAncestor = false;
    for (let p = el.parentElement; p && p !== inputBox; p = p.parentElement) {
      if (isHorizontalFlexContainer(p, win)) {
        hasFlexAncestor = true;
        break;
      }
      if (p === composerFooter) break;
    }
    if (!hasFlexAncestor) return el;
    let anchor = el;
    while (anchor && anchor.parentElement && anchor.parentElement !== inputBox) {
      if (isHorizontalFlexContainer(anchor.parentElement, win)) return anchor;
      if (anchor.parentElement === composerFooter) break;
      anchor = anchor.parentElement;
    }
    return anchor;
  }

  function readCascadeIdAttr(el) {
    if (!el || typeof el.getAttribute !== 'function') return null;
    const raw = (el.getAttribute('data-cascade-id') || '').trim();
    return UUID_RE.test(raw) ? raw : null;
  }

  function isElementVisible(el, win = null) {
    if (!el || el.hidden === true) return false;
    if (el.hasAttribute?.('hidden') || el.hasAttribute?.('inert')) return false;
    if (el.closest?.('[hidden], [inert]')) return false;
    try {
      const cs = win && typeof win.getComputedStyle === 'function' ? win.getComputedStyle(el) : null;
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
    } catch {}
    return true;
  }

  function extractFiberInfo(el, boundary = null) {
    const result = { cascadeId: null, isSideQuestion: false };
    if (!el || typeof el !== 'object') return result;
    let fiberKey = null;
    try {
      fiberKey = Object.keys(el).find((k) => k.startsWith('__reactFiber$')) || null;
    } catch {
      return result;
    }
    if (!fiberKey) return result;

    let fiber = el[fiberKey];
    for (let hops = 0; fiber && hops < 48; fiber = fiber.return, hops++) {
      if (
        boundary &&
        typeof boundary.contains === 'function' &&
        fiber.stateNode &&
        typeof fiber.stateNode === 'object' &&
        fiber.stateNode.nodeType === 1 &&
        !boundary.contains(fiber.stateNode)
      ) {
        break;
      }
      const p = fiber.memoizedProps;
      if (!p || typeof p !== 'object') continue;
      const rawConvProp = typeof p.conversationId === 'string' ? p.conversationId.trim() : '';
      const isDraftSideQuestionId = rawConvProp.startsWith('sideQuestion__');
      if (
        p.isSideQuestion === true ||
        p.value?.isSideQuestion === true ||
        isDraftSideQuestionId ||
        p.sideQuestionOwnerId !== undefined
      ) {
        result.isSideQuestion = true;
      }
      if (isDraftSideQuestionId) {
        return result;
      }
      const candidates = [
        p.conversationId,
        p.effectiveCascadeId,
        p.cascadeId,
        p.value?.conversationId,
        p.value?.effectiveCascadeId,
        p.value?.cascadeId,
        p.value?.cascadeContext?.cascadeId,
        p.value?.cascadeContext?.state?.conversationId
      ];
      for (const c of candidates) {
        if (typeof c === 'string') {
          const trimmed = c.trim();
          if (UUID_RE.test(trimmed)) {
            result.cascadeId = trimmed;
            return result;
          }
        }
      }
      if (
        result.isSideQuestion &&
        (Object.prototype.hasOwnProperty.call(p, 'conversationId') ||
          Object.prototype.hasOwnProperty.call(p, 'effectiveCascadeId') ||
          Object.prototype.hasOwnProperty.call(p, 'cascadeId'))
      ) {
        return result;
      }
    }
    return result;
  }

  function extractComposerFiberInfo(el, card, composerFooter = null, boundary = null) {
    const probes = [el, card, composerFooter];
    let seenSideQuestion = false;
    for (let i = 0; i < probes.length; i++) {
      const node = probes[i];
      if (!node || (i > 0 && probes.indexOf(node) < i)) continue;
      const info = extractFiberInfo(node, boundary);
      if (info.cascadeId) {
        return { cascadeId: info.cascadeId, isSideQuestion: seenSideQuestion || info.isSideQuestion };
      }
      if (info.isSideQuestion) seenSideQuestion = true;
    }
    return { cascadeId: null, isSideQuestion: seenSideQuestion };
  }

  function resolveDomConversationOwner(
    el,
    { card = null, inputBox = null, composerFooter = null, isSubagentCard = false, win = null } = {}
  ) {
    const startEl = inputBox || card || el;
    let isAuxPane = Boolean(startEl?.closest?.(AUX_PANE_SELECTOR) || el?.closest?.(AUX_PANE_SELECTOR));
    let isSideQuestion = Boolean(
      startEl?.closest?.(SIDE_QUESTION_SCOPE_SELECTOR) || el?.closest?.(SIDE_QUESTION_SCOPE_SELECTOR)
    );
    let budget = 96;
    const makeOwner = (cascadeId, hasScopedOwner, aux, sideQ) => ({
      cascadeId,
      hasScopedOwner,
      isAuxPane: Boolean(aux),
      isSideQuestion: Boolean(sideQ)
    });

    const scanSiblingBranches = (scope, branch) => {
      const markers = [];
      let evidence = false;
      let sideQuestionSeen = false;
      let otherComposer = false;
      const children = Array.from(scope?.children || []);
      if (children.length - 1 > budget) {
        return { markers, evidence, sideQuestionSeen, otherComposer, limited: true };
      }
      const stack = [];
      for (const ch of children) {
        if (ch && ch !== branch) stack.push({ node: ch, depth: 0 });
      }
      while (stack.length > 0) {
        if (--budget < 0) return { markers, evidence, sideQuestionSeen, otherComposer, limited: true };
        const { node, depth } = stack.pop();
        if (!node || isComposerHostEl(node)) continue;
        if (node.matches?.(AUX_OWNER_MARKER_SELECTOR)) {
          evidence = true;
          if (node.matches?.(SIDE_QUESTION_MARKER_SELECTOR)) sideQuestionSeen = true;
          if (isElementVisible(node, win)) markers.push(node);
          continue;
        }
        if (!isElementVisible(node, win)) continue;
        if (node.matches?.('[data-testid="conversation-view"]')) {
          const innerInputs = Array.from(node.querySelectorAll?.('[data-testid="agent-input-box"]') || []);
          const hasInnerComposer = innerInputs.some((inp) => !isComposerHostEl(inp) && isElementVisible(inp, win));
          if (hasInnerComposer) otherComposer = true;
          else {
            evidence = true;
            if (node.hasAttribute?.('data-cascade-id')) markers.push(node);
          }
          continue;
        }
        if (node.matches?.(PANE_BOUNDARY_SELECTOR)) continue;
        if (node.matches?.('[data-testid="agent-input-box"], .surface-composer-card')) {
          otherComposer = true;
          continue;
        }
        const tag = String(node.tagName || '').toUpperCase();
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE' || tag === 'SVG') continue;
        const subChildren = Array.from(node.children || []);
        if ((subChildren.length > 0 && depth >= 8) || subChildren.length + stack.length > budget) {
          return { markers, evidence, sideQuestionSeen, otherComposer, limited: true };
        }
        for (const subCh of subChildren) {
          if (subCh) stack.push({ node: subCh, depth: depth + 1 });
        }
      }
      return { markers, evidence, sideQuestionSeen, otherComposer, limited: false };
    };

    let branch = null;
    let hops = 0;
    const body = startEl?.ownerDocument?.body || null;
    const docEl = startEl?.ownerDocument?.documentElement || null;

    for (let scope = startEl; scope && scope !== body && scope !== docEl; branch = scope, scope = scope.parentElement) {
      if (++hops > 32) break;

      if (scope.matches?.('[data-testid="conversation-view"]')) {
        if (scope.hasAttribute?.('data-cascade-id')) {
          return makeOwner(readCascadeIdAttr(scope), true, isAuxPane, isSideQuestion);
        }
        const fiber = extractComposerFiberInfo(el, card, composerFooter, scope);
        if (fiber.cascadeId) {
          return makeOwner(fiber.cascadeId, true, isAuxPane || fiber.isSideQuestion, isSideQuestion || fiber.isSideQuestion);
        }
        break;
      }

      if (scope === startEl && scope.hasAttribute?.('data-cascade-id')) {
        return makeOwner(readCascadeIdAttr(scope), true, isAuxPane, isSideQuestion);
      }

      if (branch) {
        const scan = scanSiblingBranches(scope, branch);
        if (scan.sideQuestionSeen) isSideQuestion = true;
        if (scan.limited && (isSubagentCard || isAuxPane || scope.closest?.(AUX_PANE_SELECTOR))) {
          const fiber = extractComposerFiberInfo(el, card, composerFooter, scope);
          return makeOwner(fiber.cascadeId, true, true, isSideQuestion || fiber.isSideQuestion);
        }
        if (!scan.limited) {
          if (scan.evidence && (!scan.otherComposer || isAuxPane || isSideQuestion || isSubagentCard)) {
            isAuxPane = true;
            if (!scan.otherComposer && scan.markers.length === 1) {
              const marker = scan.markers[0];
              const markerId = readCascadeIdAttr(marker);
              if (markerId) return makeOwner(markerId, true, true, isSideQuestion);
              if (
                marker.matches?.(SIDE_QUESTION_MARKER_SELECTOR) &&
                marker.querySelector?.('[data-testid="side-question-tab-empty"]')
              ) {
                return makeOwner(null, true, true, true);
              }
              const fiber = extractComposerFiberInfo(el, card, composerFooter, scope);
              return makeOwner(fiber.cascadeId, true, true, isSideQuestion || fiber.isSideQuestion);
            }
            return makeOwner(null, true, true, isSideQuestion);
          }
          if (scan.otherComposer) {
            const fiber = extractComposerFiberInfo(el, card, composerFooter, branch);
            if (fiber.cascadeId) {
              return makeOwner(fiber.cascadeId, true, isAuxPane || fiber.isSideQuestion, isSideQuestion || fiber.isSideQuestion);
            }
            if (isAuxPane || isSideQuestion || fiber.isSideQuestion || isSubagentCard) {
              return makeOwner(null, true, true, isSideQuestion || fiber.isSideQuestion);
            }
            break;
          }
        }
      }

      if (scope.hasAttribute?.('data-cascade-id')) {
        return makeOwner(readCascadeIdAttr(scope), true, isAuxPane, isSideQuestion);
      }

      if (scope.matches?.(PANE_BOUNDARY_SELECTOR)) {
        const fiber = extractComposerFiberInfo(el, card, composerFooter, scope);
        if (fiber.cascadeId) {
          return makeOwner(fiber.cascadeId, true, isAuxPane || fiber.isSideQuestion, isSideQuestion || fiber.isSideQuestion);
        }
        if (scope.matches?.(AUX_PANE_SELECTOR) || isAuxPane || fiber.isSideQuestion || isSubagentCard) {
          return makeOwner(null, true, true, isSideQuestion || fiber.isSideQuestion);
        }
        break;
      }
    }

    const fiber = extractComposerFiberInfo(el, card, composerFooter, null);
    if (fiber.cascadeId) {
      return makeOwner(fiber.cascadeId, true, isAuxPane || fiber.isSideQuestion, isSideQuestion || fiber.isSideQuestion);
    }
    if (fiber.isSideQuestion || isAuxPane) {
      return makeOwner(null, true, true, isSideQuestion || fiber.isSideQuestion);
    }
    return makeOwner(null, false, false, false);
  }

  function isFlexStretchedNode(el, boxRect, win = null) {
    if (!el) return false;
    const cls = String(el.className || '');
    if (/\bflex-1\b|\bflex-grow\b|\bgrow\b/.test(cls)) return true;
    try {
      const cs = win && typeof win.getComputedStyle === 'function' ? win.getComputedStyle(el) : null;
      if (cs && Number(cs.flexGrow) > 0) return true;
    } catch {}
    if (boxRect && boxRect.width > 0) {
      const r = el.getBoundingClientRect?.();
      const kids = Array.from(el.children || []).filter((ch) => ch && !isComposerHostEl(ch));
      if (isGenuineChildRect(r, boxRect) && kids.length > 0) {
        let sum = 0;
        let allValid = true;
        for (const ch of kids) {
          const cr = ch.getBoundingClientRect?.();
          if (!isGenuineChildRect(cr, boxRect)) {
            allValid = false;
            break;
          }
          sum += cr.width + 4;
        }
        if (allValid && r.width > sum + 48) return true;
      }
    }
    return false;
  }

  function resolveSubagentLeftAnchor(hostChildren, boxRect, win = null) {
    if (!Array.isArray(hostChildren) || hostChildren.length < 2 || !hostChildren[0]) {
      return { leftCluster: null, extraLeftWidth: 0, extraLeftValid: true };
    }
    let container = hostChildren[0];
    let extraLeftWidth = 0;
    let extraLeftValid = true;
    const isLeafIconTextOnly = (kids) =>
      kids.length > 0 &&
      kids.every((k) => {
        const t = String(k.tagName || '').toUpperCase();
        return t === 'SVG' || t === 'SPAN' || t === 'PATH' || t === 'I';
      });

    for (let depth = 0; depth < 4; depth++) {
      const kids = Array.from(container.children || []).filter((ch) => ch && !isComposerHostEl(ch));
      if (!kids.length) break;
      if (kids.length === 1) {
        const only = kids[0];
        const tag = String(only.tagName || '').toUpperCase();
        const onlyKids = Array.from(only.children || []).filter((ch) => ch && !isComposerHostEl(ch));
        if (
          tag !== 'BUTTON' &&
          tag !== 'SVG' &&
          tag !== 'SPAN' &&
          tag !== 'PATH' &&
          onlyKids.length > 0 &&
          isHorizontalFlexContainer(only, win) &&
          (!isLeafIconTextOnly(onlyKids) || isFlexStretchedNode(only, boxRect, win))
        ) {
          container = only;
          continue;
        }
        break;
      }
      const lastKid = kids[kids.length - 1];
      const lastTag = String(lastKid.tagName || '').toUpperCase();
      const lastKids = Array.from(lastKid.children || []).filter((ch) => ch && !isComposerHostEl(ch));
      if (
        lastTag !== 'BUTTON' &&
        lastTag !== 'SVG' &&
        lastKids.length > 0 &&
        isHorizontalFlexContainer(lastKid, win) &&
        isFlexStretchedNode(lastKid, boxRect, win)
      ) {
        if (boxRect && boxRect.width > 0 && extraLeftValid) {
          for (let i = 0; i < kids.length - 1; i++) {
            const cr = kids[i].getBoundingClientRect?.();
            if (!isGenuineChildRect(cr, boxRect)) {
              extraLeftValid = false;
              break;
            }
            extraLeftWidth += cr.width + 4;
          }
        }
        container = lastKid;
        continue;
      }
      break;
    }

    return { leftCluster: container, extraLeftWidth, extraLeftValid };
  }

  function buildComposerAnchor(el, key, isFocused, isSubagentCard = false, win = null) {
    const card = isSubagentCard ? el : el.closest?.('.surface-composer-card') || null;
    const inputBox = el.closest?.('[data-testid="agent-input-box"]') || null;
    const composerFooter = isSubagentCard
      ? el.querySelector?.('.agy-composer-footer') || el
      : el.closest?.('.agy-composer-footer') || null;
    const owner = resolveDomConversationOwner(el, { card, inputBox, composerFooter, isSubagentCard, win });

    const hostChildren = composerFooter
      ? Array.from(composerFooter.children || []).filter((ch) => ch && !isComposerHostEl(ch))
      : [];

    let leftCluster = null;
    let modelAnchor = null;
    let extraLeftWidth = 0;
    let extraLeftValid = true;
    if (!isSubagentCard && composerFooter) {
      let cur = el;
      while (cur && cur.parentElement && cur.parentElement !== composerFooter) cur = cur.parentElement;
      if (cur && cur.parentElement === composerFooter) leftCluster = cur;
      modelAnchor = resolveModelFlexAnchor(el, composerFooter, inputBox, win);
    }

    const lastChild = isSubagentCard
      ? hostChildren[hostChildren.length - 1] || null
      : hostChildren.length >= 2
        ? hostChildren[hostChildren.length - 1]
        : null;
    let rightCluster = lastChild && lastChild !== leftCluster ? lastChild : null;

    const footerRow = isSubagentCard ? composerFooter : modelAnchor?.parentElement || el.parentElement || null;
    const boxRect =
      composerFooter?.getBoundingClientRect?.() ||
      inputBox?.getBoundingClientRect?.() ||
      footerRow?.getBoundingClientRect?.() ||
      null;
    const width = boxRect && boxRect.width > 0 ? boxRect.width : null;

    if (isSubagentCard && composerFooter) {
      const subLeft = resolveSubagentLeftAnchor(hostChildren, boxRect, win);
      leftCluster = subLeft.leftCluster;
      extraLeftWidth = subLeft.extraLeftWidth;
      extraLeftValid = subLeft.extraLeftValid;
      if (rightCluster && rightCluster === leftCluster) rightCluster = null;
    }

    const modelTruncated = Boolean(
      !isSubagentCard && el && Number(el.clientWidth) > 0 && Number(el.scrollWidth) > Number(el.clientWidth) + 2
    );

    let nativeLeftWidth = null;
    let nativeRightWidth = null;
    if (boxRect && boxRect.width > 0 && extraLeftValid) {
      const leftRow =
        !isSubagentCard && modelAnchor?.parentElement && modelAnchor.parentElement !== composerFooter
          ? modelAnchor.parentElement
          : leftCluster;
      const leftHostNodes = leftRow
        ? Array.from(leftRow.children || []).filter((ch) => ch && !isComposerHostEl(ch))
        : hostChildren.filter((ch) => ch !== rightCluster);
      if (leftHostNodes.length > 0) {
        let sumLeft = extraLeftWidth;
        let allLeftValid = true;
        for (const ch of leftHostNodes) {
          const cr = ch.getBoundingClientRect?.();
          if (!isGenuineChildRect(cr, boxRect)) {
            allLeftValid = false;
            break;
          }
          let cw = cr.width;
          if (ch === modelAnchor && Number(el.scrollWidth) > 0) {
            cw = Math.max(cw, Math.min(320, Number(el.scrollWidth)));
          }
          sumLeft += cw + 4;
        }
        if (allLeftValid && sumLeft > 0) nativeLeftWidth = sumLeft;
      }

      if (nativeLeftWidth !== null) {
        if (!rightCluster) {
          nativeRightWidth = 0;
        } else {
          const rr = rightCluster.getBoundingClientRect?.();
          if (isGenuineChildRect(rr, boxRect)) nativeRightWidth = rr.width;
          else nativeLeftWidth = null;
        }
      }
    }

    return {
      key,
      isFocused,
      isSubagentCard,
      isAuxPane: owner.isAuxPane,
      isSideQuestion: owner.isSideQuestion,
      hasScopedOwner: owner.hasScopedOwner,
      trigger: isSubagentCard ? null : el,
      modelAnchor,
      modelTruncated,
      nativeLeftWidth,
      nativeRightWidth,
      composerFooter,
      leftCluster,
      rightCluster,
      footerRow,
      inputBox,
      width,
      contextLimitHint: isSubagentCard ? null : parseContextWindowHint(el.getAttribute?.('data-context-window')),
      modelHint: isSubagentCard ? null : extractModelHint(el),
      hasCascadeAttr: owner.hasScopedOwner,
      cascadeId: owner.cascadeId
    };
  }

  function findComposerAnchors(doc, win = typeof window !== 'undefined' ? window : null) {
    if (!doc || typeof doc.querySelector !== 'function') return [];
    const matched =
      typeof doc.querySelectorAll === 'function'
        ? Array.from(doc.querySelectorAll('[data-testid="model-selector-trigger"], .surface-composer-card'))
        : [];
    if (!matched.length) {
      const single = doc.querySelector('[data-testid="model-selector-trigger"]');
      if (single) matched.push(single);
    }
    if (!matched.length) return [];

    const triggers = [];
    const cards = [];
    for (const el of matched) {
      if (el.getAttribute?.('data-testid') === 'model-selector-trigger' || el.matches?.('[data-testid="model-selector-trigger"]')) {
        triggers.push(el);
      } else {
        cards.push(el);
      }
    }

    const coveredCards = new Set();
    for (const trigger of triggers) {
      const card = trigger.closest?.('.surface-composer-card');
      if (card) coveredCards.add(card);
    }

    const targets = triggers.map((el) => ({ el, isSubagentCard: false }));
    for (const card of cards) {
      if (coveredCards.has(card)) continue;
      if (card.querySelector?.('.agy-composer-footer') || card.closest?.('[data-cascade-id]')) {
        targets.push({ el: card, isSubagentCard: true });
      }
    }
    if (!targets.length) return [];

    const usedKeys = new Set();
    return targets.map(({ el, isSubagentCard }, idx) => {
      const paneEl = el.closest?.('[data-pane-id]') || null;
      const paneId = (paneEl?.getAttribute?.('data-pane-id') || '').trim();
      const isFocused = !el.closest?.('[data-pane-unfocused]');
      const anchor = buildComposerAnchor(el, '', isFocused, isSubagentCard, win);
      const baseKey = anchor.isSubagentCard
        ? `sub:${paneId || idx}`
        : anchor.isSideQuestion
          ? `btw:${paneId || idx}`
          : paneId
            ? `pane:${paneId}`
            : `idx:${idx}`;
      let key = baseKey;
      let suffix = 2;
      while (usedKeys.has(key)) key = `${baseKey}#${suffix++}`;
      usedKeys.add(key);
      anchor.key = key;
      return anchor;
    });
  }

  function resolvePaneConversationId(anchor, href, paneIndex = 0, totalPanes = 1) {
    if (anchor?.hasCascadeAttr || anchor?.hasScopedOwner) return anchor.cascadeId || null;
    if (anchor?.isAuxPane || anchor?.isSideQuestion) return anchor.cascadeId || null;
    if (anchor?.isSubagentCard) {
      if (anchor.cascadeId) return anchor.cascadeId;
      if (totalPanes > 1) return null;
    }
    const { ids, focusedId } = parseConversationIdsFromUrl(href);
    if (totalPanes <= 1) return focusedId || ids[0] || null;
    if (ids.length >= totalPanes) return ids[paneIndex] || null;
    if (anchor?.isFocused) return focusedId || ids[0] || null;
    return ids[paneIndex] || null;
  }

  function isExcludedTopbarScope(el) {
    return Boolean(
      el?.closest?.(
        '[data-side-panel-focus-scope], aside, [role="dialog"], [data-testid="webview-url-bar-draft-capsule"]'
      )
    );
  }

  function hasDocumentLayout(doc) {
    const rootRect = doc?.documentElement?.getBoundingClientRect?.() || doc?.body?.getBoundingClientRect?.();
    return Boolean(rootRect && (rootRect.width > 0 || rootRect.height > 0));
  }

  function isHiddenBoxStyle(s) {
    return Boolean(
      s && (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0' || s.pointerEvents === 'none')
    );
  }

  function isTopbarStyleVisible(el, doc, win) {
    if (!el || isExcludedTopbarScope(el)) return false;
    for (let cur = el; cur && cur !== doc?.body && cur !== doc?.documentElement; cur = cur.parentElement) {
      if (cur.hidden === true || cur.hasAttribute?.('hidden') || cur.getAttribute?.('aria-hidden') === 'true') {
        return false;
      }
      if (isHiddenBoxStyle(cur.style)) return false;
      if (win && typeof win.getComputedStyle === 'function') {
        try {
          if (isHiddenBoxStyle(win.getComputedStyle(cur))) return false;
        } catch {}
      }
    }
    return true;
  }

  function isTopbarCandidateVisible(el, doc, win) {
    if (!isTopbarStyleVisible(el, doc, win)) return false;
    const rect = el.getBoundingClientRect?.();
    if (rect && (el._rect || hasDocumentLayout(doc)) && (rect.width <= 0 || rect.height <= 0)) return false;
    return true;
  }

  function hasLeftNavInside(el) {
    return Boolean(
      el?.querySelector?.(
        '[data-testid="sidebar-toggle"], [data-testid="app-icon-new-conversation-button"], [data-testid="sidebar-search-button"]'
      )
    );
  }

  function findFirstVisibleTopbarEl(root, doc, selectors, win, { skipPaneScoped = false } = {}) {
    let revealFallback = null;
    for (const sel of selectors) {
      const single = root?.querySelector?.(sel) || null;
      if (!single) continue;
      const singleOk =
        single.id !== 'agy-pitot-topbar' &&
        (!skipPaneScoped || !single.closest?.('[data-pane-id]')) &&
        isTopbarCandidateVisible(single, doc, win);
      if (singleOk && !single.closest?.('[data-reveal-on-hover]')) return single;
      if (singleOk && !revealFallback) revealFallback = single;
      const list = root?.querySelectorAll ? root.querySelectorAll(sel) : null;
      if (list && list.length > 1) {
        for (const el of list) {
          if (!el || el.id === 'agy-pitot-topbar') continue;
          if (skipPaneScoped && el.closest?.('[data-pane-id]')) continue;
          if (!isTopbarCandidateVisible(el, doc, win)) continue;
          if (el.closest?.('[data-reveal-on-hover]')) {
            if (!revealFallback) revealFallback = el;
            continue;
          }
          return el;
        }
      }
    }
    return revealFallback;
  }

  function resolveFlexRightAnchor(actionEl, doc, titlebarRoot, win) {
    let hasFlexAncestor = false;
    for (let p = actionEl.parentElement; p && p !== doc.body && p !== titlebarRoot; p = p.parentElement) {
      if (isHorizontalFlexContainer(p, win)) {
        hasFlexAncestor = true;
        break;
      }
    }
    if (hasFlexAncestor) {
      let anchor = actionEl;
      while (
        anchor &&
        anchor.parentElement &&
        anchor.parentElement !== doc.body &&
        anchor.parentElement !== titlebarRoot &&
        !isHorizontalFlexContainer(anchor.parentElement, win)
      ) {
        anchor = anchor.parentElement;
      }
      while (
        anchor &&
        anchor.parentElement &&
        anchor.parentElement.parentElement &&
        anchor.parentElement.parentElement !== doc.body &&
        anchor.parentElement.parentElement !== titlebarRoot &&
        isHorizontalFlexContainer(anchor.parentElement.parentElement, win) &&
        !hasLeftNavInside(anchor.parentElement.parentElement) &&
        !anchor.parentElement.parentElement.querySelector?.('[data-testid="window-controls-reserve"]') &&
        !anchor.parentElement.querySelector?.('[data-testid="right-cluster-fade"]')
      ) {
        anchor = anchor.parentElement;
      }
      if (anchor && anchor.parentElement && isHorizontalFlexContainer(anchor.parentElement, win)) {
        return { container: anchor.parentElement, beforeNode: anchor, placement: 'right' };
      }
    }
    return { container: actionEl.parentElement, beforeNode: actionEl, placement: 'right' };
  }

  function findGlobalNavElement(doc, selector, win) {
    return findFirstVisibleTopbarEl(doc, doc, [selector], win);
  }

  function findTopbarAnchor(doc, win = typeof window !== 'undefined' ? window : null) {
    if (!doc || typeof doc.querySelector !== 'function') return null;

    const titlebarRoot = doc.querySelector('[class*="@container/titlebar"]') || null;
    const isSplitPanes = Boolean(doc.querySelector('[data-split-panes="true"]'));

    if (isSplitPanes) {
      const outerRightEl = findFirstVisibleTopbarEl(
        doc,
        doc,
        ['[data-testid="toggle-maximize-pane"]', '[data-testid="toggle-aux-sidebar"]'],
        win,
        { skipPaneScoped: true }
      );
      if (outerRightEl && outerRightEl.parentElement) {
        return resolveFlexRightAnchor(outerRightEl, doc, titlebarRoot, win);
      }
    }

    // 1. Primary: Persistent outer right-hand status/action shell (`[◎ 88%] ⋮ Open IDE ⊞ ◨`)
    const paneToolbar = findFirstVisibleTopbarEl(doc, doc, ['[data-testid="pane-titlebar-toolbar"]'], win);
    if (paneToolbar && paneToolbar.parentElement) {
      const rightShell = paneToolbar.parentElement;
      if (
        rightShell !== doc.body &&
        rightShell !== doc.documentElement &&
        rightShell !== titlebarRoot &&
        isHorizontalFlexContainer(rightShell, win) &&
        !hasLeftNavInside(rightShell) &&
        isTopbarCandidateVisible(rightShell, doc, win)
      ) {
        const firstHostChild = Array.from(rightShell.children || []).find(
          (c) => c.id !== 'agy-pitot-topbar' && isTopbarCandidateVisible(c, doc, win)
        );
        if (firstHostChild) {
          return { container: rightShell, beforeNode: firstHostChild, placement: 'right' };
        }
      }
    }

    const rightActionSelectors = [
      '[data-testid="titlebar-more-actions"]',
      '[data-testid="toggle-overview-panel"]',
      '[data-testid="open-editor-single"]',
      '[data-testid="open-editor-empty"]',
      '[data-testid="toggle-bottom-terminal-panel"]',
      '[data-testid="toggle-maximize-pane"]',
      '[data-testid="toggle-aux-sidebar"]'
    ];
    const actionEl = findFirstVisibleTopbarEl(doc, doc, rightActionSelectors, win);
    if (actionEl && actionEl.parentElement) {
      return resolveFlexRightAnchor(actionEl, doc, titlebarRoot, win);
    }

    // 2. Fallback: Titlebar right-end container (survives empty home screen when action buttons are hidden)
    for (const barSel of ['[data-testid="pane-titlebar-toolbar"]', '[class*="@container/titlebar"]']) {
      let bar = findFirstVisibleTopbarEl(doc, doc, [barSel], win);
      if (!bar && barSel.includes('toolbar')) {
        const rawTb = doc.querySelector(barSel);
        if (
          rawTb &&
          rawTb.id !== 'agy-pitot-topbar' &&
          !rawTb.closest?.('[data-reveal-on-hover]') &&
          isTopbarStyleVisible(rawTb, doc, win) &&
          (!rawTb.parentElement || isTopbarCandidateVisible(rawTb.parentElement, doc, win))
        ) {
          bar = rawTb;
        }
      }
      if (!bar) continue;
      const hostChildren = Array.from(bar.children || []).filter((c) => c.id !== 'agy-pitot-topbar');
      const rightGroup = hostChildren.length > 1 ? hostChildren[hostChildren.length - 1] : null;
      if (rightGroup && isTopbarCandidateVisible(rightGroup, doc, win)) {
        const firstInRight =
          Array.from(rightGroup.children || []).find(
            (c) => c.id !== 'agy-pitot-topbar' && isTopbarCandidateVisible(c, doc, win)
          ) || null;
        return { container: rightGroup, beforeNode: firstInRight, placement: 'right' };
      }
      if (barSel.includes('toolbar')) {
        if (
          hostChildren.length === 1 &&
          String(hostChildren[0].tagName || '').toUpperCase() === 'DIV' &&
          isHorizontalFlexContainer(hostChildren[0], win) &&
          isTopbarStyleVisible(hostChildren[0], doc, win)
        ) {
          const firstInInner = findFirstVisibleTopbarEl(hostChildren[0], doc, ['button'], win);
          return { container: hostChildren[0], beforeNode: firstInInner, placement: 'right' };
        }
        const firstBtn = findFirstVisibleTopbarEl(bar, doc, ['button'], win);
        return { container: bar, beforeNode: firstBtn, placement: 'right' };
      }
      return { container: bar, beforeNode: null, placement: 'right', appendEnd: true };
    }

    const reserveEl = doc.querySelector('[data-testid="window-controls-reserve"]');
    const reserveParent = reserveEl?.parentElement;
    if (reserveParent && isTopbarCandidateVisible(reserveParent, doc, win)) {
      const reserveCluster = Array.from(reserveParent.children || []).find(
        (c) =>
          c !== reserveEl &&
          c.id !== 'agy-pitot-topbar' &&
          isHorizontalFlexContainer(c, win) &&
          isTopbarStyleVisible(c, doc, win)
      );
      if (reserveCluster) {
        return { container: reserveCluster, beforeNode: null, placement: 'right' };
      }
    }

    // 3. Structural Fallback: Top-left global navigation cluster when no right/titlebar container exists
    const searchBtn = findGlobalNavElement(doc, '[data-testid="sidebar-search-button"]', win);
    if (searchBtn && searchBtn.parentElement) {
      return { container: searchBtn.parentElement, beforeNode: null, placement: 'left' };
    }

    const navBtn =
      findGlobalNavElement(doc, 'button[aria-label="Go Forward"]:not([data-testid="builtin-browser-forward"])', win) ||
      findGlobalNavElement(doc, 'button[aria-label="Go Back"]:not([data-testid="builtin-browser-back"])', win);
    if (navBtn && navBtn.parentElement) {
      const innerGroup = navBtn.parentElement;
      const outerGroup = innerGroup.parentElement;
      if (
        outerGroup &&
        outerGroup !== doc.body &&
        isHorizontalFlexContainer(outerGroup, win) &&
        (outerGroup.querySelector?.('[data-testid="sidebar-toggle"]') ||
          outerGroup.previousElementSibling?.getAttribute?.('data-testid') === 'app-icon-new-conversation-button')
      ) {
        return { container: outerGroup, beforeNode: null, placement: 'left' };
      }
      return { container: innerGroup, beforeNode: null, placement: 'left' };
    }

    const sidebarToggle = findGlobalNavElement(doc, '[data-testid="sidebar-toggle"]', win);
    if (sidebarToggle && sidebarToggle.parentElement) {
      return { container: sidebarToggle.parentElement, beforeNode: null, placement: 'left' };
    }

    const appIconBtn = findGlobalNavElement(doc, '[data-testid="app-icon-new-conversation-button"]', win);
    if (appIconBtn && appIconBtn.parentElement) {
      const sib = appIconBtn.nextElementSibling;
      if (sib && sib.id !== 'agy-pitot-topbar' && isHorizontalFlexContainer(sib, win)) {
        return { container: sib, beforeNode: null, placement: 'left' };
      }
      return { container: appIconBtn.parentElement, beforeNode: null, placement: 'left' };
    }

    return null;
  }

  return {
    UUID_RE,
    HOST_DOM_CONTRACTS,
    CONTEXT_INDICATOR_PREF_KEY,
    HOST_OVERRIDE_STYLE_ID,
    parseConversationIdsFromUrl,
    parseActiveConversationFromUrl,
    isComposerHostEl,
    parseContextWindowHint,
    extractModelHint,
    extractGeminiIconFromAnchors,
    parseIndicatorBool,
    createHostIndicatorGate,
    computeComposerLayout,
    findComposerAnchors,
    resolvePaneConversationId,
    findTopbarAnchor
  };
});
