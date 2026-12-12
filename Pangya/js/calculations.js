/**
 * PangyaXlab Shot Calculator - Pure Calculation Engine
 * Supports both exact Cheat Sheet formulas and optional Extended Physics.
 */
(function (root) {
  'use strict';

  const DATA = root.PANGYA_DATA || (typeof require === 'function' ? require('./data.js') : null);

  /* ==========================================================================
     UTILITY FUNCTIONS
     ========================================================================== */

  /**
   * Parse numeric input handling commas, periods, whitespace, and Unicode minus.
   */
  function parseNum(val, fallback) {
    if (typeof val === 'number') {
      return Number.isFinite(val) ? val : fallback;
    }
    if (val === null || val === undefined) return fallback;
    const cleaned = String(val)
      .trim()
      .replace(/\u2212/g, '-') // Unicode minus -> ASCII hyphen
      .replace(/,/g, '.')
      .replace(/\s+/g, '');
    if (cleaned === '' || cleaned === '-' || cleaned === '+' || cleaned === '.') {
      return fallback;
    }
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  /**
   * Format a number cleanly without "-0.0" artifacts.
   */
  function fmtNum(val, decimals) {
    const d = typeof decimals === 'number' ? decimals : 2;
    if (!Number.isFinite(val)) return '—';
    const rounded = Number(val.toFixed(d));
    const safe = Object.is(rounded, -0) || Math.abs(rounded) < Math.pow(10, -(d + 2)) ? 0 : rounded;
    return safe.toFixed(d);
  }

  /**
   * Escape HTML special characters before inserting text via innerHTML.
   */
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function normalizeHeading(deg) {
    if (!Number.isFinite(deg)) return 0;
    const mod = ((deg % 360) + 360) % 360;
    return Math.abs(mod - 360) < 1e-9 ? 0 : mod;
  }

  /* ==========================================================================
     LOOKUP HELPERS
     ========================================================================== */

  function getClubById(clubId) {
    return DATA.CLUBS.find((c) => c.id === clubId) || DATA.CLUBS[0];
  }

  function getShotById(shotId) {
    return DATA.SHOT_TYPES.find((s) => s.id === shotId) || DATA.SHOT_TYPES[0];
  }

  function getTerrainById(terrainId) {
    return DATA.TERRAIN_OPTIONS.find((t) => t.id === terrainId) || DATA.TERRAIN_OPTIONS[0];
  }

  function getEffectiveC(clubId, customCMap) {
    const club = getClubById(clubId);
    if (customCMap && Object.prototype.hasOwnProperty.call(customCMap, club.id)) {
      const customVal = parseNum(customCMap[club.id], NaN);
      if (Number.isFinite(customVal)) {
        return clamp(customVal, DATA.PHYSICS_PARAMS.C_MIN, DATA.PHYSICS_PARAMS.C_MAX);
      }
    }
    return club.defaultC;
  }

  function getShotDistBounds(shotTypeId, clubId) {
    const club = getClubById(clubId);
    const shot = getShotById(shotTypeId);
    if (shot.id === 'backspin') {
      return {
        defaultVal: club.backspinDefault,
        min: club.backspinMin,
        max: club.backspinMax,
        step: club.backspinStep
      };
    }
    return {
      defaultVal: shot.distDefault ?? 0,
      min: shot.distMin,
      max: shot.distMax,
      step: shot.distStep
    };
  }

  /* ==========================================================================
     WIND GEOMETRY (0 deg = pure Tailwind, 180 deg = pure Headwind,
     90 deg = crosswind blowing right -> aim left)
     ========================================================================== */

  function decomposeHeading(headingDeg) {
    const h = normalizeHeading(headingDeg);
    const rad = (h * Math.PI) / 180;
    const cosH = Math.cos(rad); // +1 at 0 (tail), -1 at 180 (head)
    const sinH = Math.sin(rad); // +1 at 90 (blowing right), -1 at 270 (blowing left)

    const eps = 1e-6;
    let headTail = 'cross';
    let distSign = 0; // -1 subtracts power (tailwind), +1 adds power (headwind)
    if (cosH > eps) {
      headTail = 'tail';
      distSign = -1;
    } else if (cosH < -eps) {
      headTail = 'head';
      distSign = 1;
    }

    let windSide = 'none';
    let aimSign = 0; // -1 aim left, +1 aim right (always counter-wind)
    if (sinH > eps) {
      windSide = 'right';
      aimSign = -1;
    } else if (sinH < -eps) {
      windSide = 'left';
      aimSign = 1;
    }

    // Acute angle 0..90 deg where 0 = pure head/tail and 90 = pure crosswind
    const acuteRad = Math.atan2(Math.abs(sinH), Math.abs(cosH));
    const acuteDeg = Math.round((acuteRad * 180) / Math.PI * 100) / 100;

    return {
      headingDeg: Math.round(h * 100) / 100,
      acuteDeg,
      headTail,
      distSign,
      windSide,
      aimSign,
      cosAbs: Math.abs(cosH),
      sinAbs: Math.abs(sinH)
    };
  }

  function snapHeadingToCheatSheet(headingDeg) {
    const h = normalizeHeading(headingDeg);
    let best = DATA.CHEAT_SHEET_HEADINGS[0];
    let bestDiff = 360;
    for (const candidate of DATA.CHEAT_SHEET_HEADINGS) {
      let diff = Math.abs(h - candidate);
      if (diff > 180) diff = 360 - diff;
      if (diff < bestDiff) {
        bestDiff = diff;
        best = candidate;
      }
    }
    return best;
  }

  /**
   * Reconstruct 0..359 deg heading from acute angle (0..90), head/tail, and wind side.
   */
  function headingFromParts(acuteDeg, headTail, windSide) {
    const a = clamp(parseNum(acuteDeg, 0), 0, 90);
    if (a === 0) {
      return headTail === 'head' ? 180 : 0;
    }
    if (a === 90) {
      return windSide === 'left' ? 270 : 90;
    }
    const isTail = headTail !== 'head';
    const isRight = windSide !== 'left';
    if (isTail && isRight) return a;
    if (!isTail && isRight) return 180 - a;
    if (!isTail && !isRight) return 180 + a;
    return 360 - a;
  }

  /* ==========================================================================
     ELEVATION & ANGLE MULTIPLIERS
     ========================================================================== */

  function getElevationAdjustment(elevation, club, mode, opts) {
    const absElev = Math.abs(elevation);
    const sign = elevation >= 0 ? 1 : -1;

    // Step 1: Extended asymmetric elevation if enabled
    if (mode === 'extended' && opts && opts.asymmetricElevation) {
      const isWood = club.category === 'wood';
      const factor = sign >= 0
        ? (isWood ? DATA.PHYSICS_PARAMS.UPHILL_WOOD_FACTOR : DATA.PHYSICS_PARAMS.UPHILL_IRON_FACTOR)
        : (isWood ? DATA.PHYSICS_PARAMS.DOWNHILL_WOOD_FACTOR : DATA.PHYSICS_PARAMS.DOWNHILL_IRON_FACTOR);
      return {
        adj: elevation * factor,
        extrapolated: absElev > 30,
        method: 'asymmetric'
      };
    }

    // Step 2: Cheat Sheet table (0..30 exact, interpolated for decimals, 0.75x above 30)
    if (absElev === 0) {
      return { adj: 0, extrapolated: false, method: 'table' };
    }
    if (absElev > 30) {
      return {
        adj: sign * absElev * DATA.PHYSICS_PARAMS.EXTRAPOLATION_FACTOR,
        extrapolated: true,
        method: 'extrapolated'
      };
    }

    const lowIdx = Math.floor(absElev);
    const highIdx = Math.ceil(absElev);
    const lowVal = DATA.ELEVATION_TABLE[lowIdx];
    const highVal = DATA.ELEVATION_TABLE[highIdx];
    const frac = absElev - lowIdx;
    const mag = lowVal + (highVal - lowVal) * frac;

    return {
      adj: sign * mag,
      extrapolated: false,
      method: frac === 0 ? 'table' : 'interpolated'
    };
  }

  function getCheatSheetAngleFactors(acuteDeg) {
    // Snap acuteDeg to nearest key in CHEAT_SHEET_ANGLES (0, 30, 45, 60, 90)
    const keys = Object.keys(DATA.CHEAT_SHEET_ANGLES).map(Number);
    let closest = keys[0];
    let minDiff = 999;
    for (const k of keys) {
      const diff = Math.abs(acuteDeg - k);
      if (diff < minDiff) {
        minDiff = diff;
        closest = k;
      }
    }
    return {
      snappedAcute: closest,
      distMult: DATA.CHEAT_SHEET_ANGLES[closest].dist,
      sideMult: DATA.CHEAT_SHEET_ANGLES[closest].side
    };
  }

  /* ==========================================================================
     MAIN SHOT CALCULATION
     ========================================================================== */

  function calculateShot(rawInput) {
    const input = rawInput || {};
    const mode = input.mode === 'extended' ? 'extended' : 'cheatsheet';
    const club = getClubById(input.clubId);
    const shot = getShotById(input.shotType);
    const terrain = getTerrainById(input.terrainId);

    const baseDistance = parseNum(input.distance, NaN);
    const elevation = parseNum(input.elevation, 0);
    const windSpeed = Math.max(0, parseNum(input.windSpeed, 0));
    const rawHeading = parseNum(input.windHeadingDeg, 0);
    const headingDeg = mode === 'cheatsheet'
      ? snapHeadingToCheatSheet(rawHeading)
      : normalizeHeading(rawHeading);

    const warnings = [];
    if (!Number.isFinite(baseDistance) || baseDistance <= 0) {
      return {
        valid: false,
        mode,
        club,
        shot,
        warnings: [{ level: 'error', text: 'Enter a valid Hole Distance greater than 0 yd.' }]
      };
    }

    // Enforce woods-only rule for Cobra
    let activeShot = shot;
    if (shot.woodsOnly && club.category !== 'wood') {
      activeShot = getShotById('normal');
      warnings.push({
        level: 'warn',
        text: 'Cobra is Woods-only (1W–3W). Switched to Normal shot for Irons.'
      });
    }

    // Step 1: Elevation distance adjustment (+ uphill adds yards, - downhill subtracts)
    const elevResult = getElevationAdjustment(elevation, club, mode, {
      asymmetricElevation: Boolean(input.asymmetricElevation)
    });
    const elevAdj = elevResult.adj;
    if (elevResult.extrapolated) {
      warnings.push({
        level: 'info',
        text: `Elevation exceeds 30: extrapolated using ${DATA.PHYSICS_PARAMS.EXTRAPOLATION_FACTOR} × elevation.`
      });
    }

    // Step 2: Decompose wind vector & select multipliers
    const headingInfo = decomposeHeading(headingDeg);
    let distMult = 0;
    let sideMult = 0;
    let snappedAcute = headingInfo.acuteDeg;

    if (mode === 'cheatsheet') {
      const csFactors = getCheatSheetAngleFactors(headingInfo.acuteDeg);
      distMult = csFactors.distMult;
      sideMult = csFactors.sideMult;
      snappedAcute = csFactors.snappedAcute;
    } else {
      distMult = headingInfo.cosAbs;
      sideMult = headingInfo.sinAbs;
    }

    // Asymmetric headwind/tailwind distance multiplier in Extended mode
    let headTailPhysicsMult = 1.0;
    if (mode === 'extended' && input.asymmetricWind) {
      if (headingInfo.headTail === 'head') {
        headTailPhysicsMult = DATA.PHYSICS_PARAMS.HEADWIND_MULT;
      } else if (headingInfo.headTail === 'tail') {
        headTailPhysicsMult = DATA.PHYSICS_PARAMS.TAILWIND_MULT;
      }
    }

    const windDistAdj = headingInfo.distSign * windSpeed * distMult * headTailPhysicsMult;

    // Step 3: Shot / spin distance offset
    const bounds = getShotDistBounds(activeShot.id, club.id);
    const shotDistAdj = activeShot.adjustable
      ? clamp(parseNum(input.shotDistAdj, bounds.defaultVal), bounds.min, bounds.max)
      : 0;

    if (activeShot.id === 'cobra') {
      warnings.push({
        level: 'info',
        text: `Cobra rolls +10 to +15 yd after landing — subtracting ${fmtNum(Math.abs(shotDistAdj), 1)} yd from hit distance.`
      });
    }

    // Step 4: Raw Hit Distance & optional Terrain % scaling (Extended mode only)
    const rawHitDistance = baseDistance + elevAdj + windDistAdj + shotDistAdj;
    let terrainAdj = 0;
    if (mode === 'extended' && terrain.pct < 100) {
      const ratio = terrain.pct / 100;
      const adjustedForTerrain = rawHitDistance / ratio;
      terrainAdj = adjustedForTerrain - rawHitDistance;
    }
    const hitDistance = rawHitDistance + terrainAdj;
    const hitDistanceRounded = Math.round(hitDistance);

    if (hitDistance <= 0) {
      warnings.push({
        level: 'warn',
        text: 'Calculated Hit Distance is 0 yd or lower. Check elevation and distance inputs.'
      });
    }

    // Step 5: Aim Offset in grid cells (PB) = Wind * SideFactor * C * ShotWindMult * HangTime
    const clubC = getEffectiveC(club.id, input.customC);
    const shotWindMult = activeShot.windMult;

    let hangTimeMult = 1.0;
    if (mode === 'extended' && input.hangTimeWind) {
      hangTimeMult = clamp(
        1 - elevation * DATA.PHYSICS_PARAMS.HANG_TIME_SLOPE_PER_ELEV,
        DATA.PHYSICS_PARAMS.HANG_TIME_MIN,
        DATA.PHYSICS_PARAMS.HANG_TIME_MAX
      );
    }

    const windAimMag = windSpeed * sideMult * clubC * shotWindMult * hangTimeMult;
    const windAimSigned = headingInfo.aimSign * windAimMag;
    const ballSlopePB = mode === 'extended' ? parseNum(input.ballSlopePB, 0) : 0;
    const totalAimSigned = windAimSigned + ballSlopePB;
    const totalAimAbs = Math.abs(totalAimSigned);

    let aimDirection = 'straight';
    if (totalAimSigned < -0.005) aimDirection = 'left';
    else if (totalAimSigned > 0.005) aimDirection = 'right';

    // Step 6: Build transparent calculation breakdown
    const breakdown = [
      { label: 'Hole', value: baseDistance, signed: false },
      { label: 'Elev', value: elevAdj, signed: true },
      { label: 'Wind', value: windDistAdj, signed: true }
    ];
    if (shotDistAdj !== 0) {
      breakdown.push({ label: activeShot.combo || activeShot.label, value: shotDistAdj, signed: true });
    }
    if (terrainAdj !== 0) {
      breakdown.push({ label: `${terrain.pct}% Lie`, value: terrainAdj, signed: true });
    }

    return {
      valid: true,
      mode,
      club,
      shot: activeShot,
      terrain,
      warnings,
      baseDistance,
      elevAdj,
      windDistAdj,
      shotDistAdj,
      rawHitDistance,
      terrainAdj,
      hitDistance,
      hitDistanceRounded,
      clubC,
      distMult,
      sideMult,
      snappedAcute,
      headTailPhysicsMult,
      shotWindMult,
      hangTimeMult,
      windAimMag,
      windAimSigned,
      ballSlopePB,
      totalAimSigned,
      totalAimAbs,
      aimDirection,
      headingInfo,
      breakdown
    };
  }

  const calcExport = {
    parseNum,
    fmtNum,
    esc,
    clamp,
    normalizeHeading,
    getClubById,
    getShotById,
    getTerrainById,
    getEffectiveC,
    getShotDistBounds,
    decomposeHeading,
    snapHeadingToCheatSheet,
    headingFromParts,
    getElevationAdjustment,
    getCheatSheetAngleFactors,
    calculateShot
  };

  root.PANGYA_CALC = calcExport;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = calcExport;
  }
})(typeof window !== 'undefined' ? window : globalThis);
