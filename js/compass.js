/**
 * PangyaXlab Shot Calculator - Interactive 360-degree Wind Compass
 * Renders an inline touch-friendly SVG wind dial and emits heading changes.
 */
(function (root) {
  'use strict';

  const DATA = root.PANGYA_DATA;
  const CALC = root.PANGYA_CALC;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const CX = 110;
  const CY = 110;
  const OUTER_R = 84;
  const INNER_R = 64;

  function createEl(tag, attrs, text) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      el.setAttribute(k, String(v));
    }
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function polarToXY(deg, radius) {
    // 0 deg = top (Tailwind blowing toward pin), clockwise
    const rad = ((deg - 90) * Math.PI) / 180;
    return {
      x: CX + radius * Math.cos(rad),
      y: CY + radius * Math.sin(rad)
    };
  }

  function createCompass(container, onHeadingChange) {
    let currentHeading = 0;
    let currentMode = 'cheatsheet';
    let isDragging = false;

    const svg = createEl('svg', {
      viewBox: '0 0 220 220',
      class: 'wind-compass-svg',
      role: 'slider',
      tabindex: '0',
      'aria-label': 'Wind direction compass in degrees',
      'aria-valuemin': '0',
      'aria-valuemax': '359',
      'aria-valuenow': '0'
    });

    // Outer dial ring & inner ring
    svg.appendChild(createEl('circle', {
      cx: CX, cy: CY, r: OUTER_R,
      class: 'compass-ring-outer'
    }));
    svg.appendChild(createEl('circle', {
      cx: CX, cy: CY, r: INNER_R,
      class: 'compass-ring-inner'
    }));

    // Crosshairs (0/180 and 90/270)
    svg.appendChild(createEl('line', {
      x1: CX, y1: CY - OUTER_R, x2: CX, y2: CY + OUTER_R,
      class: 'compass-axis'
    }));
    svg.appendChild(createEl('line', {
      x1: CX - OUTER_R, y1: CY, x2: CX + OUTER_R, y2: CY,
      class: 'compass-axis'
    }));

    // Tick marks for Cheat Sheet headings
    for (const deg of DATA.CHEAT_SHEET_HEADINGS) {
      const isCardinal = deg % 90 === 0;
      const p1 = polarToXY(deg, isCardinal ? OUTER_R - 8 : OUTER_R - 5);
      const p2 = polarToXY(deg, OUTER_R);
      svg.appendChild(createEl('line', {
        x1: p1.x.toFixed(1),
        y1: p1.y.toFixed(1),
        x2: p2.x.toFixed(1),
        y2: p2.y.toFixed(1),
        class: isCardinal ? 'compass-tick-major' : 'compass-tick-minor'
      }));
    }

    // Cardinal labels
    const labels = [
      { deg: 0, text: 'TAIL ↑', r: OUTER_R + 14 },
      { deg: 90, text: 'WIND →', r: OUTER_R + 16 },
      { deg: 180, text: 'HEAD ↓', r: OUTER_R + 15 },
      { deg: 270, text: '← WIND', r: OUTER_R + 16 }
    ];
    for (const lbl of labels) {
      const pos = polarToXY(lbl.deg, lbl.r);
      svg.appendChild(createEl('text', {
        x: pos.x.toFixed(1),
        y: (pos.y + 3.5).toFixed(1),
        class: 'compass-label'
      }, lbl.text));
    }

    // Aim counter-wind indicator arc/dot (opposite side horizontally)
    const aimMarker = createEl('circle', {
      cx: CX, cy: CY, r: 5.5,
      class: 'compass-aim-marker'
    });
    svg.appendChild(aimMarker);

    // Wind arrow group rotated around center
    const arrowGroup = createEl('g', { class: 'compass-arrow-group' });
    arrowGroup.appendChild(createEl('line', {
      x1: CX, y1: CY + 16, x2: CX, y2: CY - (OUTER_R - 14),
      class: 'compass-arrow-shaft'
    }));
    arrowGroup.appendChild(createEl('polygon', {
      points: `${CX},${CY - (OUTER_R - 4)} ${CX - 9},${CY - (OUTER_R - 22)} ${CX + 9},${CY - (OUTER_R - 22)}`,
      class: 'compass-arrow-head'
    }));
    arrowGroup.appendChild(createEl('circle', {
      cx: CX, cy: CY, r: 10,
      class: 'compass-hub'
    }));
    svg.appendChild(arrowGroup);

    // Angle readout inside hub
    const hubText = createEl('text', {
      x: CX, y: CY + 3.5,
      class: 'compass-hub-text'
    }, '0°');
    svg.appendChild(hubText);

    container.innerHTML = '';
    container.appendChild(svg);

    function render(headingDeg, mode) {
      currentMode = mode || currentMode;
      currentHeading = currentMode === 'cheatsheet'
        ? CALC.snapHeadingToCheatSheet(headingDeg)
        : Math.round(CALC.normalizeHeading(headingDeg));

      arrowGroup.setAttribute('transform', `rotate(${currentHeading} ${CX} ${CY})`);

      const info = CALC.decomposeHeading(currentHeading);
      hubText.textContent = `${Math.round(info.acuteDeg)}°`;
      svg.setAttribute('aria-valuenow', String(Math.round(currentHeading)));

      // Position aim marker on the counter-wind side horizontally
      if (info.aimSign === 0) {
        aimMarker.style.opacity = '0';
      } else {
        aimMarker.style.opacity = '1';
        const aimAngle = info.aimSign < 0 ? 270 : 90;
        const aimPos = polarToXY(aimAngle, INNER_R - 8);
        aimMarker.setAttribute('cx', aimPos.x.toFixed(1));
        aimMarker.setAttribute('cy', aimPos.y.toFixed(1));
      }
    }

    function headingFromPointer(ev) {
      const rect = svg.getBoundingClientRect();
      const scaleX = 220 / rect.width;
      const scaleY = 220 / rect.height;
      const px = (ev.clientX - rect.left) * scaleX;
      const py = (ev.clientY - rect.top) * scaleY;
      const dx = px - CX;
      const dy = py - CY;
      // 0 deg at top (negative Y), increasing clockwise
      const rawDeg = (Math.atan2(dx, -dy) * 180) / Math.PI;
      const norm = CALC.normalizeHeading(rawDeg);
      return currentMode === 'cheatsheet'
        ? CALC.snapHeadingToCheatSheet(norm)
        : Math.round(norm);
    }

    function emitFromEvent(ev) {
      const next = headingFromPointer(ev);
      if (next !== currentHeading) {
        render(next, currentMode);
        if (typeof onHeadingChange === 'function') {
          onHeadingChange(next);
        }
      }
    }

    svg.addEventListener('pointerdown', (ev) => {
      isDragging = true;
      if (svg.setPointerCapture) {
        try { svg.setPointerCapture(ev.pointerId); } catch (_) { /* ignore */ }
      }
      emitFromEvent(ev);
    });

    svg.addEventListener('pointermove', (ev) => {
      if (!isDragging) return;
      emitFromEvent(ev);
    });

    svg.addEventListener('pointerup', () => { isDragging = false; });
    svg.addEventListener('pointercancel', () => { isDragging = false; });

    svg.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      ev.preventDefault();
      if (currentMode === 'cheatsheet') {
        const list = DATA.CHEAT_SHEET_HEADINGS;
        const idx = list.indexOf(CALC.snapHeadingToCheatSheet(currentHeading));
        const delta = ev.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = (idx + delta + list.length) % list.length;
        const next = list[nextIdx];
        render(next, currentMode);
        if (typeof onHeadingChange === 'function') onHeadingChange(next);
      } else {
        const step = ev.shiftKey ? 15 : 5;
        const delta = ev.key === 'ArrowRight' ? step : -step;
        const next = CALC.normalizeHeading(currentHeading + delta);
        render(next, currentMode);
        if (typeof onHeadingChange === 'function') onHeadingChange(next);
      }
    });

    return { render };
  }

  root.PANGYA_COMPASS = { createCompass };
})(typeof window !== 'undefined' ? window : globalThis);
