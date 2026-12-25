/**
 * PangyaXlab Shot Calculator - Horizontal 0-90 deg Angle Spin Wheel
 * Smooth touch/pointer dial with momentum flicking, 1-degree ticks, and 15-degree milestones.
 */
(function (root) {
  'use strict';

  /* ==========================================================================
     TUNABLE PARAMETERS - Adjust ruler spacing and momentum feel here
     ========================================================================== */
  const MIN_DEG = 0;
  const MAX_DEG = 90;
  const PX_PER_DEG = 10;
  const FRICTION = 0.91;
  const MIN_VELOCITY = 0.08;
  const FALLBACK_TRACK_WIDTH = 280;

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function createAngleWheel(container, onAcuteChange) {
    let currentDeg = 0;
    let lastEmitted = -1;
    let isDragging = false;
    let lastPointerX = 0;
    let lastTime = 0;
    let velocityDegPerFrame = 0;
    let rafId = null;

    // Step 1: Build wheel track, center needle, fade edges, and 0..90 deg tick strip
    const track = document.createElement('div');
    track.className = 'angle-wheel-track';
    track.setAttribute('role', 'slider');
    track.setAttribute('tabindex', '0');
    track.setAttribute('aria-label', 'Wind angle wheel from 0 to 90 degrees');
    track.setAttribute('aria-valuemin', String(MIN_DEG));
    track.setAttribute('aria-valuemax', String(MAX_DEG));
    track.setAttribute('aria-valuenow', '0');

    const strip = document.createElement('div');
    strip.className = 'angle-wheel-strip';
    strip.style.width = `${MAX_DEG * PX_PER_DEG}px`;

    for (let deg = MIN_DEG; deg <= MAX_DEG; deg += 1) {
      const tick = document.createElement('div');
      const isMajor = deg % 15 === 0;
      const isMid = !isMajor && deg % 5 === 0;

      tick.className = isMajor
        ? 'angle-tick angle-tick-major'
        : (isMid ? 'angle-tick angle-tick-mid' : 'angle-tick');
      tick.style.left = `${deg * PX_PER_DEG}px`;

      if (isMajor) {
        const lbl = document.createElement('span');
        lbl.className = 'angle-tick-label';
        lbl.textContent = `${deg}°`;
        tick.appendChild(lbl);
      }
      strip.appendChild(tick);
    }

    const needle = document.createElement('div');
    needle.className = 'angle-wheel-needle';

    track.appendChild(strip);
    track.appendChild(needle);

    container.innerHTML = '';
    container.appendChild(track);

    function getTrackCenter() {
      const w = track.clientWidth || FALLBACK_TRACK_WIDTH;
      return w / 2;
    }

    function applyTransform() {
      const center = getTrackCenter();
      const offsetX = center - currentDeg * PX_PER_DEG;
      strip.style.transform = `translate3d(${offsetX.toFixed(2)}px, 0, 0)`;
      const rounded = Math.round(currentDeg);
      track.setAttribute('aria-valuenow', String(rounded));
    }

    function stopMomentum() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function emitIfChanged(degVal) {
      const rounded = clamp(Math.round(degVal), MIN_DEG, MAX_DEG);
      if (rounded !== lastEmitted) {
        lastEmitted = rounded;
        if (typeof onAcuteChange === 'function') {
          onAcuteChange(rounded);
        }
      }
    }

    function render(acuteDeg) {
      if (isDragging) return;
      stopMomentum();
      const clamped = clamp(Number.isFinite(acuteDeg) ? acuteDeg : 0, MIN_DEG, MAX_DEG);
      currentDeg = clamped;
      lastEmitted = Math.round(clamped);
      applyTransform();
    }

    // Step 2: Momentum glide after pointer flick
    function runMomentum() {
      if (Math.abs(velocityDegPerFrame) < MIN_VELOCITY) {
        // Snap cleanly to the nearest whole degree
        currentDeg = clamp(Math.round(currentDeg), MIN_DEG, MAX_DEG);
        applyTransform();
        emitIfChanged(currentDeg);
        rafId = null;
        return;
      }

      currentDeg += velocityDegPerFrame;
      if (currentDeg <= MIN_DEG) {
        currentDeg = MIN_DEG;
        velocityDegPerFrame = 0;
      } else if (currentDeg >= MAX_DEG) {
        currentDeg = MAX_DEG;
        velocityDegPerFrame = 0;
      } else {
        velocityDegPerFrame *= FRICTION;
      }

      applyTransform();
      emitIfChanged(currentDeg);
      rafId = requestAnimationFrame(runMomentum);
    }

    // Step 3: Pointer dragging (touch, S Pen, mouse)
    track.addEventListener('pointerdown', (ev) => {
      stopMomentum();
      isDragging = true;
      lastPointerX = ev.clientX;
      lastTime = performance.now();
      velocityDegPerFrame = 0;
      track.classList.add('is-dragging');
      if (track.setPointerCapture) {
        try { track.setPointerCapture(ev.pointerId); } catch (_) { /* ignore */ }
      }
    });

    track.addEventListener('pointermove', (ev) => {
      if (!isDragging) return;
      const now = performance.now();
      const dx = ev.clientX - lastPointerX;
      const dt = Math.max(8, now - lastTime);

      // Drag left increases angle (0 -> 90), drag right decreases angle (90 -> 0)
      const deltaDeg = -dx / PX_PER_DEG;
      currentDeg = clamp(currentDeg + deltaDeg, MIN_DEG, MAX_DEG);
      velocityDegPerFrame = (deltaDeg / dt) * 16.67;

      lastPointerX = ev.clientX;
      lastTime = now;

      applyTransform();
      emitIfChanged(currentDeg);
    });

    function endDrag() {
      if (!isDragging) return;
      isDragging = false;
      track.classList.remove('is-dragging');
      if (Math.abs(velocityDegPerFrame) >= MIN_VELOCITY) {
        rafId = requestAnimationFrame(runMomentum);
      } else {
        currentDeg = clamp(Math.round(currentDeg), MIN_DEG, MAX_DEG);
        applyTransform();
        emitIfChanged(currentDeg);
      }
    }

    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);

    // Step 4: Mouse wheel & keyboard fine-tuning
    track.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      stopMomentum();
      const step = (ev.deltaY > 0 || ev.deltaX > 0) ? 1 : -1;
      currentDeg = clamp(Math.round(currentDeg) + step, MIN_DEG, MAX_DEG);
      applyTransform();
      emitIfChanged(currentDeg);
    }, { passive: false });

    track.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      ev.preventDefault();
      stopMomentum();
      const step = ev.shiftKey ? 5 : 1;
      const delta = ev.key === 'ArrowRight' ? step : -step;
      currentDeg = clamp(Math.round(currentDeg) + delta, MIN_DEG, MAX_DEG);
      applyTransform();
      emitIfChanged(currentDeg);
    });

    // Keep active degree centered when rotating tablet or resizing split-screen
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => applyTransform());
      ro.observe(track);
    } else {
      window.addEventListener('resize', applyTransform);
    }

    applyTransform();

    return { render };
  }

  root.PANGYA_WHEEL = { createAngleWheel };
})(typeof window !== 'undefined' ? window : globalThis);
