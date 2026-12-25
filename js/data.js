/**
 * PangyaXlab Shot Calculator - Tunable Data & Cheat Sheet Tables
 * 100% offline data definitions synced with the reference cheat sheet and Season 8 physics.
 */
(function (root) {
  'use strict';

  /* ==========================================================================
     TUNABLE PARAMETERS - Adjust club constants, shot offsets, and physics here
     ========================================================================== */
  const STORAGE_KEY = 'pangya_calc_state_v1';
  const APP_VERSION = 'v4';

  const CLUBS = [
    {
      id: '1W',
      label: '1W',
      sublabel: 'Driver',
      defaultC: 1.2,
      category: 'wood',
      backspinDefault: 2.5,
      backspinMin: 2.0,
      backspinMax: 4.0,
      backspinStep: 0.5
    },
    {
      id: '2W3W',
      label: '2W–3W',
      sublabel: 'Woods',
      defaultC: 0.8,
      category: 'wood',
      backspinDefault: 2.5,
      backspinMin: 2.0,
      backspinMax: 4.0,
      backspinStep: 0.5
    },
    {
      id: 'longIron',
      label: 'Long Iron',
      sublabel: '2I–4I',
      defaultC: 0.65,
      category: 'iron',
      backspinDefault: 1.5,
      backspinMin: 1.0,
      backspinMax: 2.0,
      backspinStep: 0.5
    },
    {
      id: 'midIron',
      label: 'Mid Iron',
      sublabel: '5I–7I',
      defaultC: 0.5,
      category: 'iron',
      backspinDefault: 1.5,
      backspinMin: 1.0,
      backspinMax: 2.0,
      backspinStep: 0.5
    },
    {
      id: 'shortIron',
      label: 'Short Iron',
      sublabel: '8I–SW',
      defaultC: 0.35,
      category: 'iron',
      backspinDefault: 1.5,
      backspinMin: 1.0,
      backspinMax: 2.0,
      backspinStep: 0.5
    }
  ];

  const SHOT_TYPES = [
    {
      id: 'normal',
      label: 'Normal',
      combo: '',
      distDefault: 0,
      distMin: 0,
      distMax: 0,
      distStep: 0.5,
      windMult: 1.0,
      woodsOnly: false,
      adjustable: false,
      note: 'Standard shot with no spin/special distance offset.'
    },
    {
      id: 'backspin',
      label: 'Backspin',
      combo: 'BS',
      distDefault: null, // Uses club.backspinDefault
      windMult: 1.0,
      woodsOnly: false,
      adjustable: true,
      note: 'Adds +2 to +4 yd (Woods) or +1 to +2 yd (Irons) for spin bite.'
    },
    {
      id: 'tomahawk',
      label: 'Tomahawk',
      combo: '↑ ↓',
      distDefault: 2.0,
      distMin: 0.0,
      distMax: 3.0,
      distStep: 0.5,
      windMult: 1.1,
      woodsOnly: false,
      adjustable: true,
      note: 'High arc drop; +1 to +3 yd (when holding down/spin) and +10% side wind.'
    },
    {
      id: 'spike',
      label: 'Spike',
      combo: '→ ↓',
      distDefault: -4.0,
      distMin: -5.0,
      distMax: -3.0,
      distStep: 0.5,
      windMult: 1.15,
      woodsOnly: false,
      adjustable: true,
      note: 'Steep drop; -3 to -5 yd distance and +15% side wind.'
    },
    {
      id: 'cobra',
      label: 'Cobra',
      combo: '→ ↑',
      distDefault: -12.0,
      distMin: -15.0,
      distMax: -10.0,
      distStep: 1.0,
      windMult: 0.5,
      woodsOnly: true,
      adjustable: true,
      note: 'Woods only. Ball rolls +10 to +15 yd farther, so subtract -10 to -15 yd from power; ~50% side wind.'
    }
  ];

  // Exact 15-degree milestones highlighted in the 0-90 deg sin(theta) PDF table
  const ANGLE_MILESTONES = [0, 15, 30, 45, 60, 75, 90];

  // Compass dial ticks every 15 degrees around the 360 deg circle
  const COMPASS_TICKS = [
    0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165,
    180, 195, 210, 225, 240, 255, 270, 285, 300, 315, 330, 345
  ];

  // Legacy discrete cheat sheet factors kept for reference comparison only
  const CHEAT_SHEET_ANGLES = {
    0: { dist: 1.0, side: 0.0 },
    30: { dist: 0.9, side: 0.5 },
    45: { dist: 0.7, side: 0.7 },
    60: { dist: 0.5, side: 0.9 },
    90: { dist: 0.0, side: 1.0 }
  };

  // Kept as alias for backwards compatibility
  const CHEAT_SHEET_HEADINGS = COMPASS_TICKS;

  // Elevation lookup table (index = absolute elevation 0..30) from Cheat Sheet Page 1
  const ELEVATION_TABLE = [
    0.0, 0.8, 1.5, 2.3, 3.0, 3.8, 4.5, 5.3, 6.0, 6.8, 7.5,
    8.5, 9.0, 10.0, 10.5, 11.5, 12.0, 13.0, 13.5, 14.5, 15.0,
    16.0, 16.5, 17.5, 18.0, 19.0, 19.5, 20.5, 21.0, 22.0, 22.5
  ];

  const PHYSICS_PARAMS = {
    EXTRAPOLATION_FACTOR: 0.75,
    HEADWIND_MULT: 1.15,
    TAILWIND_MULT: 0.85,
    UPHILL_WOOD_FACTOR: 0.90,
    DOWNHILL_WOOD_FACTOR: 0.75,
    UPHILL_IRON_FACTOR: 0.85,
    DOWNHILL_IRON_FACTOR: 0.65,
    HANG_TIME_SLOPE_PER_ELEV: 0.012,
    HANG_TIME_MIN: 0.75,
    HANG_TIME_MAX: 1.25,
    C_MIN: 0.05,
    C_MAX: 2.0
  };

  const TERRAIN_OPTIONS = [
    { id: 'fairway', label: '100% Fairway', pct: 100 },
    { id: 'rough95', label: '95% Rough', pct: 95 },
    { id: 'rain', label: '90% Rain', pct: 90 },
    { id: 'rough85', label: '85% Rough', pct: 85 },
    { id: 'bunker', label: '80% Bunker', pct: 80 }
  ];

  // Verified reference example from Cheat Sheet Page 2 (updated for 1W C=1.2 & exact sin/cos)
  const EXAMPLE_SHOT = {
    distance: 254,
    elevation: -3,
    windSpeed: 5,
    windHeadingDeg: 60,
    clubId: '1W',
    shotType: 'backspin',
    shotDistAdj: 2.5,
    mode: 'cheatsheet',
    terrainId: 'fairway',
    ballSlopePB: 0
  };

  // Verified reference example from 0-90 deg sin(theta) PDF Page 1 (wind 6 m @ 35 deg, 1W C=1.2)
  const PDF_SIN_EXAMPLE = {
    distance: 250,
    elevation: 0,
    windSpeed: 6,
    windHeadingDeg: 35,
    clubId: '1W',
    shotType: 'normal',
    shotDistAdj: 0,
    mode: 'cheatsheet',
    terrainId: 'fairway',
    ballSlopePB: 0
  };

  const DEFAULT_STATE = {
    theme: 'dark',
    mode: 'cheatsheet',
    distance: 254,
    elevation: -3,
    windSpeed: 5,
    windHeadingDeg: 60,
    clubId: '1W',
    shotType: 'backspin',
    shotDistAdj: 2.5,
    terrainId: 'fairway',
    ballSlopePB: 0,
    asymmetricWind: true,
    hangTimeWind: true,
    asymmetricElevation: true,
    customC: {}
  };

  const dataExport = {
    STORAGE_KEY,
    APP_VERSION,
    CLUBS,
    SHOT_TYPES,
    ANGLE_MILESTONES,
    COMPASS_TICKS,
    CHEAT_SHEET_ANGLES,
    CHEAT_SHEET_HEADINGS,
    ELEVATION_TABLE,
    PHYSICS_PARAMS,
    TERRAIN_OPTIONS,
    EXAMPLE_SHOT,
    PDF_SIN_EXAMPLE,
    DEFAULT_STATE
  };

  root.PANGYA_DATA = dataExport;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = dataExport;
  }
})(typeof window !== 'undefined' ? window : globalThis);
