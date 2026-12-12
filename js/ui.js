/**
 * PangyaXlab Shot Calculator - UI Controller
 * Manages input bindings, SVG aim-grid rendering, reference tables, tooltips, and storage.
 */
(function (root) {
  'use strict';

  const DATA = root.PANGYA_DATA;
  const CALC = root.PANGYA_CALC;
  const COMPASS = root.PANGYA_COMPASS;

  let state = cloneDefaults();
  let compassApi = null;
  let activeTooltipBtn = null;

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(DATA.DEFAULT_STATE));
  }

  function $(id) {
    return document.getElementById(id);
  }

  /**
   * Select full input text on tap/focus so players can type new numbers without erasing.
   */
  function enableAutoSelect(inputEl) {
    if (!inputEl) return;
    let justFocused = false;
    inputEl.addEventListener('focus', () => {
      justFocused = true;
      setTimeout(() => {
        try { inputEl.select(); } catch (_) { /* ignore */ }
      }, 0);
    });
    inputEl.addEventListener('mouseup', (ev) => {
      if (!justFocused) return;
      justFocused = false;
      ev.preventDefault();
    });
  }

  /* ==========================================================================
     STORAGE (Protected against strict privacy mode / quota errors)
     ========================================================================== */

  function saveState() {
    try {
      localStorage.setItem(DATA.STORAGE_KEY, JSON.stringify(state));
    } catch (_) { /* Ignore storage errors */ }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(DATA.STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      state = Object.assign(cloneDefaults(), parsed);
      if (!state.customC || typeof state.customC !== 'object') {
        state.customC = {};
      }
    } catch (_) { /* Fallback to defaults */ }
  }

  /* ==========================================================================
     THEME & TABS
     ========================================================================== */

  function applyTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.theme === 'light' ? '#eef2f7' : '#0b1220');
    }
    const btn = $('themeToggleBtn');
    if (btn) btn.textContent = state.theme === 'light' ? 'Dark' : 'Light';
  }

  function switchTab(tabName) {
    const isCalc = tabName !== 'reference';
    $('tabBtnCalc').classList.toggle('active', isCalc);
    $('tabBtnCalc').setAttribute('aria-selected', String(isCalc));
    $('tabBtnRef').classList.toggle('active', !isCalc);
    $('tabBtnRef').setAttribute('aria-selected', String(!isCalc));

    $('panelCalc').hidden = !isCalc;
    $('panelRef').hidden = isCalc;
    hideTooltip();
  }

  /* ==========================================================================
     DYNAMIC BUILDERS
     ========================================================================== */

  function buildWindSpeedPills() {
    const wrap = $('windSpeedPills');
    wrap.innerHTML = '';
    for (let s = 0; s <= 9; s += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wind-pill';
      btn.dataset.speed = String(s);
      btn.textContent = String(s);
      btn.addEventListener('click', () => {
        state.windSpeed = s;
        $('windSpeedInput').value = String(s);
        recalc();
      });
      wrap.appendChild(btn);
    }
  }

  function buildClubButtons() {
    const wrap = $('clubSelector');
    wrap.innerHTML = '';
    for (const club of DATA.CLUBS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'club-btn';
      btn.dataset.clubId = club.id;
      btn.innerHTML = `<span class="main-lbl">${CALC.esc(club.label)}</span><span class="sub-lbl" data-club-c="${CALC.esc(club.id)}">C ${CALC.fmtNum(club.defaultC, 2)}</span>`;
      btn.addEventListener('click', () => {
        state.clubId = club.id;
        // Reset backspin/cobra bounds cleanly when switching club
        const shot = CALC.getShotById(state.shotType);
        if (shot.woodsOnly && club.category !== 'wood') {
          state.shotType = 'normal';
          state.shotDistAdj = 0;
        } else {
          const bounds = CALC.getShotDistBounds(state.shotType, state.clubId);
          state.shotDistAdj = CALC.clamp(state.shotDistAdj, bounds.min, bounds.max);
          if (state.shotType === 'backspin') {
            state.shotDistAdj = bounds.defaultVal;
          }
        }
        recalc();
      });
      wrap.appendChild(btn);
    }
  }

  function buildShotButtons() {
    const wrap = $('shotSelector');
    wrap.innerHTML = '';
    for (const shot of DATA.SHOT_TYPES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shot-btn';
      btn.dataset.shotId = shot.id;
      const sub = shot.combo ? `${shot.combo}` : 'Standard';
      btn.innerHTML = `<span class="main-lbl">${CALC.esc(shot.label)}</span><span class="sub-lbl">${CALC.esc(sub)}</span>`;
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        state.shotType = shot.id;
        const bounds = CALC.getShotDistBounds(shot.id, state.clubId);
        state.shotDistAdj = bounds.defaultVal;
        recalc();
      });
      wrap.appendChild(btn);
    }
  }

  function buildTerrainButtons() {
    const wrap = $('terrainSelector');
    wrap.innerHTML = '';
    for (const t of DATA.TERRAIN_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.terrainId = t.id;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        state.terrainId = t.id;
        recalc();
      });
      wrap.appendChild(btn);
    }
  }

  function buildCustomCInputs() {
    const wrap = $('customCGrid');
    wrap.innerHTML = '';
    for (const club of DATA.CLUBS) {
      const field = document.createElement('div');
      field.className = 'field';
      const inputId = `customC_${club.id}`;
      field.innerHTML = `
        <label for="${CALC.esc(inputId)}">${CALC.esc(club.label)} (def ${CALC.fmtNum(club.defaultC, 2)})</label>
        <input type="text" id="${CALC.esc(inputId)}" inputmode="decimal" autocomplete="off" value="${CALC.fmtNum(CALC.getEffectiveC(club.id, state.customC), 2)}">
      `;
      wrap.appendChild(field);
      const inp = $(inputId);
      enableAutoSelect(inp);
      inp.addEventListener('input', () => {
        const val = CALC.parseNum(inp.value, NaN);
        if (Number.isFinite(val)) {
          state.customC[club.id] = CALC.clamp(val, DATA.PHYSICS_PARAMS.C_MIN, DATA.PHYSICS_PARAMS.C_MAX);
        } else {
          delete state.customC[club.id];
        }
        recalc();
      });
    }
  }

  function buildReferenceTables() {
    // 1. Angle table
    const angleBody = $('refAngleTable').querySelector('tbody');
    angleBody.innerHTML = '';
    for (const degStr of Object.keys(DATA.CHEAT_SHEET_ANGLES)) {
      const deg = Number(degStr);
      const row = DATA.CHEAT_SHEET_ANGLES[deg];
      const rad = (deg * Math.PI) / 180;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${deg}&deg;</td>
        <td>&times; ${row.dist.toFixed(1)}</td>
        <td>${Math.cos(rad).toFixed(3)}</td>
        <td>&times; ${row.side.toFixed(1)}</td>
        <td>${Math.sin(rad).toFixed(3)}</td>
      `;
      angleBody.appendChild(tr);
    }

    // 2. Club & special shots table
    const clubBody = $('refClubTable').querySelector('tbody');
    clubBody.innerHTML = '';
    for (const club of DATA.CLUBS) {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${CALC.esc(club.label)} (${CALC.esc(club.sublabel)})</td>
        <td>C = ${CALC.fmtNum(club.defaultC, 2)}</td>
        <td>Backspin: +${club.backspinMin} to +${club.backspinMax} yd</td>
        <td>Standard (1.00&times;)</td>
      `;
      clubBody.appendChild(tr);
    }
    for (const shot of DATA.SHOT_TYPES) {
      if (shot.id === 'normal' || shot.id === 'backspin') continue;
      const tr = document.createElement('tr');
      const rangeStr = `${shot.distMin > 0 ? '+' : ''}${shot.distMin} to ${shot.distMax > 0 ? '+' : ''}${shot.distMax} yd`;
      tr.innerHTML = `
        <td>${CALC.esc(shot.label)} (${CALC.esc(shot.combo)})</td>
        <td>${shot.woodsOnly ? 'Woods only' : 'By Club C'}</td>
        <td>${CALC.esc(rangeStr)}</td>
        <td>&times; ${shot.windMult.toFixed(2)}</td>
      `;
      clubBody.appendChild(tr);
    }

    // 3. Elevation table (5 pairs per row, 6 rows = 1..30)
    const elevBody = $('refElevTable').querySelector('tbody');
    elevBody.innerHTML = '';
    for (let r = 1; r <= 6; r += 1) {
      const tr = document.createElement('tr');
      let html = '';
      for (let c = 0; c < 5; c += 1) {
        const idx = r + c * 6;
        html += `<td>${idx}</td><td>${DATA.ELEVATION_TABLE[idx].toFixed(1)}</td>`;
      }
      tr.innerHTML = html;
      elevBody.appendChild(tr);
    }
  }

  /* ==========================================================================
     AIM GRID SVG VISUALIZATION
     ========================================================================== */

  function renderAimGridSVG(res) {
    const wrap = $('aimGridSvgWrap');
    if (!res.valid) {
      wrap.innerHTML = '';
      return;
    }

    const w = 320;
    const h = 76;
    const centerX = w / 2;
    const baselineY = 44;
    const maxCells = Math.max(5, Math.ceil(res.totalAimAbs + 1));
    const cellPx = Math.min(28, (w - 40) / (maxCells * 2));
    const halfSpan = Math.floor((w - 28) / (2 * cellPx));

    let gridLines = '';
    for (let i = -halfSpan; i <= halfSpan; i += 1) {
      const x = centerX + i * cellPx;
      const isCenter = i === 0;
      gridLines += `<line x1="${x.toFixed(1)}" y1="18" x2="${x.toFixed(1)}" y2="62" stroke="${isCenter ? '#94a3b8' : '#334155'}" stroke-width="${isCenter ? 1.5 : 1}" />`;
      if (i !== 0 && Math.abs(i) <= 6 && (halfSpan <= 6 || i % 2 === 0)) {
        gridLines += `<text x="${x.toFixed(1)}" y="73" fill="#94a3b8" font-size="9" text-anchor="middle">${Math.abs(i)}</text>`;
      }
    }

    const aimX = CALC.clamp(centerX + res.totalAimSigned * cellPx, 16, w - 16);
    const arrowHtml = Math.abs(res.totalAimSigned) > 0.05
      ? `<line x1="${centerX}" y1="${baselineY}" x2="${aimX.toFixed(1)}" y2="${baselineY}" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" />`
      : '';

    wrap.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Aim offset preview relative to pin">
        <rect x="10" y="18" width="${w - 20}" height="44" rx="6" fill="rgba(16,185,129,0.12)" stroke="#10b981" stroke-width="1" />
        ${gridLines}
        ${arrowHtml}
        <circle cx="${centerX}" cy="28" r="5" fill="#f59e0b" />
        <text x="${centerX}" y="13" fill="#f59e0b" font-size="9" font-weight="700" text-anchor="middle">PIN</text>
        <circle cx="${aimX.toFixed(1)}" cy="${baselineY}" r="6" fill="#10b981" stroke="#ffffff" stroke-width="1.5" />
      </svg>
    `;
  }

  /* ==========================================================================
     SYNC UI & RECALCULATE
     ========================================================================== */

  function syncControlsFromState() {
    $('holeDistanceInput').value = String(state.distance);
    $('elevationInput').value = String(state.elevation);
    $('windSpeedInput').value = String(state.windSpeed);
    $('windHeadingInput').value = String(Math.round(state.windHeadingDeg));
    $('ballSlopeInput').value = String(state.ballSlopePB);

    const elevVal = CALC.parseNum(state.elevation, 0);
    const signBtn = $('elevSignBtn');
    const isUp = elevVal > 0;
    signBtn.classList.toggle('is-up', isUp);
    signBtn.classList.toggle('is-down', !isUp);
    signBtn.textContent = isUp ? '+ Up' : '− Down';

    // Wind speed pills
    document.querySelectorAll('.wind-pill').forEach((btn) => {
      const s = Number(btn.dataset.speed);
      btn.classList.toggle('active', Math.abs(state.windSpeed - s) < 1e-6);
    });

    // Wind quick angle & direction buttons
    const headingInfo = CALC.decomposeHeading(state.windHeadingDeg);
    const activeAcute = state.mode === 'cheatsheet'
      ? CALC.getCheatSheetAngleFactors(headingInfo.acuteDeg).snappedAcute
      : Math.round(headingInfo.acuteDeg);

    document.querySelectorAll('#windAngleBtns .chip-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.acute) === activeAcute);
    });

    document.querySelectorAll('#windHeadTailBtns .chip-btn').forEach((btn) => {
      const ht = btn.dataset.ht;
      btn.classList.toggle('active', headingInfo.headTail === ht);
    });

    document.querySelectorAll('#windSideBtns .chip-btn').forEach((btn) => {
      const side = btn.dataset.side;
      btn.classList.toggle('active', headingInfo.windSide === side);
    });

    const htLabel = headingInfo.headTail === 'head' ? 'Headwind' : (headingInfo.headTail === 'tail' ? 'Tailwind' : 'Crosswind');
    const sideLabel = headingInfo.windSide === 'right' ? 'Wind →' : (headingInfo.windSide === 'left' ? '← Wind' : 'No Side');
    $('compassReadout').textContent = `${Math.round(activeAcute)}° · ${htLabel} · ${sideLabel}`;

    if (compassApi) {
      compassApi.render(state.windHeadingDeg, state.mode);
    }

    // Club buttons + C labels
    const activeClub = CALC.getClubById(state.clubId);
    document.querySelectorAll('#clubSelector .club-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.clubId === activeClub.id);
    });
    for (const club of DATA.CLUBS) {
      const span = document.querySelector(`[data-club-c="${club.id}"]`);
      if (span) {
        span.textContent = `C ${CALC.fmtNum(CALC.getEffectiveC(club.id, state.customC), 2)}`;
      }
    }

    // Shot buttons
    document.querySelectorAll('#shotSelector .shot-btn').forEach((btn) => {
      const shot = CALC.getShotById(btn.dataset.shotId);
      const disabled = shot.woodsOnly && activeClub.category !== 'wood';
      btn.disabled = disabled;
      btn.classList.toggle('active', shot.id === state.shotType && !disabled);
    });

    // Shot distance offset stepper
    const activeShot = CALC.getShotById(state.shotType);
    const adjWrap = $('shotAdjusterWrap');
    if (activeShot.adjustable) {
      adjWrap.hidden = false;
      const bounds = CALC.getShotDistBounds(activeShot.id, activeClub.id);
      $('shotAdjustLabel').textContent = `${activeShot.label} Distance Offset (yd)`;
      $('shotAdjustHint').textContent = `Range: ${bounds.min > 0 ? '+' : ''}${bounds.min} to ${bounds.max > 0 ? '+' : ''}${bounds.max} yd`;
      $('shotDistAdjInput').value = String(state.shotDistAdj);
    } else {
      adjWrap.hidden = true;
    }

    // Mode & Extended panel
    const isExt = state.mode === 'extended';
    $('modeCheatBtn').classList.toggle('active', !isExt);
    $('modeExtBtn').classList.toggle('active', isExt);
    $('extendedOptionsWrap').hidden = !isExt;
    $('exactHeadingWrap').hidden = !isExt;
    $('modeSummaryPill').textContent = isExt ? 'Extended Physics' : 'Cheat Sheet';

    document.querySelectorAll('#terrainSelector .chip-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.terrainId === state.terrainId);
    });

    $('asymWindCheck').checked = Boolean(state.asymmetricWind);
    $('hangTimeCheck').checked = Boolean(state.hangTimeWind);
    $('asymElevCheck').checked = Boolean(state.asymmetricElevation);

    const hasCustomC = Object.keys(state.customC || {}).length > 0;
    $('customCSummaryPill').textContent = hasCustomC ? 'Customized' : 'Default';
  }

  function renderResults(res) {
    const isExt = res.mode === 'extended';
    const modeBadge = $('activeModeBadge');
    modeBadge.textContent = isExt ? 'Extended Physics' : 'Cheat Sheet Mode';
    modeBadge.classList.toggle('is-extended', isExt);

    $('activeClubShotBadge').textContent = `${res.club.label} · ${res.shot.label}`;

    if (!res.valid) {
      $('resHitDistance').textContent = '—';
      $('resHitRounded').textContent = 'Check input';
      $('resAimOffset').textContent = '—';
      $('resAimDirection').textContent = '';
      $('resBreakdown').textContent = 'Enter a positive Hole Distance.';
      $('aimFormulaMini').textContent = '';
    } else {
      $('resHitDistance').textContent = `${CALC.fmtNum(res.hitDistance, 1)} yd`;
      $('resHitRounded').textContent = `≈ ${res.hitDistanceRounded} yd caliper`;

      const aimVal = CALC.fmtNum(res.totalAimAbs, 2);
      if (res.aimDirection === 'left') {
        $('resAimOffset').textContent = `← ${aimVal} PB`;
        $('resAimDirection').textContent = 'Aim LEFT (counter-wind)';
      } else if (res.aimDirection === 'right') {
        $('resAimOffset').textContent = `${aimVal} PB →`;
        $('resAimDirection').textContent = 'Aim RIGHT (counter-wind)';
      } else {
        $('resAimOffset').textContent = '0.00 PB';
        $('resAimDirection').textContent = 'Aim Straight (no side offset)';
      }

      const parts = res.breakdown.map((item) => {
        if (!item.signed) return `${CALC.fmtNum(item.value, 1)}`;
        const sign = item.value >= 0 ? '+' : '−';
        return `${sign} ${CALC.fmtNum(Math.abs(item.value), 1)} ${item.label}`;
      });
      $('resBreakdown').textContent = `${parts.join(' ')} = ${CALC.fmtNum(res.hitDistance, 1)} yd`;

      const windVal = CALC.parseNum(state.windSpeed, 0);
      const multParts = [
        CALC.fmtNum(windVal, 1),
        CALC.fmtNum(res.sideMult, 2),
        CALC.fmtNum(res.clubC, 2)
      ];
      if (res.shotWindMult !== 1) multParts.push(`${CALC.fmtNum(res.shotWindMult, 2)} shot`);
      if (res.hangTimeMult !== 1) multParts.push(`${CALC.fmtNum(res.hangTimeMult, 2)} elev`);
      $('aimFormulaMini').textContent = `${multParts.join(' × ')} = ${CALC.fmtNum(res.windAimMag, 2)} PB`;
    }

    renderAimGridSVG(res);

    const warnBox = $('warningsBox');
    if (res.warnings && res.warnings.length > 0) {
      warnBox.hidden = false;
      warnBox.innerHTML = res.warnings
        .map((w) => `<div class="warning-item ${CALC.esc(w.level)}">${CALC.esc(w.text)}</div>`)
        .join('');
    } else {
      warnBox.hidden = true;
      warnBox.innerHTML = '';
    }
  }

  function recalc() {
    syncControlsFromState();
    const res = CALC.calculateShot(state);
    renderResults(res);
    saveState();
  }

  /* ==========================================================================
     TOOLTIPS (Touch-friendly viewport-clamped popover)
     ========================================================================== */

  function hideTooltip() {
    const pop = $('tooltipPopover');
    if (pop) pop.hidden = true;
    activeTooltipBtn = null;
  }

  function showTooltip(btn) {
    const text = btn.getAttribute('data-tooltip');
    const pop = $('tooltipPopover');
    if (!text || !pop) return;

    if (activeTooltipBtn === btn && !pop.hidden) {
      hideTooltip();
      return;
    }

    pop.textContent = text;
    pop.hidden = false;
    activeTooltipBtn = btn;

    const btnRect = btn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const margin = 12;

    let left = btnRect.left + btnRect.width / 2 - popRect.width / 2;
    left = CALC.clamp(left, margin, window.innerWidth - popRect.width - margin);

    let top = btnRect.bottom + 8;
    if (top + popRect.height > window.innerHeight - margin) {
      top = Math.max(margin, btnRect.top - popRect.height - 8);
    }

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  /* ==========================================================================
     EVENT BINDINGS
     ========================================================================== */

  function bindEvents() {
    $('tabBtnCalc').addEventListener('click', () => switchTab('calculator'));
    $('tabBtnRef').addEventListener('click', () => switchTab('reference'));

    $('themeToggleBtn').addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      saveState();
    });

    $('holeDistanceInput').addEventListener('input', (e) => {
      state.distance = e.target.value;
      const res = CALC.calculateShot(state);
      renderResults(res);
      saveState();
    });

    $('elevationInput').addEventListener('input', (e) => {
      state.elevation = e.target.value;
      const elevVal = CALC.parseNum(state.elevation, 0);
      const signBtn = $('elevSignBtn');
      const isUp = elevVal > 0;
      signBtn.classList.toggle('is-up', isUp);
      signBtn.classList.toggle('is-down', !isUp);
      signBtn.textContent = isUp ? '+ Up' : '− Down';
      const res = CALC.calculateShot(state);
      renderResults(res);
      saveState();
    });

    $('elevSignBtn').addEventListener('click', () => {
      const current = CALC.parseNum(state.elevation, 0);
      state.elevation = current === 0 ? -1 : -current;
      recalc();
    });

    $('windSpeedInput').addEventListener('input', (e) => {
      state.windSpeed = Math.max(0, CALC.parseNum(e.target.value, 0));
      document.querySelectorAll('.wind-pill').forEach((btn) => {
        btn.classList.toggle('active', Math.abs(state.windSpeed - Number(btn.dataset.speed)) < 1e-6);
      });
      const res = CALC.calculateShot(state);
      renderResults(res);
      saveState();
    });

    $('windHeadingInput').addEventListener('input', (e) => {
      const parsed = CALC.parseNum(e.target.value, NaN);
      if (Number.isFinite(parsed)) {
        state.windHeadingDeg = CALC.normalizeHeading(parsed);
        if (compassApi) compassApi.render(state.windHeadingDeg, state.mode);
        const res = CALC.calculateShot(state);
        renderResults(res);
        saveState();
      }
    });

    // Quick wind buttons
    document.querySelectorAll('#windAngleBtns .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const info = CALC.decomposeHeading(state.windHeadingDeg);
        const acute = Number(btn.dataset.acute);
        state.windHeadingDeg = CALC.headingFromParts(acute, info.headTail, info.windSide);
        recalc();
      });
    });

    document.querySelectorAll('#windHeadTailBtns .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const info = CALC.decomposeHeading(state.windHeadingDeg);
        const acute = info.acuteDeg === 90 ? 60 : info.acuteDeg;
        state.windHeadingDeg = CALC.headingFromParts(acute, btn.dataset.ht, info.windSide);
        recalc();
      });
    });

    document.querySelectorAll('#windSideBtns .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const info = CALC.decomposeHeading(state.windHeadingDeg);
        const acute = info.acuteDeg === 0 ? 45 : info.acuteDeg;
        state.windHeadingDeg = CALC.headingFromParts(acute, info.headTail, btn.dataset.side);
        recalc();
      });
    });

    // Generic steppers (hole distance, ball slope)
    document.querySelectorAll('.step-btn[data-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.target;
        const step = Number(btn.dataset.step);
        const inp = $(targetId);
        const cur = CALC.parseNum(inp.value, 0);
        const next = Math.round((cur + step) * 100) / 100;
        if (targetId === 'holeDistanceInput') {
          state.distance = Math.max(1, next);
        } else if (targetId === 'ballSlopeInput') {
          state.ballSlopePB = next;
        }
        recalc();
      });
    });

    // Shot distance offset stepper & input
    $('shotDistMinusBtn').addEventListener('click', () => {
      const bounds = CALC.getShotDistBounds(state.shotType, state.clubId);
      state.shotDistAdj = CALC.clamp(
        Math.round((CALC.parseNum(state.shotDistAdj, bounds.defaultVal) - bounds.step) * 10) / 10,
        bounds.min,
        bounds.max
      );
      recalc();
    });

    $('shotDistPlusBtn').addEventListener('click', () => {
      const bounds = CALC.getShotDistBounds(state.shotType, state.clubId);
      state.shotDistAdj = CALC.clamp(
        Math.round((CALC.parseNum(state.shotDistAdj, bounds.defaultVal) + bounds.step) * 10) / 10,
        bounds.min,
        bounds.max
      );
      recalc();
    });

    $('shotDistAdjInput').addEventListener('input', (e) => {
      const val = CALC.parseNum(e.target.value, NaN);
      if (Number.isFinite(val)) {
        const bounds = CALC.getShotDistBounds(state.shotType, state.clubId);
        state.shotDistAdj = CALC.clamp(val, bounds.min, bounds.max);
        const res = CALC.calculateShot(state);
        renderResults(res);
        saveState();
      }
    });

    // Mode toggle & extended options
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        if (state.mode === 'cheatsheet') {
          state.windHeadingDeg = CALC.snapHeadingToCheatSheet(state.windHeadingDeg);
        }
        recalc();
      });
    });

    $('asymWindCheck').addEventListener('change', (e) => {
      state.asymmetricWind = e.target.checked;
      recalc();
    });
    $('hangTimeCheck').addEventListener('change', (e) => {
      state.hangTimeWind = e.target.checked;
      recalc();
    });
    $('asymElevCheck').addEventListener('change', (e) => {
      state.asymmetricElevation = e.target.checked;
      recalc();
    });
    $('ballSlopeInput').addEventListener('input', (e) => {
      state.ballSlopePB = CALC.parseNum(e.target.value, 0);
      const res = CALC.calculateShot(state);
      renderResults(res);
      saveState();
    });

    // Reset Custom C
    $('resetCBtn').addEventListener('click', () => {
      state.customC = {};
      for (const club of DATA.CLUBS) {
        const inp = $(`customC_${club.id}`);
        if (inp) inp.value = CALC.fmtNum(club.defaultC, 2);
      }
      recalc();
    });

    // Reset Shot & Load Example
    $('resetShotBtn').addEventListener('click', () => {
      state.distance = 200;
      state.elevation = 0;
      state.windSpeed = 0;
      state.windHeadingDeg = 0;
      state.clubId = '1W';
      state.shotType = 'normal';
      state.shotDistAdj = 0;
      state.terrainId = 'fairway';
      state.ballSlopePB = 0;
      recalc();
    });

    const applyExample = () => {
      Object.assign(state, DATA.EXAMPLE_SHOT);
      switchTab('calculator');
      recalc();
    };
    $('loadExampleBtn').addEventListener('click', applyExample);
    $('refLoadExampleBtn').addEventListener('click', applyExample);

    // Touch-friendly tooltip delegation
    document.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.help-btn');
      if (btn) {
        ev.stopPropagation();
        showTooltip(btn);
        return;
      }
      if (!ev.target.closest('#tooltipPopover')) {
        hideTooltip();
      }
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') hideTooltip();
    });
  }

  function init() {
    loadState();
    applyTheme(state.theme);
    buildWindSpeedPills();
    buildClubButtons();
    buildShotButtons();
    buildTerrainButtons();
    buildCustomCInputs();
    buildReferenceTables();

    compassApi = COMPASS.createCompass($('windCompassContainer'), (nextHeading) => {
      state.windHeadingDeg = nextHeading;
      recalc();
    });

    [
      'holeDistanceInput',
      'elevationInput',
      'windSpeedInput',
      'windHeadingInput',
      'shotDistAdjInput',
      'ballSlopeInput'
    ].forEach((id) => enableAutoSelect($(id)));

    bindEvents();
    recalc();
  }

  root.PANGYA_UI = { init };
})(typeof window !== 'undefined' ? window : globalThis);
