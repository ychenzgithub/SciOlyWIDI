/**
 * WIDI Pro Studio — Application Controller
 * Handles all 5 modules: 3D Virtual Studio, Physical Coach Runner,
 * Precision Micro-Drills, Team Shorthand Lexicon, and Analytics.
 */
(function () {
  'use strict';

  const { COLORS, PART_TYPES, Viewport3D, generateModel, gradeBuild, yawToClock, generateReferenceInstructions } = window.WIDI3D;

  // =========================================================================
  // UTILITIES & AUDIO CHIMES
  // =========================================================================
  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function parseMMSS(str) {
    const parts = String(str || '').trim().split(':');
    if (parts.length !== 2) return 0;
    const m = parseInt(parts[0], 10) || 0;
    const s = parseInt(parts[1], 10) || 0;
    return m * 60 + s;
  }

  function playChime(freq = 660, duration = 0.25, count = 1) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      for (let i = 0; i < count; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq + i * 110;
        const start = ctx.currentTime + i * (duration + 0.08);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      }
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // UTF-8 Safe Base64URL encoding/decoding for 2-Device / GitHub Pages Handoff (WIDI1:) & Debrief Review (WIDIR1:)
  function encodePacket(payloadObj, prefix = 'WIDI1:') {
    const json = JSON.stringify(payloadObj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return prefix + b64;
  }

  function decodePacket(rawInput) {
    if (!rawInput || typeof rawInput !== 'string') throw new Error('Empty input.');
    let token = rawInput.trim();

    // Support raw .widi JSON files directly
    if (token.startsWith('{')) {
      const parsed = JSON.parse(token);
      if (parsed && parsed.seed && parsed.theme && parsed.diff) {
        parsed.kind = parsed.kind || (Array.isArray(parsed.placed) ? 'review' : 'doer');
        return parsed;
      }
      throw new Error('JSON file is missing required WIDI fields.');
    }

    // Extract from #doer=... or #review=... URL hash if a full Share URL was pasted
    const reviewMatch = token.match(/review=([^&\s]+)/i);
    const doerMatch = token.match(/doer=([^&\s]+)/i);
    if (reviewMatch) token = decodeURIComponent(reviewMatch[1]);
    else if (doerMatch) token = decodeURIComponent(doerMatch[1]);

    let kind = 'doer';
    let b64Part = '';
    if (token.startsWith('WIDIR1:')) {
      kind = 'review';
      b64Part = token.slice(7);
    } else if (token.startsWith('WIDI1:')) {
      kind = 'doer';
      b64Part = token.slice(6);
    } else {
      throw new Error('Invalid code format. Expected a Share Link or code starting with "WIDI1:" or "WIDIR1:".');
    }

    let b64 = b64Part.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!parsed || !parsed.seed || !parsed.theme || !parsed.diff) {
      throw new Error('Packet is incomplete or corrupted.');
    }
    parsed.kind = parsed.kind || kind;
    return parsed;
  }

  function copyTextWithFeedback(text, btnEl, successLabel = 'Copied!') {
    const done = () => {
      if (!btnEl) return;
      const orig = btnEl.textContent;
      btnEl.textContent = successLabel;
      setTimeout(() => { btnEl.textContent = orig; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, onDone) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); onDone(); } catch (_) {}
    document.body.removeChild(ta);
  }

  // =========================================================================
  // TAB NAVIGATION
  // =========================================================================
  const navTabs = document.querySelectorAll('.nav-tab');
  const tabPanels = document.querySelectorAll('.tab-panel');
  let activeTab = 'studio';

  navTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      activeTab = target;
      navTabs.forEach((b) => b.classList.toggle('active', b === btn));
      tabPanels.forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
      // Trigger canvas redraws when tabs become visible
      setTimeout(() => {
        if (target === 'studio') {
          writerVP && writerVP.render();
          doerVP && doerVP.render();
          diffTargetVP && diffTargetVP.render();
          diffDoerVP && diffDoerVP.render();
        } else if (target === 'drills') {
          drillVP && drillVP.render();
        } else if (target === 'analytics') {
          renderAnalytics();
        }
      }, 30);
    });
  });

  // =========================================================================
  // MODULE 1: 3D VIRTUAL PRACTICE STUDIO
  // =========================================================================
  let currentModel = null;
  let studioPhase = 'write'; // write | handoff | do | grade
  let writerVP = null;
  let doerVP = null;
  let diffTargetVP = null;
  let diffDoerVP = null;

  // Writer Timer State
  let writerTotalSec = 25 * 60;
  let writerLeftSec = 25 * 60;
  let writerInterval = null;

  // Doer Timer & Build State
  let doerTotalSec = 20 * 60;
  let doerLeftSec = 20 * 60;
  let doerElapsedSec = 0;
  let doerInterval = null;

  let doerBag = []; // Array of { key, type, color, total, used }
  let selectedBagKey = null;
  let doerPlaced = []; // Array of placed part objects
  let selectedPlacedUid = null;
  let nextDoerUid = 1;
  let lastGradeResult = null;
  let refAnswerStyle = 'shorthand';
  let isRemoteDoerSession = false;
  let isRemoteReviewSession = false;
  let currentHandoffCode = '';
  let currentReviewCode = '';

  function buildCurrentHandoffPacket() {
    const [wMin, dMin] = document.getElementById('studio-preset-time').value.split(',').map(Number);
    return {
      v: 1,
      kind: 'doer',
      seed: currentModel.seed,
      theme: currentModel.theme,
      diff: currentModel.difficulty,
      doMin: dMin || 20,
      wSec: Math.max(0, writerTotalSec - writerLeftSec),
      text: document.getElementById('writer-textarea').value,
    };
  }

  function buildCurrentReviewPacket() {
    // Compact tuple format [type, color, x, y, z, yaw, tilt] keeps URLs short & clean
    const compactPlaced = doerPlaced.map((p) => [p.type, p.color, p.x, p.y, p.z, p.yaw || 0, p.tilt || 0]);
    return {
      v: 1,
      kind: 'review',
      seed: currentModel.seed,
      theme: currentModel.theme,
      diff: currentModel.difficulty,
      dSec: doerElapsedSec,
      text: document.getElementById('writer-textarea').value,
      placed: compactPlaced,
    };
  }

  function populateReviewShareBar() {
    const packet = buildCurrentReviewPacket();
    currentReviewCode = encodePacket(packet, 'WIDIR1:');
    const baseUrl = window.location.href.split('#')[0];
    const reviewUrl = `${baseUrl}#review=${currentReviewCode}`;
    document.getElementById('grade-review-url').value = reviewUrl;
    document.getElementById('review-packet-size').textContent = `${currentReviewCode.length} chars`;

    const banner = document.getElementById('grade-remote-review-banner');
    banner.classList.toggle('hidden', !isRemoteReviewSession);
    if (isRemoteReviewSession) {
      document.getElementById('grade-review-seed-badge').textContent =
        `Seed ${currentModel.seed} | ${formatTime(doerElapsedSec)}`;
    }
  }

  function populateHandoffCurtain(remoteMode) {
    isRemoteDoerSession = !!remoteMode;
    const text = document.getElementById('writer-textarea').value.trim();
    const words = text ? text.split(/\s+/).length : 0;
    document.getElementById('handoff-word-count').textContent = words;
    document.getElementById('handoff-seed-code').textContent = currentModel.seed;
    document.getElementById('handoff-meta-info').textContent =
      `${currentModel.theme.toUpperCase()} / ${currentModel.difficulty} / ${Math.round(doerTotalSec / 60)}:00 Doer Clock`;

    const badge = document.getElementById('handoff-mode-badge');
    const heading = document.getElementById('handoff-heading');
    const backBtn = document.getElementById('btn-back-to-write');
    const remoteBox = document.getElementById('handoff-remote-box');

    if (isRemoteDoerSession) {
      badge.className = 'badge badge-emerald';
      badge.textContent = 'REMOTE DOER HANDOFF LOADED — WRITER VIEW LOCKED';
      heading.textContent = 'Blind Remote Build Ready — Target Model Hidden';
      backBtn.classList.add('hidden');
      remoteBox.classList.add('hidden');
    } else {
      badge.className = 'badge badge-amber';
      badge.textContent = 'PRIVACY SHIELD ACTIVE';
      heading.textContent = 'Target Model Hidden — Ready for Doer Handoff';
      backBtn.classList.remove('hidden');
      remoteBox.classList.remove('hidden');

      const packet = buildCurrentHandoffPacket();
      currentHandoffCode = encodePacket(packet, 'WIDI1:');
      const baseUrl = window.location.href.split('#')[0];
      const shareUrl = `${baseUrl}#doer=${currentHandoffCode}`;
      document.getElementById('handoff-share-url').value = shareUrl;
      document.getElementById('handoff-packet-size').textContent = `${currentHandoffCode.length} chars`;
      document.getElementById('handoff-local-note').classList.toggle('hidden', window.location.protocol !== 'file:');
    }
  }

  function loadRemotePacket(rawInput) {
    const packet = decodePacket(rawInput);
    stopWriterTimer();
    stopDoerTimer();

    // Sync controls silently without ever flashing Target Model on Writer canvas
    document.getElementById('studio-seed').value = packet.seed;
    if (['mixed', 'lego', 'knex'].includes(packet.theme)) {
      document.getElementById('studio-theme').value = packet.theme;
    }
    if (['intermediate', 'advanced', 'nationals'].includes(packet.diff)) {
      document.getElementById('studio-diff').value = packet.diff;
    }

    currentModel = generateModel(packet.seed, packet.theme, packet.diff);
    document.getElementById('writer-textarea').value = packet.text || '';

    // Switch to Studio tab
    activeTab = 'studio';
    navTabs.forEach((b) => b.classList.toggle('active', b.dataset.tab === 'studio'));
    tabPanels.forEach((p) => p.classList.toggle('active', p.id === 'tab-studio'));
    document.getElementById('remote-import-drawer').classList.add('hidden');

    if (packet.kind === 'review') {
      // Remote Debrief Review Mode (Doer -> Writer / Coach): jump straight to full 3D Diff & Grade!
      isRemoteDoerSession = false;
      isRemoteReviewSession = true;
      doerElapsedSec = Math.max(0, parseInt(packet.dSec, 10) || 0);
      nextDoerUid = 1;
      doerPlaced = (Array.isArray(packet.placed) ? packet.placed : []).map((row) => {
        if (Array.isArray(row)) {
          return {
            uid: `D${nextDoerUid++}`,
            type: row[0],
            color: row[1],
            x: Number(row[2]) || 4,
            y: Number(row[3]) || 4,
            z: Number(row[4]) || 0,
            yaw: Number(row[5]) || 0,
            tilt: Number(row[6]) || 0,
          };
        }
        return { uid: `D${nextDoerUid++}`, ...row };
      });
      writerVP.setParts(currentModel.parts);
      buildDoerBag();
      finishAndGradeVirtual();
      return;
    }

    // Remote Blind Doer Mode (Writer -> Doer)
    isRemoteReviewSession = false;
    const dMin = Math.max(1, Math.min(60, parseInt(packet.doMin, 10) || 20));
    doerTotalSec = dMin * 60;
    doerLeftSec = doerTotalSec;
    doerElapsedSec = 0;

    writerVP.setParts([]);
    doerPlaced = [];
    selectedPlacedUid = null;
    nextDoerUid = 1;
    lastGradeResult = null;
    buildDoerBag();

    populateHandoffCurtain(true);
    setStudioPhase('handoff');
  }

  function renderReferenceComparison() {
    if (!currentModel) return;
    const writerRaw = document.getElementById('writer-textarea').value.trim();
    const writerWords = writerRaw ? writerRaw.split(/\s+/).length : 0;
    document.getElementById('grade-writer-text').textContent = writerRaw || '(No instructions were entered during the Write It phase.)';
    document.getElementById('grade-writer-stats').textContent = `${writerWords} words | ${writerRaw.length} chars`;

    const refText = generateReferenceInstructions(currentModel, refAnswerStyle);
    const refWords = refText ? refText.split(/\s+/).length : 0;
    document.getElementById('grade-ref-text').textContent = refText;
    document.getElementById('grade-ref-stats').textContent = `${refWords} words | ${refText.length} chars`;

    document.getElementById('btn-ref-shorthand').classList.toggle('btn-primary', refAnswerStyle === 'shorthand');
    document.getElementById('btn-ref-plain').classList.toggle('btn-primary', refAnswerStyle === 'plain');
  }

  function setStudioPhase(phase) {
    studioPhase = phase;
    ['write', 'handoff', 'do', 'grade'].forEach((p) => {
      document.getElementById(`studio-phase-${p}`).classList.toggle('hidden', p !== phase);
    });
    const order = ['write', 'handoff', 'do', 'grade'];
    const idx = order.indexOf(phase);
    document.querySelectorAll('#studio-stepper .phase-pill').forEach((pill) => {
      const pIdx = order.indexOf(pill.dataset.phase);
      pill.classList.remove('current', 'done');
      if (pIdx === idx) pill.classList.add('current');
      else if (pIdx < idx) pill.classList.add('done');
    });
    setTimeout(() => {
      if (phase === 'write' && writerVP) writerVP.render();
      if (phase === 'do' && doerVP) { doerVP.render(); updateGhostPreview(); }
      if (phase === 'grade') {
        diffTargetVP && diffTargetVP.render();
        diffDoerVP && diffDoerVP.render();
      }
    }, 30);
  }

  function initNewPractice() {
    stopWriterTimer();
    stopDoerTimer();
    isRemoteDoerSession = false;
    isRemoteReviewSession = false;
    if (window.location.hash && /(doer|review)=/i.test(window.location.hash)) {
      try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
    }

    const theme = document.getElementById('studio-theme').value;
    const diff = document.getElementById('studio-diff').value;
    const seed = document.getElementById('studio-seed').value.trim() || 'SO-DIVB-2026';
    const [wMin, dMin] = document.getElementById('studio-preset-time').value.split(',').map(Number);

    writerTotalSec = wMin * 60;
    writerLeftSec = writerTotalSec;
    doerTotalSec = dMin * 60;
    doerLeftSec = doerTotalSec;
    doerElapsedSec = 0;

    currentModel = generateModel(seed, theme, diff);
    writerVP.setParts(currentModel.parts);
    writerVP.setPreset('iso');

    document.getElementById('writer-part-badge').textContent =
      `${currentModel.parts.length} Target Parts (+${currentModel.decoys.length} Hidden Decoys for Doer)`;
    document.getElementById('writer-timer').textContent = formatTime(writerLeftSec);
    document.getElementById('writer-timer').className = 'timer-digits';
    document.getElementById('writer-textarea').value = '';
    runWriterLinter();

    // Reset Doer build state
    doerPlaced = [];
    selectedPlacedUid = null;
    nextDoerUid = 1;
    lastGradeResult = null;
    buildDoerBag();

    setStudioPhase('write');
  }

  function buildDoerBag() {
    const counts = new Map();
    const allItems = [...currentModel.parts, ...currentModel.decoys];
    allItems.forEach((item) => {
      const k = `${item.type}|${item.color}`;
      if (!counts.has(k)) {
        counts.set(k, { key: k, type: item.type, color: item.color, total: 0, used: 0 });
      }
      counts.get(k).total++;
    });
    doerBag = Array.from(counts.values()).sort((a, b) => a.type.localeCompare(b.type) || a.color.localeCompare(b.color));
    selectedBagKey = doerBag[0] ? doerBag[0].key : null;
  }

  // Real-Time Rule-Compliance & Ambiguity Linter
  const AMBIGUOUS_TERMS = [
    { re: /\b(near|around|kinda|sorta|sort of|maybe|roughly|some|thing|stuff|ish)\b/gi, msg: 'Vague filler word detected — replace with exact coordinates, clock-face, or FW/fraction units.' },
    { re: /\b(big|small|medium|tall|short|long)\b(?!\s*(rod|clip|stick|pclip|bclip))/gi, msg: 'Relative size word ("big/small/tall") — specify exact part type or relative fraction.' },
    { re: /\b(side|next to|beside)\b/gi, msg: 'Unanchored preposition ("side/next to") — specify exact face/clock (e.g. 3:00, L edge, +X).' },
  ];

  const BANNED_DIAGRAM_PATTERNS = [
    /[┌┐└┘├┤┬┴┼═║╔╗╚╝─│]/,
    /[○●◯△▲□■◇◈]/,
    /-->|<--|==>|<-|->/,
    /\|\s*[_-]{2,}\s*\|/,
  ];

  function runWriterLinter() {
    const text = document.getElementById('writer-textarea').value;
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const lines = trimmed ? trimmed.split('\n').filter((l) => l.trim()).length : 0;

    // Shorthand density heuristic: fraction of tokens that are uppercase codes, numbers, coordinates, or shorthand
    const tokens = trimmed ? trimmed.split(/\s+/) : [];
    const fillerCount = tokens.filter((t) => /^(the|a|an|you|should|then|please|take|place|put|that|which|is|are|with|into|onto)$/i.test(t)).length;
    const density = tokens.length ? Math.max(0, Math.round(((tokens.length - fillerCount) / tokens.length) * 100)) : 0;

    document.getElementById('lint-words').textContent = words;
    document.getElementById('lint-lines').textContent = lines;
    document.getElementById('lint-density').textContent = `${density}%`;

    const warnings = [];
    let hasDanger = false;

    for (const pat of BANNED_DIAGRAM_PATTERNS) {
      if (pat.test(text)) {
        hasDanger = true;
        warnings.push({
          level: 'danger',
          text: 'RULE DANGER: Detected graphic/arrow/box symbols (e.g., ->, ○, box art). Strict Event Supervisors penalize arrow paths or shape symbols as illegal diagrams! Use plain text ("pt to 3:00", "circ").',
        });
        break;
      }
    }

    // Check color collision 'B' alone
    if (/\bB\b/.test(text)) {
      warnings.push({
        level: 'warn',
        text: 'Collision Risk: Standalone "B" can mean Blue, Black, Brown, Back, or Bottom. Use 3-letter codes (BLU, BLK, BK, BOT).',
      });
    }

    AMBIGUOUS_TERMS.forEach((rule) => {
      const m = text.match(rule.re);
      if (m && m.length) {
        const uniq = [...new Set(m.map((s) => s.toLowerCase()))].slice(0, 4).join(', ');
        warnings.push({ level: 'warn', text: `Precision Risk (${uniq}): ${rule.msg}` });
      }
    });

    if (words > 25 && !/\[BASE\]|\bF\s*=|\bFRONT\b|\bBEV\b|\bFV\b/i.test(text)) {
      warnings.push({
        level: 'warn',
        text: 'Missing Reference Frame: Declare [BASE] and lock FRONT (F) in line 1 so directions never drift.',
      });
    }

    const badge = document.getElementById('lint-status-badge');
    if (hasDanger) {
      badge.className = 'badge badge-rose';
      badge.textContent = 'Rule Warning!';
    } else if (warnings.length > 0) {
      badge.className = 'badge badge-amber';
      badge.textContent = `${warnings.length} Precision Tip${warnings.length > 1 ? 's' : ''}`;
    } else {
      badge.className = 'badge badge-emerald';
      badge.textContent = 'Rule-Safe & Crisp';
    }

    const warnContainer = document.getElementById('linter-warnings');
    if (warnings.length === 0 && words > 10) {
      warnContainer.innerHTML = `<div class="lint-alert ok">Clean telegraphic instructions! No diagram violations or vague filler words detected.</div>`;
    } else {
      warnContainer.innerHTML = warnings
        .map((w) => `<div class="lint-alert ${w.level}">${escapeHtml(w.text)}</div>`)
        .join('');
    }
  }

  // Writer Timer Controls
  function stopWriterTimer() {
    if (writerInterval) { clearInterval(writerInterval); writerInterval = null; }
  }

  function startWriterTimer() {
    if (writerInterval) return;
    writerInterval = setInterval(() => {
      writerLeftSec--;
      const el = document.getElementById('writer-timer');
      el.textContent = formatTime(writerLeftSec);
      if (writerLeftSec === 180) {
        playChime(520, 0.25, 2);
        el.className = 'timer-digits warn';
        const w = document.getElementById('linter-warnings');
        w.insertAdjacentHTML('afterbegin', `<div class="lint-alert warn"><strong>3:00 REMAINING — EMERGENCY DUMP CHECKPOINT!</strong> Finish critical connections or add [REM] part list now.</div>`);
      } else if (writerLeftSec <= 60) {
        el.className = 'timer-digits danger';
      }
      if (writerLeftSec <= 0) {
        stopWriterTimer();
        playChime(440, 0.35, 3);
      }
    }, 1000);
  }

  // Doer Timer Controls
  function stopDoerTimer() {
    if (doerInterval) { clearInterval(doerInterval); doerInterval = null; }
  }

  function startDoerTimer() {
    if (doerInterval) return;
    doerInterval = setInterval(() => {
      doerLeftSec--;
      doerElapsedSec++;
      const el = document.getElementById('doer-timer');
      el.textContent = formatTime(doerLeftSec);
      document.getElementById('doer-elapsed').textContent = formatTime(doerElapsedSec);
      if (doerLeftSec <= 60) el.className = 'timer-digits danger';
      else if (doerLeftSec <= 180) el.className = 'timer-digits warn';
      if (doerLeftSec <= 0) {
        stopDoerTimer();
        playChime(440, 0.35, 3);
      }
    }, 1000);
  }

  // Doer Checklist Renderer
  function renderDoerChecklist() {
    const raw = document.getElementById('writer-textarea').value;
    const lines = raw.split('\n').filter((l) => l.trim().length > 0);
    const container = document.getElementById('doer-checklist');
    if (lines.length === 0) {
      container.innerHTML = `<div style="padding:1rem; color:var(--text-soft);">No instructions were written! You can still test the 3D builder or return to Writer.</div>`;
      document.getElementById('doer-progress-badge').textContent = '0 / 0 steps';
      return;
    }
    container.innerHTML = lines.map((line, i) => `
      <div class="instr-line" data-line="${i}">
        <span class="instr-line-num">${i + 1}.</span>
        <span>${escapeHtml(line)}</span>
      </div>
    `).join('');

    const updateProgress = () => {
      const done = container.querySelectorAll('.instr-line.checked').length;
      document.getElementById('doer-progress-badge').textContent = `${done} / ${lines.length} steps`;
    };
    updateProgress();

    container.querySelectorAll('.instr-line').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.shiftKey) {
          row.classList.toggle('flagged');
          return;
        }
        row.classList.toggle('checked');
        row.classList.remove('flagged');
        updateProgress();
      });
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        row.classList.toggle('flagged');
      });
    });
  }

  // Doer Parts Bin & 3D Workspace Logic
  function renderDoerPartsBin() {
    const bin = document.getElementById('doer-parts-bin');
    bin.innerHTML = doerBag.map((item) => {
      const rem = item.total - item.used;
      const spec = PART_TYPES[item.type];
      const col = COLORS[item.color];
      const cls = [
        'part-card',
        item.key === selectedBagKey ? 'selected' : '',
        rem <= 0 ? 'depleted' : '',
      ].join(' ');
      return `
        <button class="${cls}" data-bag-key="${item.key}" ${rem <= 0 ? 'disabled' : ''}>
          <span class="color-swatch" style="background:${col.hex};"></span>
          <span style="flex:1; min-width:0;">
            <strong style="display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${col.code} ${spec.short}</strong>
            <span style="color:var(--text-soft); font-size:0.7rem;">Left: ${rem} / ${item.total}</span>
          </span>
        </button>
      `;
    }).join('');

    bin.querySelectorAll('.part-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedBagKey = btn.dataset.bagKey;
        selectedPlacedUid = null;
        renderDoerPartsBin();
        renderPlacedList();
        updateGhostPreview();
      });
    });
  }

  function getBuilderControls() {
    return {
      x: Math.max(1, Math.min(8, parseInt(document.getElementById('ctrl-x').value, 10) || 4)),
      y: Math.max(1, Math.min(8, parseInt(document.getElementById('ctrl-y').value, 10) || 4)),
      z: Math.max(0, Math.min(5, parseInt(document.getElementById('ctrl-z').value, 10) || 0)),
      yaw: parseInt(document.getElementById('ctrl-yaw').value, 10) || 0,
      tilt: parseInt(document.getElementById('ctrl-tilt').value, 10) || 0,
    };
  }

  function updateGhostPreview() {
    if (!doerVP) return;
    if (selectedPlacedUid) {
      doerVP.setGhostPart(null);
      const hl = { [selectedPlacedUid]: 'selected' };
      doerVP.setParts(doerPlaced, hl);
      return;
    }
    const bagItem = doerBag.find((b) => b.key === selectedBagKey && b.used < b.total);
    if (!bagItem) {
      doerVP.setGhostPart(null);
      doerVP.setParts(doerPlaced);
      return;
    }
    const ctrl = getBuilderControls();
    doerVP.setParts(doerPlaced);
    doerVP.setGhostPart({
      uid: 'GHOST',
      type: bagItem.type,
      color: bagItem.color,
      ...ctrl,
    });
  }

  function renderPlacedList() {
    const list = document.getElementById('doer-placed-list');
    document.getElementById('doer-placed-count').textContent = `${doerPlaced.length} placed`;
    document.getElementById('btn-update-selected').disabled = !selectedPlacedUid;
    document.getElementById('btn-delete-selected').disabled = !selectedPlacedUid;

    if (doerPlaced.length === 0) {
      list.innerHTML = `<div style="padding:0.6rem; font-size:0.78rem; color:var(--text-soft); text-align:center;">No parts placed yet. Select a part above and click Place Part.</div>`;
      return;
    }
    list.innerHTML = doerPlaced.map((p, idx) => {
      const spec = PART_TYPES[p.type];
      const col = COLORS[p.color];
      return `
        <div class="placed-row ${p.uid === selectedPlacedUid ? 'selected' : ''}" data-uid="${p.uid}">
          <span style="display:flex; align-items:center; gap:0.4rem;">
            <span class="color-swatch" style="width:12px; height:12px; background:${col.hex};"></span>
            <span>#${idx + 1} <strong>${col.code} ${spec.short}</strong></span>
          </span>
          <span style="font-family:var(--font-mono); color:var(--text-muted); font-size:0.74rem;">
            (${p.x},${p.y}) L${p.z} &bull; ${yawToClock(p.yaw).split(' ')[0]} &bull; ${p.tilt}&deg;
          </span>
        </div>
      `;
    }).join('');

    list.querySelectorAll('.placed-row').forEach((row) => {
      row.addEventListener('click', () => {
        const uid = row.dataset.uid;
        selectedPlacedUid = (selectedPlacedUid === uid) ? null : uid;
        if (selectedPlacedUid) {
          const p = doerPlaced.find((item) => item.uid === selectedPlacedUid);
          if (p) {
            document.getElementById('ctrl-x').value = p.x;
            document.getElementById('ctrl-y').value = p.y;
            document.getElementById('ctrl-z').value = p.z;
            document.getElementById('ctrl-yaw').value = p.yaw;
            document.getElementById('ctrl-tilt').value = p.tilt;
          }
        }
        renderPlacedList();
        updateGhostPreview();
      });
    });
  }

  function placeCurrentPart() {
    const bagItem = doerBag.find((b) => b.key === selectedBagKey && b.used < b.total);
    if (!bagItem) return;
    const ctrl = getBuilderControls();
    bagItem.used++;
    const newPart = {
      uid: `D${nextDoerUid++}`,
      type: bagItem.type,
      color: bagItem.color,
      ...ctrl,
    };
    doerPlaced.push(newPart);
    selectedPlacedUid = null;
    // Auto-select next available bag item if depleted
    if (bagItem.used >= bagItem.total) {
      const next = doerBag.find((b) => b.used < b.total);
      selectedBagKey = next ? next.key : null;
    }
    renderDoerPartsBin();
    renderPlacedList();
    updateGhostPreview();
  }

  function finishAndGradeVirtual() {
    stopDoerTimer();
    lastGradeResult = gradeBuild(currentModel.parts, doerPlaced);

    document.getElementById('grade-total-pct').textContent = `${lastGradeResult.pct}%`;
    document.getElementById('grade-raw-pts').textContent = `${lastGradeResult.rawScore} / ${lastGradeResult.maxScore} pts`;
    document.getElementById('grade-build-time').textContent = formatTime(doerElapsedSec);
    document.getElementById('grade-pos-orient').textContent = `${lastGradeResult.posPts} / ${lastGradeResult.orientPts}`;
    document.getElementById('grade-parts-sub').textContent =
      `Parts: ${lastGradeResult.partPts}/${currentModel.parts.length} | Extra Decoys Used: ${lastGradeResult.extraCount}`;

    diffTargetVP.setParts(currentModel.parts, lastGradeResult.targetHighlights);
    diffDoerVP.setParts(doerPlaced, lastGradeResult.doerHighlights);
    diffTargetVP.setPreset('iso');
    diffDoerVP.setPreset('iso');

    const tbody = document.getElementById('grade-diff-tbody');
    tbody.innerHTML = lastGradeResult.matches.map((m) => {
      const tSpec = PART_TYPES[m.target.type];
      const tCol = COLORS[m.target.color];
      const statusBadge = m.status === 'perfect'
        ? `<span class="badge badge-emerald">Exact</span>`
        : m.status === 'partial'
          ? `<span class="badge badge-amber">Partial</span>`
          : `<span class="badge badge-rose">Missing</span>`;
      return `
        <tr>
          <td><span class="color-swatch" style="display:inline-block; vertical-align:middle; margin-right:6px; background:${tCol.hex};"></span><strong>${tCol.code} ${tSpec.label}</strong></td>
          <td style="font-family:var(--font-mono);">(${m.target.x}, ${m.target.y}, L${m.target.z})</td>
          <td style="font-family:var(--font-mono);">${yawToClock(m.target.yaw).split(' ')[0]} / ${m.target.tilt}&deg;</td>
          <td>${statusBadge}</td>
          <td style="font-family:var(--font-mono); font-weight:700;">${m.earned} / ${m.max}</td>
          <td>${escapeHtml(m.note)}</td>
        </tr>
      `;
    }).join('');

    const saveBtn = document.getElementById('btn-save-virtual-session');
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save Run to Analytics';

    renderReferenceComparison();
    populateReviewShareBar();
    setStudioPhase('grade');
  }

  // Initialize 3D Studio Viewports & Bindings
  function initStudio() {
    writerVP = new Viewport3D(document.getElementById('canvas-writer'), {
      onCameraChange: ({ yaw, pitch }) => {
        document.getElementById('writer-cam-hud').textContent = `Yaw ${Math.round(yaw)}° | Elev ${Math.round(pitch)}°`;
      },
    });

    doerVP = new Viewport3D(document.getElementById('canvas-doer'), {
      onGridClick: (gx, gy) => {
        document.getElementById('ctrl-x').value = gx;
        document.getElementById('ctrl-y').value = gy;
        // Auto-suggest next available Z layer on that cell
        const onCell = doerPlaced.filter((p) => p.x === gx && p.y === gy);
        const nextZ = onCell.length ? Math.min(5, Math.max(...onCell.map((p) => p.z)) + 1) : 0;
        document.getElementById('ctrl-z').value = nextZ;
        updateGhostPreview();
      },
    });

    // Synchronized camera orbit for Diff viewports!
    let syncing = false;
    diffTargetVP = new Viewport3D(document.getElementById('canvas-diff-target'), {
      onCameraChange: (cam) => {
        if (syncing) return;
        syncing = true;
        diffDoerVP.setCamera(cam.yaw, cam.pitch, cam.zoom, true);
        syncing = false;
      },
    });
    diffDoerVP = new Viewport3D(document.getElementById('canvas-diff-doer'), {
      onCameraChange: (cam) => {
        if (syncing) return;
        syncing = true;
        diffTargetVP.setCamera(cam.yaw, cam.pitch, cam.zoom, true);
        syncing = false;
      },
    });

    // Camera preset buttons
    document.querySelectorAll('[data-cam-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tgt = btn.dataset.camTarget;
        const preset = btn.dataset.preset;
        if (tgt === 'writer') writerVP.setPreset(preset);
        else if (tgt === 'doer') doerVP.setPreset(preset);
        else if (tgt === 'drill' && drillVP) drillVP.setPreset(preset);
      });
    });

    // Explicit Zoom +/- buttons for easy trackpad navigation
    document.querySelectorAll('[data-zoom-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tgt = btn.dataset.zoomTarget;
        const delta = parseFloat(btn.dataset.zoom) || 0;
        if (tgt === 'writer') writerVP.zoomBy(delta);
        else if (tgt === 'doer') doerVP.zoomBy(delta);
      });
    });

    document.getElementById('btn-writer-grid-mode').addEventListener('click', (e) => {
      writerVP.gridStyle = writerVP.gridStyle === 'coords' ? 'clock' : 'coords';
      e.target.textContent = writerVP.gridStyle === 'coords' ? 'Grid: Coords (1-8)' : 'Grid: Clock (12/3/6/9)';
      writerVP.render();
    });

    document.getElementById('btn-writer-grid-toggle').addEventListener('click', (e) => {
      writerVP.showGrid = !writerVP.showGrid;
      e.target.textContent = writerVP.showGrid ? 'Hide Guides' : 'Show Guides';
      writerVP.render();
    });

    document.getElementById('btn-doer-grid-mode').addEventListener('click', (e) => {
      doerVP.gridStyle = doerVP.gridStyle === 'coords' ? 'clock' : 'coords';
      e.target.textContent = doerVP.gridStyle === 'coords' ? 'Grid: Coords' : 'Grid: Clock';
      doerVP.render();
    });

    document.getElementById('btn-random-seed').addEventListener('click', () => {
      const code = `SO-${Math.floor(1000 + Math.random() * 9000)}`;
      document.getElementById('studio-seed').value = code;
      initNewPractice();
    });

    document.getElementById('btn-generate-model').addEventListener('click', initNewPractice);
    document.getElementById('writer-textarea').addEventListener('input', runWriterLinter);
    document.getElementById('btn-writer-start').addEventListener('click', startWriterTimer);
    document.getElementById('btn-writer-pause').addEventListener('click', stopWriterTimer);
    document.getElementById('btn-writer-reset').addEventListener('click', () => {
      stopWriterTimer();
      writerLeftSec = writerTotalSec;
      const el = document.getElementById('writer-timer');
      el.textContent = formatTime(writerLeftSec);
      el.className = 'timer-digits';
    });

    document.getElementById('btn-insert-template').addEventListener('click', () => {
      const ta = document.getElementById('writer-textarea');
      if (ta.value.trim() && !confirm('Append protocol skeleton to your instructions?')) return;
      ta.value += (ta.value ? '\n' : '') +
        `[BASE] F = emerald bar (6:00). Grid (1,1) = front-left.\n1. \n\n[SPINE]\n2. \n\n[SA1]\n3. \n\n[REM]\n`;
      runWriterLinter();
      ta.focus();
    });

    document.getElementById('btn-to-handoff').addEventListener('click', () => {
      stopWriterTimer();
      populateHandoffCurtain(false);
      setStudioPhase('handoff');
    });

    document.getElementById('btn-back-to-write').addEventListener('click', () => {
      if (isRemoteDoerSession) return;
      setStudioPhase('write');
    });

    // Remote 2-Device Handoff Buttons
    document.getElementById('btn-copy-share-link').addEventListener('click', (e) => {
      const url = document.getElementById('handoff-share-url').value;
      copyTextWithFeedback(url, e.target, 'Link Copied!');
    });
    document.getElementById('btn-copy-handoff-code').addEventListener('click', (e) => {
      copyTextWithFeedback(currentHandoffCode, e.target, 'Code Copied!');
    });
    document.getElementById('btn-download-widi').addEventListener('click', () => {
      const packet = buildCurrentHandoffPacket();
      const blob = new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `widi-${currentModel.seed.replace(/[^a-z0-9_-]/gi, '')}.widi`;
      a.click();
    });

    // Remote Doer Import Drawer controls
    document.getElementById('btn-toggle-remote-import').addEventListener('click', () => {
      const drawer = document.getElementById('remote-import-drawer');
      drawer.classList.toggle('hidden');
      document.getElementById('remote-import-error').classList.add('hidden');
      if (!drawer.classList.contains('hidden')) {
        document.getElementById('remote-code-input').focus();
      }
    });
    document.getElementById('btn-close-remote-import').addEventListener('click', () => {
      document.getElementById('remote-import-drawer').classList.add('hidden');
    });
    document.getElementById('btn-load-remote-code').addEventListener('click', () => {
      const raw = document.getElementById('remote-code-input').value;
      const errEl = document.getElementById('remote-import-error');
      try {
        loadRemotePacket(raw);
        errEl.classList.add('hidden');
        document.getElementById('remote-code-input').value = '';
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }
    });
    document.getElementById('input-load-widi-file').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const errEl = document.getElementById('remote-import-error');
      const reader = new FileReader();
      reader.onload = () => {
        try {
          loadRemotePacket(String(reader.result || ''));
          errEl.classList.add('hidden');
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    });

    // 2-Way Debrief Review Share Buttons (Doer -> Writer / Coach)
    document.getElementById('btn-copy-review-link').addEventListener('click', (e) => {
      const url = document.getElementById('grade-review-url').value;
      copyTextWithFeedback(url, e.target, 'Debrief Link Copied!');
    });
    document.getElementById('btn-copy-review-code').addEventListener('click', (e) => {
      copyTextWithFeedback(currentReviewCode, e.target, 'Code Copied!');
    });
    document.getElementById('btn-download-review-widi').addEventListener('click', () => {
      const packet = buildCurrentReviewPacket();
      const blob = new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `widi-review-${currentModel.seed.replace(/[^a-z0-9_-]/gi, '')}.widi`;
      a.click();
    });

    document.getElementById('btn-start-doer').addEventListener('click', () => {
      renderDoerChecklist();
      renderDoerPartsBin();
      renderPlacedList();
      document.getElementById('doer-timer').textContent = formatTime(doerLeftSec);
      document.getElementById('doer-elapsed').textContent = formatTime(doerElapsedSec);
      setStudioPhase('do');
      startDoerTimer();
    });

    document.getElementById('btn-doer-start').addEventListener('click', startDoerTimer);
    document.getElementById('btn-doer-pause').addEventListener('click', stopDoerTimer);
    document.getElementById('btn-finish-doer').addEventListener('click', finishAndGradeVirtual);

    ['ctrl-x', 'ctrl-y', 'ctrl-z', 'ctrl-yaw', 'ctrl-tilt'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateGhostPreview);
      document.getElementById(id).addEventListener('change', updateGhostPreview);
    });

    document.getElementById('btn-place-part').addEventListener('click', placeCurrentPart);

    document.getElementById('btn-update-selected').addEventListener('click', () => {
      if (!selectedPlacedUid) return;
      const p = doerPlaced.find((item) => item.uid === selectedPlacedUid);
      if (!p) return;
      Object.assign(p, getBuilderControls());
      renderPlacedList();
      updateGhostPreview();
    });

    document.getElementById('btn-delete-selected').addEventListener('click', () => {
      if (!selectedPlacedUid) return;
      const idx = doerPlaced.findIndex((item) => item.uid === selectedPlacedUid);
      if (idx === -1) return;
      const [removed] = doerPlaced.splice(idx, 1);
      const bagItem = doerBag.find((b) => b.key === `${removed.type}|${removed.color}`);
      if (bagItem && bagItem.used > 0) bagItem.used--;
      selectedPlacedUid = null;
      renderDoerPartsBin();
      renderPlacedList();
      updateGhostPreview();
    });

    document.getElementById('btn-clear-build').addEventListener('click', () => {
      if (!doerPlaced.length || !confirm('Remove all placed parts back to the Parts Bin?')) return;
      doerPlaced = [];
      doerBag.forEach((b) => { b.used = 0; });
      selectedPlacedUid = null;
      renderDoerPartsBin();
      renderPlacedList();
      updateGhostPreview();
    });

    // Keyboard shortcuts while in Doer phase
    document.addEventListener('keydown', (e) => {
      if (activeTab !== 'studio' || studioPhase !== 'do') return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      const xEl = document.getElementById('ctrl-x');
      const yEl = document.getElementById('ctrl-y');
      const yawEl = document.getElementById('ctrl-yaw');
      const tiltEl = document.getElementById('ctrl-tilt');
      if (e.key === 'ArrowRight') { e.preventDefault(); xEl.value = Math.min(8, (+xEl.value || 4) + 1); updateGhostPreview(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); xEl.value = Math.max(1, (+xEl.value || 4) - 1); updateGhostPreview(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); yEl.value = Math.min(8, (+yEl.value || 4) + 1); updateGhostPreview(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); yEl.value = Math.max(1, (+yEl.value || 4) - 1); updateGhostPreview(); }
      else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        yawEl.value = ((+yawEl.value || 0) + 45) % 360;
        updateGhostPreview();
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        const opts = [0, 45, 90];
        tiltEl.value = opts[(opts.indexOf(+tiltEl.value) + 1) % opts.length];
        updateGhostPreview();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        placeCurrentPart();
      }
    });

    document.getElementById('btn-copy-score-report').addEventListener('click', (e) => {
      if (!lastGradeResult || !currentModel) return;
      const missed = lastGradeResult.matches.filter((m) => m.status !== 'perfect').length;
      const report = [
        `WIDI Pro Practice Score Report`,
        `Seed: ${currentModel.seed} (${currentModel.theme.toUpperCase()} / ${currentModel.difficulty})`,
        `Rubric Score: ${lastGradeResult.pct}% (${lastGradeResult.rawScore} / ${lastGradeResult.maxScore} pts)`,
        `Tiebreaker Build Time: ${formatTime(doerElapsedSec)}`,
        `Parts Matched: ${lastGradeResult.partPts}/${currentModel.parts.length} | Extra Decoys Used: ${lastGradeResult.extraCount} | Imperfect Parts: ${missed}`,
      ].join('\n');
      copyTextWithFeedback(report, e.target, 'Report Copied!');
    });

    document.getElementById('btn-retry-same-seed').addEventListener('click', initNewPractice);
    document.getElementById('btn-new-after-grade').addEventListener('click', () => {
      document.getElementById('btn-random-seed').click();
    });

    document.getElementById('btn-ref-shorthand').addEventListener('click', () => {
      refAnswerStyle = 'shorthand';
      renderReferenceComparison();
    });
    document.getElementById('btn-ref-plain').addEventListener('click', () => {
      refAnswerStyle = 'plain';
      renderReferenceComparison();
    });
    document.getElementById('btn-copy-ref').addEventListener('click', (e) => {
      const txt = document.getElementById('grade-ref-text').textContent;
      if (navigator.clipboard && txt) {
        navigator.clipboard.writeText(txt).then(() => {
          const orig = e.target.textContent;
          e.target.textContent = 'Copied!';
          setTimeout(() => { e.target.textContent = orig; }, 1400);
        }).catch(() => {});
      }
    });

    document.getElementById('btn-save-virtual-session').addEventListener('click', (e) => {
      if (!lastGradeResult) return;
      const cause = document.getElementById('grade-primary-cause').value;
      const missedPts = Math.max(0, Math.round(lastGradeResult.maxScore - lastGradeResult.rawScore));
      saveSession({
        date: new Date().toISOString().slice(0, 10),
        mode: `3D Virtual (${currentModel.theme.toUpperCase()} / ${currentModel.seed})`,
        pct: lastGradeResult.pct,
        raw: `${lastGradeResult.rawScore}/${lastGradeResult.maxScore}`,
        buildSec: doerElapsedSec,
        causes: missedPts > 0 ? { [cause]: missedPts } : {},
        notes: `Auto-graded 3D run. Parts ${lastGradeResult.partPts}/${currentModel.parts.length}, Extra decoys: ${lastGradeResult.extraCount}.`,
      });
      e.target.disabled = true;
      e.target.textContent = 'Saved to Analytics!';
    });

    // Auto-detect incoming Remote Doer Link (#doer=WIDI1:...) OR Remote Debrief Link (#review=WIDIR1:...)
    function tryLoadFromHash() {
      if (window.location.hash && /(doer|review)=/i.test(window.location.hash)) {
        try {
          loadRemotePacket(window.location.hash);
          return true;
        } catch (err) {
          alert('Could not load remote WIDI link: ' + err.message);
        }
      }
      return false;
    }

    window.addEventListener('hashchange', tryLoadFromHash);
    if (!tryLoadFromHash()) {
      initNewPractice();
    }
  }

  // =========================================================================
  // MODULE 2: PHYSICAL COMPETITION RUNNER (COACH MODE)
  // =========================================================================
  let runnerStage = 'write'; // write | do
  let runnerWriteMin = 25;
  let runnerDoMin = 20;
  let runnerLeftSec = 25 * 60;
  let runnerElapsedSec = 0;
  let runnerInterval = null;

  function updateRunnerDisplay() {
    const dig = document.getElementById('runner-digits');
    dig.textContent = formatTime(runnerLeftSec);
    document.getElementById('runner-elapsed').textContent = formatTime(runnerElapsedSec);
    dig.className = 'timer-digits big' + (runnerLeftSec <= 60 ? ' danger' : runnerLeftSec <= 180 ? ' warn' : '');

    const total = (runnerStage === 'write' ? runnerWriteMin : runnerDoMin) * 60;
    document.getElementById('runner-stage-badge').textContent =
      runnerStage === 'write'
        ? `STAGE 1: WRITE IT (${runnerWriteMin}:00)`
        : `STAGE 2: DO IT (${runnerDoMin}:00)`;
    document.getElementById('btn-runner-stage-toggle').textContent =
      runnerStage === 'write' ? 'Switch to Doer Stage' : 'Switch to Writer Stage';

    const cue = document.getElementById('runner-cue-banner');
    if (runnerStage === 'write') {
      if (runnerElapsedSec < 120 && runnerElapsedSec > 0) cue.textContent = 'RECON WINDOW (0:00–2:00): Walk 360°, crouch low, plan [BASE]/[SPINE]/[SA]!';
      else if (runnerLeftSec <= 180 && runnerLeftSec > 60) cue.textContent = 'EMERGENCY DUMP WINDOW (<3:00): Add [REM] list of any undescribed parts NOW!';
      else if (runnerLeftSec <= 60 && runnerLeftSec > 0) cue.textContent = 'FINAL MINUTE: Slash mistakes cleanly, verify step numbers!';
      else if (runnerLeftSec === 0) cue.textContent = 'PENCILS DOWN! Hand instructions to Coach/Doer.';
      else if (runnerElapsedSec >= 120) cue.textContent = 'WRITING IN PROGRESS: Priority-order high-point structural connections first.';
    } else {
      if (runnerElapsedSec < 45 && runnerElapsedSec > 0) cue.textContent = 'PARTS TRIAGE (0:00–0:45): Sort parts by type/color, skim [BASE].';
      else if (runnerLeftSec <= 60 && runnerLeftSec > 0) cue.textContent = 'FINAL MINUTE: Check flagged (?) steps and verify FRONT orientation!';
      else if (runnerLeftSec === 0) cue.textContent = 'HANDS OFF! Time expired.';
      else if (runnerElapsedSec >= 45) cue.textContent = 'BUILDING: Strict literal execution. Remember the 20-second stall rule!';
    }
  }

  function stopRunnerTimer() {
    if (runnerInterval) { clearInterval(runnerInterval); runnerInterval = null; }
  }

  function initRunner() {
    const soundOn = () => document.getElementById('runner-sound-toggle').checked;

    document.querySelectorAll('[data-runner-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopRunnerTimer();
        [runnerWriteMin, runnerDoMin] = btn.dataset.runnerPreset.split(',').map(Number);
        runnerStage = 'write';
        runnerLeftSec = runnerWriteMin * 60;
        runnerElapsedSec = 0;
        document.querySelectorAll('[data-runner-preset]').forEach((b) => b.classList.remove('btn-primary'));
        btn.classList.add('btn-primary');
        updateRunnerDisplay();
      });
    });

    document.getElementById('btn-runner-stage-toggle').addEventListener('click', () => {
      stopRunnerTimer();
      runnerStage = runnerStage === 'write' ? 'do' : 'write';
      runnerLeftSec = (runnerStage === 'write' ? runnerWriteMin : runnerDoMin) * 60;
      runnerElapsedSec = 0;
      updateRunnerDisplay();
    });

    document.getElementById('btn-runner-start').addEventListener('click', () => {
      if (runnerInterval) return;
      runnerInterval = setInterval(() => {
        if (runnerLeftSec <= 0) { stopRunnerTimer(); return; }
        runnerLeftSec--;
        runnerElapsedSec++;
        updateRunnerDisplay();
        if (soundOn()) {
          const half = Math.floor(((runnerStage === 'write' ? runnerWriteMin : runnerDoMin) * 60) / 2);
          if (runnerStage === 'write' && runnerElapsedSec === 120) playChime(740, 0.2, 1);
          if (runnerLeftSec === half) playChime(600, 0.2, 1);
          if (runnerLeftSec === 180) playChime(520, 0.25, 2);
          if (runnerLeftSec === 60) playChime(880, 0.22, 2);
          if (runnerLeftSec === 0) playChime(440, 0.35, 3);
        }
      }, 1000);
    });

    document.getElementById('btn-runner-pause').addEventListener('click', stopRunnerTimer);

    document.getElementById('btn-runner-next-stage').addEventListener('click', () => {
      stopRunnerTimer();
      if (runnerStage === 'write') {
        runnerStage = 'do';
        runnerLeftSec = runnerDoMin * 60;
        runnerElapsedSec = 0;
        updateRunnerDisplay();
      } else {
        // Record official tiebreaker build time into rubric form!
        document.getElementById('phys-build-time').value = formatTime(runnerElapsedSec);
        if (soundOn()) playChime(880, 0.25, 2);
        alert(`Doer Build Time recorded: ${formatTime(runnerElapsedSec)}! Now score the physical model in the Rubric panel.`);
      }
    });

    document.getElementById('btn-runner-reset').addEventListener('click', () => {
      stopRunnerTimer();
      runnerLeftSec = (runnerStage === 'write' ? runnerWriteMin : runnerDoMin) * 60;
      runnerElapsedSec = 0;
      updateRunnerDisplay();
    });

    // Chaos Physical Model Generator
    const CHAOS_POOL = {
      craft: {
        bases: [
          'Inverted foam cup with a masking-tape stripe marking the FRONT seam',
          'Paper plate folded upward 30° along a chord 1/3 from the back edge',
          '3×5 index card folded into a tent (60° apex) with lined side facing OUT',
          'Two foam cups taped rim-to-rim horizontally forming a barrel',
        ],
        spines: [
          'Bendy straw pierced through center at 45°U toward 2:00 (elbow bent 90° toward 9:00)',
          'Two colored popsicle sticks forming an asymmetric X (RED over BLU) taped at 1/3 length',
          'Wooden skewer vertical through base with blunt end UP and 4 pony beads threaded in exact order',
        ],
        sas: [
          'Pipe cleaner bent into an L-hook (short leg 1/3 length) with 3 beads on long leg, wrapped 2× CW around spine',
          'Two medium paperclips linked end-to-end, small loop clipped to 4:30 rim, dangling 1 bead',
          'Clothespin gripping the 9:00 edge at 30°D with a toothpick clamped horizontally in its jaws',
          'Small binder clip at 10:30 with ONE silver handle folded flat and ONE pointing straight up',
          'Index card strip rolled into a 1FW cylinder and taped diagonally across top',
        ],
        traps: [
          'Mix 4 unused decoy pieces into the Doer bag (including a near-duplicate bead color: navy vs black).',
          'Hide 1 small bead or paperclip INSIDE/UNDER the inverted cup so the Writer must crouch to eye-level.',
          'Orient one binder clip with asymmetrical handles (1 up, 1 folded down) worth 2 rubric points.',
          'Use both a sharp-up and blunt-up toothpick so tip direction matters.',
        ],
      },
      lego: {
        bases: [
          '8×8 green baseplate with a 1×4 tile placed asymmetrically along (2,1)-(5,1) as FRONT anchor',
          'Two 2×6 plates bridged by a single 2×4 brick rotated 90° with 1-stud overhang on the left',
        ],
        spines: [
          'Stepped 4-layer tower offsetting 1 stud right on every layer (cantilever staircase)',
          'Central 2×2 cylinder stack topped with a 2×4 plate overhanging 2 studs toward 12:00',
        ],
        sas: [
          'Two identical-looking 2×2 slopes facing OPPOSITE directions on L2',
          'L-shaped flat-plate wing attached only by a single corner stud on L3',
          'Hidden 1×1 translucent stud tucked behind the central wall (only visible from Back view)',
          'Alternating 4-color 1×2 brick stack where layer order is worth 4 points',
        ],
        traps: [
          'Include 5 extra LEGO bricks of similar colors (dark gray vs light gray, blue vs dark blue) in Doer bag.',
          'Include an intentional 1-stud asymmetry (left wing = 3 studs wide, right wing = 2 studs wide) to punish Doer assumptions.',
        ],
      },
      knex: {
        bases: [
          'White 8-way snowflake hub flat on table (BEV) with green rod pointing to 12:00 as FRONT lock',
          'Two red 3-way connectors interlocked perpendicularly (X-lock) standing upright',
        ],
        spines: [
          'Yellow rod pushed THROUGH the center hole of the hub (1/3 protruding below, 2/3 above)',
          'Blue rod snapped into the 45° slot (1:30) angled upward into a yellow 5-way connector',
        ],
        sas: [
          'Orange 2-way connector clipped at the midpoint of a red rod (not the end!), perpendicular in FV',
          'Asymmetric triangle truss using 2 blue rods and 1 white rod, leaving one open slot facing 9:00',
          'Two gray 1-way clips snapped onto a yellow rod facing opposite directions (12:00 vs 6:00)',
        ],
        traps: [
          'Distinguish snapped-in end slots vs pushed-through center holes (worth 3 rubric points).',
          'Add 3 unused K\'NEX rods of adjacent lengths (white/blue/yellow) as decoys in the Doer bag.',
        ],
      },
      hybrid: {
        bases: [
          'LEGO 6×6 plate taped diagonally (45°) onto the center of an upside-down paper plate',
          'Foam cup base anchored by two binder clips at 3:00 and 9:00 acting as stabilizer feet',
        ],
        spines: [
          'K\'NEX rod or plastic straw rising vertically from center, bridged by a popsicle stick at 2FW height',
          'Layered LEGO 2×4 core wrapped 2× CCW with a green pipe cleaner extending toward 4:30',
        ],
        sas: [
          'Bead chain (5 beads, exact color order) threaded on a pipe cleaner bent into a 90° Z-shape in FV',
          'Folded index-card flag taped to the tip of a tilted straw at 60°U toward 10:30',
          'Paperclip hook suspending a single LEGO 2×2 brick 1FW off the table',
        ],
        traps: [
          'Combine 5 mixed decoys (unused bead, extra clip, spare LEGO brick).',
          'Require exact build order: attach internal piece BEFORE taping top lid/plate.',
          'Score both absolute orientation AND overlap order (which stick crosses on top).',
        ],
      },
    };

    function generateChaosRecipe() {
      const cat = document.getElementById('chaos-category').value;
      const pool = CHAOS_POOL[cat];
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const pickTwo = (arr) => {
        const copy = [...arr].sort(() => Math.random() - 0.5);
        return copy.slice(0, 2);
      };
      const sas = pickTwo(pool.sas);
      const traps = pickTwo(pool.traps);
      document.getElementById('chaos-recipe-output').innerHTML = `
        <h4>1. Base &amp; Anchor Lock</h4>
        <ul><li>${pick(pool.bases)}</li></ul>
        <h4>2. Primary Spine</h4>
        <ul><li>${pick(pool.spines)}</li></ul>
        <h4>3. Sub-Assemblies (Build Distinct Clusters)</h4>
        <ul>
          <li><strong>SA1:</strong> ${sas[0]}</li>
          <li><strong>SA2:</strong> ${sas[1]}</li>
        </ul>
        <h4>4. Evil Event-Supervisor Traps</h4>
        <ul>
          <li>${traps[0]}</li>
          <li>${traps[1] || traps[0]}</li>
        </ul>
        <div style="margin-top:0.5rem; font-size:0.76rem; color:#94a3b8;">Tip: Build identical duplicate parts into the Doer's bag + decoys before calling the Writer in!</div>
      `;
    }

    document.getElementById('btn-gen-chaos').addEventListener('click', generateChaosRecipe);
    generateChaosRecipe();

    // Physical Rubric Builder
    const CAUSE_OPTIONS = [
      'None (Full Credit)',
      'W-Ambiguity',
      'W-Omission',
      'W-Measurement',
      'D-Misread',
      'D-Assumption',
      'Time-Out',
      'Lexicon-Gap',
    ];

    function recalcPhysicalRubric() {
      let earned = 0, max = 0;
      document.querySelectorAll('#phys-rubric-tbody tr').forEach((tr) => {
        earned += parseFloat(tr.querySelector('.rub-earned').value) || 0;
        max += parseFloat(tr.querySelector('.rub-max').value) || 0;
      });
      const pct = max > 0 ? Math.round((earned / max) * 100) : 0;
      document.getElementById('phys-rubric-total').textContent = `${earned} / ${max} (${pct}%)`;
    }

    function addRubricRow(label = '', max = 5, earned = 5, cause = 'None (Full Credit)') {
      const tbody = document.getElementById('phys-rubric-tbody');
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><input type="text" class="rub-label" value="${escapeHtml(label)}" placeholder="Part/Joint criterion..." style="width:100%; padding:0.3rem;" /></td>
        <td><input type="number" class="rub-earned" value="${earned}" min="0" step="0.5" style="width:100%; padding:0.3rem;" /></td>
        <td><input type="number" class="rub-max" value="${max}" min="0.5" step="0.5" style="width:100%; padding:0.3rem;" /></td>
        <td>
          <select class="rub-cause" style="width:100%; padding:0.3rem; font-size:0.78rem;">
            ${CAUSE_OPTIONS.map((c) => `<option value="${c}" ${c === cause ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </td>
        <td><button class="btn btn-xs btn-rose rub-del" title="Delete row">&times;</button></td>
      `;
      tr.querySelector('.rub-earned').addEventListener('input', recalcPhysicalRubric);
      tr.querySelector('.rub-max').addEventListener('input', recalcPhysicalRubric);
      tr.querySelector('.rub-del').addEventListener('click', () => { tr.remove(); recalcPhysicalRubric(); });
      tbody.appendChild(tr);
      recalcPhysicalRubric();
    }

    function loadRubricTemplate() {
      document.getElementById('phys-rubric-tbody').innerHTML = '';
      const tpl = [
        ['Base part & FRONT orientation', 4, 4],
        ['Spine attachment & verticality/angle', 6, 6],
        ['SA1 correct parts & internal order', 6, 5],
        ['SA1 connection point & clock position', 5, 4],
        ['SA2 correct parts & pliable shape/plane', 6, 4],
        ['SA2 connection point & orientation', 5, 5],
        ['Micro-detail (clip handles / tip direction)', 4, 2],
        ['Sequence / overlap order (A over B / beads)', 5, 5],
        ['Hidden/interior component accuracy', 4, 4],
        ['Zero decoys used & structural stability', 5, 5],
      ];
      tpl.forEach(([l, m, e]) => addRubricRow(l, m, e, e < m ? 'W-Ambiguity' : 'None (Full Credit)'));
    }

    document.getElementById('btn-add-rubric-row').addEventListener('click', () => addRubricRow('New criterion', 4, 4));
    document.getElementById('btn-load-rubric-tpl').addEventListener('click', loadRubricTemplate);
    loadRubricTemplate();

    document.getElementById('btn-save-phys-session').addEventListener('click', () => {
      const name = document.getElementById('phys-session-name').value.trim() || 'Physical Mock Build';
      const buildSec = parseMMSS(document.getElementById('phys-build-time').value);
      const notes = document.getElementById('phys-debrief-notes').value.trim();

      let earned = 0, max = 0;
      const causes = {};
      document.querySelectorAll('#phys-rubric-tbody tr').forEach((tr) => {
        const e = parseFloat(tr.querySelector('.rub-earned').value) || 0;
        const m = parseFloat(tr.querySelector('.rub-max').value) || 0;
        const c = tr.querySelector('.rub-cause').value;
        earned += e;
        max += m;
        const missed = Math.max(0, m - e);
        if (missed > 0 && c !== 'None (Full Credit)') {
          causes[c] = Number(((causes[c] || 0) + missed).toFixed(1));
        }
      });
      if (max <= 0) return alert('Add at least one rubric item before saving.');
      const pct = Math.round((earned / max) * 100);
      saveSession({
        date: new Date().toISOString().slice(0, 10),
        mode: `Physical: ${name}`,
        pct,
        raw: `${earned}/${max}`,
        buildSec,
        causes,
        notes: notes || 'Physical practice scored via Coach Runner.',
      });
      alert(`Saved "${name}" (${pct}%, ${formatTime(buildSec)}) to Performance Analytics!`);
      document.getElementById('phys-session-name').value = '';
      document.getElementById('phys-debrief-notes').value = '';
    });

    updateRunnerDisplay();
  }

  // =========================================================================
  // MODULE 3: PRECISION MICRO-DRILLS
  // =========================================================================
  let drillVP = null;
  let angleTarget = { yaw: 45, tilt: 45 };
  let angleStreak = 0, angleCorrect = 0, angleTotal = 0;

  const AMBIGUITY_CASES = [
    {
      context: 'Craft Model — Cup & Straw',
      sentence: 'Stick the blue straw into the right side of the cup leaning outward a bit.',
      options: [
        { text: 'No reference frame ("right side" depends on viewer position)', isFlaw: true },
        { text: 'Missing shade qualifier if multiple blues exist & missing insertion height/depth', isFlaw: true },
        { text: '"Leaning outward a bit" has no standardized angle (30°/45°/60°)', isFlaw: true },
        { text: 'Illegal diagram violation', isFlaw: false },
      ],
      rewrite: 'dk-BLU stw: INS cup wall @ 3:00, 2FW up from base, 1FW deep, tilt 60°U OUT.',
      explanation: 'Locks exact clock face (3:00), vertical height (2FW), penetration depth (1FW), and elevation bucket (60°U).',
    },
    {
      context: 'Craft Model — Binder Clip & Pipe Cleaner',
      sentence: 'Clip a B binder clip onto the paper plate and wrap a pipe cleaner around it.',
      options: [
        { text: 'Color collision: "B" could mean Blue, Black, or Brown', isFlaw: true },
        { text: 'Missing binder clip size (S/M/L) and handle orientation (folded flat vs flipped up)', isFlaw: true },
        { text: 'Missing pipe cleaner color, wrap count, and wrap direction (CW/CCW)', isFlaw: true },
        { text: 'Missing clock position on the plate rim', isFlaw: true },
      ],
      rewrite: 'BLK S-bclp: CLP plate RIM @ 9:00, hdls FL. GRN pc: WRP 2x CW around bclp base.',
      explanation: 'Binder clip handle position alone is a frequent 2-point State/Nationals rubric item!',
    },
    {
      context: 'LEGO Model — Layered Bricks',
      sentence: 'Put the red 2x4 on top of the yellow brick near the back edge.',
      options: [
        { text: 'Brick vs flat plate vs smooth tile is unspecified ("2x4")', isFlaw: true },
        { text: 'Missing exact stud coordinates / overhang count', isFlaw: true },
        { text: 'Missing orientation (long edge running L-R vs F-BK)', isFlaw: true },
        { text: 'Uses too many abbreviations', isFlaw: false },
      ],
      rewrite: 'RED 2x4 brk: PLC L2 on (3,5)-(6,5), long axis L-R, OH 1st R of YEL.',
      explanation: 'On grid kits, stud coordinates + axis orientation make placement mathematically lossless.',
    },
    {
      context: 'Craft Model — Pliable Bend & Beads',
      sentence: 'Bend the yellow pipe cleaner in half -> put 3 beads on it -> tape to stick.',
      options: [
        { text: 'RULE DANGER: Uses "->" arrow chains that strict ESs may flag as symbols/diagrams', isFlaw: true },
        { text: 'Missing bend angle & plane (V-shape vs flat fold? In FV or BEV?)', isFlaw: true },
        { text: 'Missing exact bead colors and sequence order (base to tip)', isFlaw: true },
        { text: 'Missing which leg gets beads & exact tape anchor/orientation on the stick', isFlaw: true },
      ],
      rewrite: 'YEL pc: BND @ 1/2 to 90° L in FV. THR top leg (bend to tip): RED-BLU-RED bds. STK bot leg PAR to RED pop @ CTR.',
      explanation: 'Never use arrow graphics. Always specify bend plane (FV vs BEV) and exact bead sequence.',
    },
    {
      context: 'K\'NEX Truss — Rod & Connector',
      sentence: 'Put a blue rod into the yellow connector and attach it to the white piece.',
      options: [
        { text: 'Does not specify snapped into outer slot vs pushed through center hole', isFlaw: true },
        { text: 'Missing which of the 5 slots on the yellow connector (and connector orientation)', isFlaw: true },
        { text: 'Missing attachment angle/slot on the white 8-way hub', isFlaw: true },
        { text: 'Missing rod length in centimeters', isFlaw: false },
      ],
      rewrite: 'YEL 5w con (FV, flat edge BOT): snap BLU rod into 1:30 slot (45°U). Snap opp end into WHT 8w hub @ 7:30.',
      explanation: 'K\'NEX rod colors already encode exact length, so focus on hub orientation, slot clock position, and snap-vs-through.',
    },
    {
      context: 'Craft Model — Overlapping Sticks & Toothpick',
      sentence: 'Cross the green and orange sticks on top of the cup and poke a toothpick through.',
      options: [
        { text: 'Missing overlap order (is GREEN on top of ORANGE, or vice versa?)', isFlaw: true },
        { text: 'Missing crossing angle & exact intersection point along each stick', isFlaw: true },
        { text: 'Missing toothpick orientation (sharp vs blunt end up) & exact entry spot', isFlaw: true },
        { text: 'Missing whether the cup is right-side-up or inverted', isFlaw: true },
      ],
      rewrite: 'On inverted cup BOT: GRN pop PAR to F-BK @ CTR; ORG pop OVL TOP of GRN @ 90° (L-R). INS tpk (shp U) VERT @ 1:30, 1FW in.',
      explanation: 'Overlap order (A over B) and toothpick sharp/blunt orientation are classic tie-breaking rubric items.',
    },
    {
      context: 'Origami / Index Card Structure',
      sentence: 'Fold the index card into a triangle stand and put stickers on the front.',
      options: [
        { text: 'Missing lined vs blank face orientation (which side faces outward?)', isFlaw: true },
        { text: 'Missing fold direction/axis (hamburger vs hotdog crease; 2 folds vs 3 folds)', isFlaw: true },
        { text: 'Missing sticker color, count, shape, and exact placement coordinates', isFlaw: true },
        { text: 'Uses the word "front" which is banned in WIDI', isFlaw: false },
      ],
      rewrite: 'Idx card (lnd OUT): fold short-axis into 3 equal panels, tape ends to form equilat tri prism (open TOP/BOT). On F face: 2 RED dot stkrs @ top-L & CTR.',
      explanation: 'Always specify printed/lined face side on index cards and exact sticker count/positions.',
    },
    {
      context: 'Time-Crunch Trap (22:30 Remaining)',
      sentence: '(Writer has 2 minutes left and 6 undescribed items remaining; continues writing a 4-sentence paragraph about 1 tiny sticker.)',
      options: [
        { text: 'Poor point triage: should trigger the [REM] Emergency Dump at 22:30', isFlaw: true },
        { text: 'Fails to list the 6 remaining parts & rough attachment zones for partial presence credit', isFlaw: true },
        { text: 'Writer should instead erase earlier steps to make them neater', isFlaw: false },
      ],
      rewrite: '[REM] Attach roughly to top plate: 2 YEL bds @ 3:00, 1 GRN pclip @ 6:00 rim, 1 RED cone @ CTR.',
      explanation: 'Switching to [REM] at 22:30 consistently salvages 5–12 rubric points on massive models.',
    },
  ];

  const COMPRESS_PROMPTS = [
    {
      original: 'Take the large green plastic straw and insert it straight up vertically into the exact center of the upside down white styrofoam cup about two finger widths deep.',
      model: 'L-GRN stw: INS VERT @ CTR of inverted WHT fc, 2FW deep.',
    },
    {
      original: 'Place a red 2 by 4 LEGO brick horizontally on layer two covering columns three through six on row four so it overhangs by one stud to the right.',
      model: 'RED 2x4 brk: PLC L2 (3,4)-(6,4), L-R, OH 1st R.',
    },
    {
      original: 'Take the yellow pipe cleaner, bend it at one third of its length to ninety degrees to the right when looking from the front view, and thread a red, a blue, and a white bead from the bend to the tip.',
      model: 'YEL pc: BND @ 1/3, 90°R in FV. THR (bend->tip): RED-BLU-WHT.',
    },
    {
      original: 'Clip a small black binder clip onto the rim of the paper plate at the four thirty clock position with both of its silver handles folded flat against the clip.',
      model: 'BLK S-bclp: CLP pp RIM @ 4:30, hdls FL.',
    },
    {
      original: 'Snap the short green K\'NEX rod into the three o\'clock slot of the white eight-way connector while holding the connector flat in bird\'s eye view, tilted forty-five degrees upward.',
      model: 'WHT 8w con (BEV): snap GRN rod @ 3:00 slot, 45°U.',
    },
    {
      original: 'Place the orange popsicle stick flat on top of the green popsicle stick crossing perpendicular at the center, and tape the crossing with a two-finger-width strip of masking tape parallel to the front edge.',
      model: 'ORG pop OVL TOP GRN pop @ CTR, PERP. STK w/ 2FW tape PAR to F.',
    },
  ];

  let ambigIdx = 0;
  let compIdx = 0;
  let compTimerVal = 20;
  let compInterval = null;

  function initDrills() {
    // Sub-tabs
    document.querySelectorAll('.drill-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = btn.dataset.drill;
        document.querySelectorAll('.drill-pill').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.drill-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `drill-${d}`));
        if (d === 'angle') setTimeout(() => drillVP && drillVP.render(), 25);
      });
    });

    // Drill 1: 3D Angle Calibration
    drillVP = new Viewport3D(document.getElementById('canvas-drill-angle'), {
      gridStyle: 'clock',
      yaw: 35,
      pitch: 34,
    });

    function nextAngleVector() {
      const yaws = [0, 45, 90, 135, 180, 225, 270, 315];
      const tilts = [0, 30, 45, 60, 90];
      angleTarget = {
        yaw: yaws[Math.floor(Math.random() * yaws.length)],
        tilt: tilts[Math.floor(Math.random() * tilts.length)],
      };
      // Render white disc base + central hub + tilted red rod (flush stacked layers 0, 1, 2)
      drillVP.setParts([
        { uid: 'BASE', type: 'disc', color: 'WHT', x: 4.5, y: 4.5, z: 0, yaw: 0, tilt: 0 },
        { uid: 'HUB', type: 'hub', color: 'BLK', x: 4.5, y: 4.5, z: 1, yaw: 0, tilt: 0 },
        { uid: 'VEC', type: 'rodLong', color: 'RED', x: 4.5, y: 4.5, z: 2, yaw: angleTarget.yaw, tilt: angleTarget.tilt },
      ]);
      drillVP.setPreset('iso');
      document.getElementById('angle-feedback').innerHTML = '';
    }

    document.getElementById('btn-check-angle').addEventListener('click', () => {
      const gYaw = parseInt(document.getElementById('drill-clock-guess').value, 10);
      const gTilt = parseInt(document.getElementById('drill-tilt-guess').value, 10);
      angleTotal++;
      // If tilt is 90 (straight vertical), yaw doesn't matter!
      const yawOk = angleTarget.tilt === 90 || gYaw === angleTarget.yaw;
      const tiltOk = gTilt === angleTarget.tilt;
      const fb = document.getElementById('angle-feedback');
      if (yawOk && tiltOk) {
        angleCorrect++;
        angleStreak++;
        fb.innerHTML = `<div class="lint-alert ok"><strong>BULLSEYE!</strong> Exact reading: ${angleTarget.tilt === 90 ? 'Vertical (90°)' : `${yawToClock(angleTarget.yaw)} @ ${angleTarget.tilt}°U`}.</div>`;
      } else {
        angleStreak = 0;
        fb.innerHTML = `<div class="lint-alert danger"><strong>Calibration Drift!</strong> Actual vector: <strong>${angleTarget.tilt === 90 ? 'Vertical (90°)' : `${yawToClock(angleTarget.yaw)} @ ${angleTarget.tilt}°U`}</strong>. Tip: Check Top (BEV) for clock face and Front/Right for elevation tilt!</div>`;
      }
      document.getElementById('angle-streak-badge').textContent = `Streak: ${angleStreak} | Accuracy: ${angleCorrect}/${angleTotal}`;
    });

    document.getElementById('btn-next-angle').addEventListener('click', nextAngleVector);
    nextAngleVector();

    // Drill 2: Ambiguity Hunter
    function renderAmbigCase() {
      const c = AMBIGUITY_CASES[ambigIdx];
      document.getElementById('ambig-counter').textContent = `Case ${ambigIdx + 1} / ${AMBIGUITY_CASES.length}`;
      document.getElementById('ambig-context').textContent = c.context;
      document.getElementById('ambig-sentence').textContent = `"${c.sentence}"`;
      document.getElementById('ambig-reveal').classList.add('hidden');
      document.getElementById('ambig-options').innerHTML = c.options.map((opt, i) => `
        <label class="flaw-option" data-opt-idx="${i}">
          <input type="checkbox" style="margin-top:0.2rem;" />
          <span>${escapeHtml(opt.text)}</span>
        </label>
      `).join('');
    }

    document.getElementById('btn-check-ambig').addEventListener('click', () => {
      const c = AMBIGUITY_CASES[ambigIdx];
      document.querySelectorAll('#ambig-options .flaw-option').forEach((el) => {
        const idx = parseInt(el.dataset.optIdx, 10);
        const checked = el.querySelector('input').checked;
        const isFlaw = c.options[idx].isFlaw;
        el.classList.remove('correct-hit', 'missed-hit', 'wrong-hit');
        if (checked && isFlaw) el.classList.add('correct-hit');
        else if (!checked && isFlaw) el.classList.add('missed-hit');
        else if (checked && !isFlaw) el.classList.add('wrong-hit');
      });
      document.getElementById('ambig-rewrite').textContent = c.rewrite;
      document.getElementById('ambig-explanation').textContent = c.explanation;
      document.getElementById('ambig-reveal').classList.remove('hidden');
    });

    document.getElementById('btn-next-ambig').addEventListener('click', () => {
      ambigIdx = (ambigIdx + 1) % AMBIGUITY_CASES.length;
      renderAmbigCase();
    });
    renderAmbigCase();

    // Drill 3: Shorthand Compressor
    function renderCompPrompt() {
      if (compInterval) { clearInterval(compInterval); compInterval = null; }
      compTimerVal = 20;
      document.getElementById('comp-timer').textContent = '20s';
      document.getElementById('comp-timer').className = 'timer-digits';
      const p = COMPRESS_PROMPTS[compIdx];
      document.getElementById('comp-counter').textContent = `Prompt ${compIdx + 1} / ${COMPRESS_PROMPTS.length}`;
      document.getElementById('comp-original').textContent = p.original;
      document.getElementById('comp-orig-chars').textContent = p.original.length;
      document.getElementById('comp-input').value = '';
      document.getElementById('comp-metrics').textContent = '';
      document.getElementById('comp-reveal').classList.add('hidden');
    }

    document.getElementById('btn-comp-start').addEventListener('click', () => {
      if (compInterval) clearInterval(compInterval);
      compTimerVal = 20;
      document.getElementById('comp-input').focus();
      compInterval = setInterval(() => {
        compTimerVal--;
        const el = document.getElementById('comp-timer');
        el.textContent = `${compTimerVal}s`;
        if (compTimerVal <= 5) el.className = 'timer-digits danger';
        if (compTimerVal <= 0) {
          clearInterval(compInterval);
          compInterval = null;
          playChime(520, 0.2, 2);
        }
      }, 1000);
    });

    document.getElementById('btn-comp-compare').addEventListener('click', () => {
      if (compInterval) { clearInterval(compInterval); compInterval = null; }
      const p = COMPRESS_PROMPTS[compIdx];
      const userText = document.getElementById('comp-input').value.trim();
      const origLen = p.original.length;
      const userLen = userText.length;
      const reduction = userLen ? Math.round(((origLen - userLen) / origLen) * 100) : 0;
      const hasArrow = /-->|<--|->|<-/.test(userText);
      document.getElementById('comp-metrics').innerHTML =
        `Your length: <strong>${userLen} chars</strong> (${reduction}% reduction) ${hasArrow ? '<span class="badge badge-rose">Avoid -> arrows!</span>' : '<span class="badge badge-emerald">Rule-Safe</span>'}`;
      document.getElementById('comp-model').textContent = p.model;
      document.getElementById('comp-model-chars').textContent = p.model.length;
      document.getElementById('comp-reveal').classList.remove('hidden');
    });

    document.getElementById('btn-comp-next').addEventListener('click', () => {
      compIdx = (compIdx + 1) % COMPRESS_PROMPTS.length;
      renderCompPrompt();
    });
    renderCompPrompt();
  }

  // =========================================================================
  // MODULE 4: TEAM SHORTHAND LEXICON
  // =========================================================================
  const LEX_STORAGE_KEY = 'widi_pro_lexicon_v1';
  const DEFAULT_LEXICON = [
    { code: '[BASE]', cat: 'Structure Tag', meaning: 'Foundation piece + FRONT orientation lock', example: '[BASE] WHT fc upside-down. F = seam.' },
    { code: '[SPINE]', cat: 'Structure Tag', meaning: 'Primary load-bearing core structure', example: '[SPINE] RED stw VERT thru CTR.' },
    { code: '[SA1]', cat: 'Structure Tag', meaning: 'Independent sub-assembly built separately, then attached', example: '[SA1] Build flat, attach Step 8.' },
    { code: '[REM]', cat: 'Structure Tag', meaning: '22:30 Emergency Dump — unplaced parts list', example: '[REM] On plate: 2 YEL bds, 1 S-pclip.' },
    { code: 'BEV', cat: 'Frame & Direction', meaning: "Bird's-Eye View (looking straight down from top)", example: 'In BEV, 12:00 = BK, 6:00 = F.' },
    { code: 'FV', cat: 'Frame & Direction', meaning: 'Front View (eye-level facing F)', example: 'BND 90°R in FV.' },
    { code: 'F / BK', cat: 'Frame & Direction', meaning: 'Front / Back (never use standalone B)', example: 'F face = sticker side.' },
    { code: 'CW / CCW', cat: 'Frame & Direction', meaning: 'Clockwise / Counter-clockwise (from BEV)', example: 'WRP GRN pc 2x CW.' },
    { code: 'FW / PK', cat: 'Orientation & Measure', meaning: 'Calibrated index Finger Width / Pinky width', example: '2FW up from plate rim.' },
    { code: 'HOR / VERT', cat: 'Orientation & Measure', meaning: 'Horizontal (0°) / Vertical (90°)', example: 'INS VERT @ CTR.' },
    { code: 'PAR / PERP', cat: 'Orientation & Measure', meaning: 'Parallel / Perpendicular (90°)', example: 'Tape PAR to F edge.' },
    { code: 'FL / OH', cat: 'Orientation & Measure', meaning: 'Flush with edge / Overhang by distance', example: 'OH 2st R of L1.' },
    { code: 'BLU / BLK / BRN', cat: 'Color (3-Letter)', meaning: 'Blue / Black / Brown (collision-free 3-letter)', example: 'dk-BLU vs lt-BLU.' },
    { code: 'RED / ORG / YEL', cat: 'Color (3-Letter)', meaning: 'Red / Orange / Yellow', example: 'RED 2x4 brk.' },
    { code: 'GRN / PUR / PNK', cat: 'Color (3-Letter)', meaning: 'Green / Purple / Pink', example: 'GRN pc, PUR bd.' },
    { code: 'PLC / INS', cat: 'Action Verb', meaning: 'Place on top / Insert or pierce into', example: 'INS RED tpk 1/2 in.' },
    { code: 'STK / CLP', cat: 'Action Verb', meaning: 'Stick with tape/glue / Clip onto edge', example: 'CLP S-bclp @ 3:00, hdls FL.' },
    { code: 'WRP / BND', cat: 'Action Verb', meaning: 'Wrap around (count + dir) / Bend at angle & plane', example: 'BND @ 1/3, 45°U in FV.' },
    { code: 'THR / OVL', cat: 'Action Verb', meaning: 'Thread beads in order / Overlap (top piece first)', example: 'RED pop OVL TOP BLU pop.' },
    { code: 'pc / pop / stw', cat: 'Material', meaning: 'Pipe cleaner / Popsicle stick / Straw', example: 'GRN pc, RED bendy stw.' },
    { code: 'bclp / pclip', cat: 'Material', meaning: 'Binder clip (note hdls!) / Paperclip (S/L)', example: 'BLK S-bclp hdls 1U-1FL.' },
    { code: 'brk / plt / tile', cat: 'Material', meaning: 'LEGO full brick / 1/3 flat plate / smooth tile', example: 'YEL 2x4 plt on (2,3)-(5,3).' },
  ];

  let lexicon = [];

  function loadLexicon() {
    try {
      const saved = JSON.parse(localStorage.getItem(LEX_STORAGE_KEY));
      lexicon = Array.isArray(saved) && saved.length ? saved : JSON.parse(JSON.stringify(DEFAULT_LEXICON));
    } catch (_) {
      lexicon = JSON.parse(JSON.stringify(DEFAULT_LEXICON));
    }
  }

  function persistLexicon() {
    localStorage.setItem(LEX_STORAGE_KEY, JSON.stringify(lexicon));
  }

  function renderLexicon() {
    const q = document.getElementById('lex-search').value.trim().toLowerCase();
    const catFilter = document.getElementById('lex-filter-cat').value;

    // Collision detection across normalized individual tokens (split by '/')
    const seen = new Map();
    const collisions = [];
    lexicon.forEach((entry) => {
      entry.code.split('/').forEach((tok) => {
        const clean = tok.trim().toUpperCase();
        if (!clean) return;
        if (seen.has(clean)) collisions.push(`"${clean}" (${seen.get(clean)} vs ${entry.meaning})`);
        else seen.set(clean, entry.meaning);
      });
    });

    const banner = document.getElementById('lex-collision-banner');
    if (collisions.length) {
      banner.classList.remove('hidden');
      banner.innerHTML = `<strong>SHORTHAND COLLISION DETECTED:</strong> ${escapeHtml(collisions.join(' | '))} — Rename one code to prevent Doer confusion!`;
    } else {
      banner.classList.add('hidden');
    }

    const filtered = lexicon.filter((item) => {
      const matchCat = catFilter === 'ALL' || item.cat === catFilter;
      const matchQ = !q || item.code.toLowerCase().includes(q) || item.meaning.toLowerCase().includes(q) || item.example.toLowerCase().includes(q);
      return matchCat && matchQ;
    });

    document.getElementById('lex-count-label').textContent = `${filtered.length} of ${lexicon.length} entries`;

    const tbody = document.getElementById('lex-tbody');
    tbody.innerHTML = filtered.map((item) => {
      const idx = lexicon.indexOf(item);
      return `
        <tr>
          <td style="font-family:var(--font-mono); font-weight:800; color:var(--primary);">${escapeHtml(item.code)}</td>
          <td><span class="badge badge-slate">${escapeHtml(item.cat)}</span></td>
          <td>${escapeHtml(item.meaning)}</td>
          <td style="font-family:var(--font-mono); font-size:0.78rem; color:var(--text-muted);">${escapeHtml(item.example)}</td>
          <td class="no-print"><button class="btn btn-xs btn-rose" data-lex-del="${idx}">&times;</button></td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-lex-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lexicon.splice(parseInt(btn.dataset.lexDel, 10), 1);
        persistLexicon();
        renderLexicon();
      });
    });
  }

  function initLexicon() {
    loadLexicon();
    document.getElementById('btn-lex-add').addEventListener('click', () => {
      const code = document.getElementById('lex-code').value.trim();
      const meaning = document.getElementById('lex-meaning').value.trim();
      const cat = document.getElementById('lex-cat').value;
      const example = document.getElementById('lex-example').value.trim();
      if (!code || !meaning) return alert('Enter both a Code and Exact Meaning.');
      lexicon.unshift({ code, cat, meaning, example });
      persistLexicon();
      document.getElementById('lex-code').value = '';
      document.getElementById('lex-meaning').value = '';
      document.getElementById('lex-example').value = '';
      renderLexicon();
    });

    document.getElementById('lex-search').addEventListener('input', renderLexicon);
    document.getElementById('lex-filter-cat').addEventListener('change', renderLexicon);
    document.getElementById('btn-lex-print').addEventListener('click', () => window.print());
    document.getElementById('btn-lex-reset').addEventListener('click', () => {
      if (!confirm('Reset lexicon back to default intermediate/advanced starter entries?')) return;
      lexicon = JSON.parse(JSON.stringify(DEFAULT_LEXICON));
      persistLexicon();
      renderLexicon();
    });
    document.getElementById('btn-lex-export').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(lexicon, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'widi-team-lexicon.json';
      a.click();
    });
    renderLexicon();
  }

  // =========================================================================
  // MODULE 5: PERFORMANCE ANALYTICS & DEBRIEF LOG
  // =========================================================================
  const STATS_STORAGE_KEY = 'widi_pro_sessions_v1';
  let sessions = [];

  const COACH_PRESCRIPTIONS = {
    'W-Ambiguity': 'Drill 10 min of Ambiguity Hunter + enforce [PART]->[ACTION]->[ANCHOR]->[POS]->[TILT] field order.',
    'W-Omission': 'Enforce a mandatory 2-min 360° final sweep counting every single physical piece against written steps.',
    'W-Measurement': 'Re-calibrate FW/PK units together and run 5 min of 3D Clock & Tilt Calibration.',
    'D-Misread': 'Have Doer physically slash off every line with a pencil and slow down on 3-letter color codes.',
    'D-Assumption': 'Run asymmetric "ugly sculpture" builds so Doer practices strict zero-assumption execution.',
    'Time-Out': 'Practice Shorthand Speed Compressor + enforce the 22:30 [REM] Emergency Dump cutoff.',
    'Lexicon-Gap': 'Review Team Lexicon together and eliminate code collisions immediately.',
  };

  function loadSessions() {
    try {
      const saved = JSON.parse(localStorage.getItem(STATS_STORAGE_KEY));
      sessions = Array.isArray(saved) ? saved : [];
    } catch (_) {
      sessions = [];
    }
  }

  function saveSession(entry) {
    sessions.push({ id: Date.now() + Math.random(), ...entry });
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(sessions));
    renderAnalytics();
  }

  function renderTrendChart() {
    const canvas = document.getElementById('chart-trend');
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(300, Math.round(rect.width || 500));
    const h = 220;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    if (sessions.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '13px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Log practices (or click "Load Sample Season Data") to view your progress trend.', w / 2, h / 2);
      ctx.restore();
      return;
    }

    const pad = { l: 42, r: 18, t: 18, b: 30 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    // Horizontal grid lines (0, 25, 50, 75, 100%)
    ctx.strokeStyle = '#e2e8f0';
    ctx.fillStyle = '#64748b';
    ctx.font = '11px ui-monospace, monospace';
    ctx.textAlign = 'right';
    [0, 25, 50, 75, 100].forEach((val) => {
      const y = pad.t + ph * (1 - val / 100);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillText(`${val}%`, pad.l - 6, y + 4);
    });

    // 90% Medal Target dashed line
    const y90 = pad.t + ph * 0.1;
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#10b981';
    ctx.beginPath(); ctx.moveTo(pad.l, y90); ctx.lineTo(w - pad.r, y90); ctx.stroke();
    ctx.restore();

    const pts = sessions.map((s, i) => ({
      x: sessions.length === 1 ? pad.l + pw / 2 : pad.l + (i / (sessions.length - 1)) * pw,
      y: pad.t + ph * (1 - Math.max(0, Math.min(100, s.pct)) / 100),
      pct: s.pct,
      label: `#${i + 1}`,
    }));

    // Line
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    // Dots & X labels
    pts.forEach((p) => {
      ctx.fillStyle = p.pct >= 85 ? '#059669' : '#2563eb';
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.fillText(p.label, p.x, h - 10);
    });

    ctx.restore();
  }

  function renderAnalytics() {
    document.getElementById('stat-sessions').textContent = sessions.length;

    if (sessions.length === 0) {
      document.getElementById('stat-avg-pct').textContent = '—';
      document.getElementById('stat-best-pct').textContent = 'Best: —';
      document.getElementById('stat-avg-time').textContent = '—';
      document.getElementById('stat-top-cause').textContent = '—';
      document.getElementById('stat-coach-tip').textContent = 'Log sessions to diagnose';
      document.getElementById('chart-causes').innerHTML = `<div style="color:var(--text-soft); font-size:0.84rem; padding:1rem 0;">No missed-point tags recorded yet.</div>`;
      document.getElementById('stats-tbody').innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-soft); padding:1rem;">No sessions logged yet. Complete a 3D Virtual run or Physical Coach run!</td></tr>`;
      renderTrendChart();
      return;
    }

    const avgPct = Math.round(sessions.reduce((s, r) => s + r.pct, 0) / sessions.length);
    const bestPct = Math.max(...sessions.map((r) => r.pct));
    const avgSec = Math.round(sessions.reduce((s, r) => s + (r.buildSec || 0), 0) / sessions.length);

    document.getElementById('stat-avg-pct').textContent = `${avgPct}%`;
    document.getElementById('stat-best-pct').textContent = `Best: ${bestPct}%`;
    document.getElementById('stat-avg-time').textContent = formatTime(avgSec);

    // Aggregate root causes
    const causeTotals = {};
    let totalLost = 0;
    sessions.forEach((s) => {
      Object.entries(s.causes || {}).forEach(([k, v]) => {
        causeTotals[k] = (causeTotals[k] || 0) + v;
        totalLost += v;
      });
    });

    const sortedCauses = Object.entries(causeTotals).sort((a, b) => b[1] - a[1]);
    if (sortedCauses.length > 0) {
      const [topKey, topVal] = sortedCauses[0];
      const share = Math.round((topVal / totalLost) * 100);
      document.getElementById('stat-top-cause').textContent = `${topKey} (${share}%)`;
      document.getElementById('stat-coach-tip').textContent = COACH_PRESCRIPTIONS[topKey] || 'Focus next practice on this error mode.';
      document.getElementById('chart-causes').innerHTML = sortedCauses.map(([k, v]) => {
        const pct = Math.round((v / totalLost) * 100);
        return `
          <div class="bar-row">
            <div class="bar-label-line">
              <span>${escapeHtml(k)}</span>
              <span style="font-family:var(--font-mono);">${v} lost pts (${pct}%)</span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%; background:${k.startsWith('W-') ? '#e11d48' : k.startsWith('D-') ? '#d97706' : '#7c3aed'};"></div></div>
          </div>
        `;
      }).join('');
    } else {
      document.getElementById('stat-top-cause').textContent = 'Zero Errors!';
      document.getElementById('stat-coach-tip').textContent = 'Push speed crunch drills (18m/14m) next!';
      document.getElementById('chart-causes').innerHTML = `<div class="lint-alert ok">Zero error tags logged — great execution!</div>`;
    }

    const tbody = document.getElementById('stats-tbody');
    tbody.innerHTML = [...sessions].reverse().map((s) => {
      const causeTags = Object.entries(s.causes || {})
        .map(([k, v]) => `<span class="badge badge-rose">${escapeHtml(k)}: ${v}</span>`)
        .join(' ') || '<span class="badge badge-emerald">Clean</span>';
      return `
        <tr>
          <td style="font-family:var(--font-mono); white-space:nowrap;">${escapeHtml(s.date)}</td>
          <td><strong>${escapeHtml(s.mode)}</strong></td>
          <td style="font-family:var(--font-mono); font-weight:700;">${s.pct}% <span style="color:var(--text-soft); font-weight:400;">(${escapeHtml(s.raw)})</span></td>
          <td style="font-family:var(--font-mono);">${formatTime(s.buildSec || 0)}</td>
          <td>${causeTags}</td>
          <td style="font-size:0.78rem; color:var(--text-muted);">${escapeHtml(s.notes)}</td>
          <td><button class="btn btn-xs btn-rose" data-del-session="${s.id}">&times;</button></td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-del-session]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = parseFloat(btn.dataset.delSession);
        sessions = sessions.filter((s) => s.id !== id);
        localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(sessions));
        renderAnalytics();
      });
    });

    renderTrendChart();
  }

  function initAnalytics() {
    loadSessions();
    document.getElementById('btn-load-demo-stats').addEventListener('click', () => {
      const demo = [
        { id: 1, date: '2026-10-12', mode: 'Physical: Craft Chaos #1', pct: 68, raw: '34/50', buildSec: 1095, causes: { 'W-Ambiguity': 9, 'W-Measurement': 4, 'D-Assumption': 3 }, notes: 'Left/right flipped when writer walked around cup.' },
        { id: 2, date: '2026-10-19', mode: '3D Virtual (LEGO / SO-1102)', pct: 76, raw: '48.5/64', buildSec: 980, causes: { 'W-Measurement': 8, 'D-Misread': 5 }, notes: 'Started using (col,row) stud coordinates; huge gain.' },
        { id: 3, date: '2026-10-26', mode: 'Physical: K\'NEX Truss #1', pct: 81, raw: '40.5/50', buildSec: 910, causes: { 'Lexicon-Gap': 5, 'W-Ambiguity': 4.5 }, notes: 'Added snap-in vs through-hole codes to Lexicon.' },
        { id: 4, date: '2026-11-02', mode: 'Physical: Craft Chaos #2 (Decoys)', pct: 88, raw: '44/50', buildSec: 825, causes: { 'W-Omission': 4, 'W-Ambiguity': 2 }, notes: 'Caught all 4 decoys! Missed binder clip handle state.' },
        { id: 5, date: '2026-11-09', mode: '3D Virtual (MIXED / SO-4821)', pct: 94, raw: '60/64', buildSec: 740, causes: { 'W-Measurement': 4 }, notes: 'Sub-13 min build time with [SA1]/[SA2] structure!' },
      ];
      sessions = demo;
      localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(sessions));
      renderAnalytics();
    });

    document.getElementById('btn-export-stats').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(sessions, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'widi-practice-analytics.json';
      a.click();
    });

    document.getElementById('input-import-stats').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!Array.isArray(parsed)) throw new Error('Invalid JSON');
          sessions = parsed;
          localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(sessions));
          renderAnalytics();
        } catch (err) {
          alert('Could not import JSON: ' + err.message);
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('btn-clear-stats').addEventListener('click', () => {
      if (!confirm('Delete all logged practice sessions?')) return;
      sessions = [];
      localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(sessions));
      renderAnalytics();
    });

    renderAnalytics();
  }

  // Boot everything cleanly
  window.addEventListener('DOMContentLoaded', () => {
    initStudio();
    initRunner();
    initDrills();
    initLexicon();
    initAnalytics();
  });

  window.addEventListener('resize', () => {
    writerVP && writerVP.render();
    doerVP && doerVP.render();
    diffTargetVP && diffTargetVP.render();
    diffDoerVP && diffDoerVP.render();
    drillVP && drillVP.render();
    if (activeTab === 'analytics') renderTrendChart();
  });
})();
