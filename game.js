'use strict';

/**
 * Logical game resolution.
 * All art and physics run in 960x540 coordinates and scale crisply via DPR.
 */
const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;
const MAX_DELTA_SECONDS = 0.05;
const OUTLINE_COLOR = '#112b2f';

/**
 * Tuned 2D platformer physics constants.
 */
const PHYSICS = Object.freeze({
  MOVE_SPEED: 275,
  GROUND_ACCEL: 2200,
  GROUND_DECEL: 2400,
  AIR_ACCEL: 1450,
  AIR_DECEL: 650,
  GRAVITY: 1280,
  FALL_GRAVITY_MULT: 1.25,
  MAX_FALL_SPEED: 780,
  JUMP_VELOCITY: -565,
  JUMP_CUT_MULT: 0.52,
  COYOTE_TIME: 0.1,
  JUMP_BUFFER_TIME: 0.12,
});

const GameState = Object.freeze({
  TITLE: 'title',
  INSTRUCTIONS: 'instructions',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAME_OVER: 'gameover',
});

const AnimState = Object.freeze({
  IDLE: 'idle',
  RUN: 'run',
  JUMP: 'jump',
  FALL: 'fall',
});

const CHAMELEON_PALETTES = Object.freeze([
  { name: 'Emerald', body: '#3de085', glow: 'rgba(61, 224, 133, ALPHA)', belly: '#b9ffba', stripe: '#148f60', crest: '#ffe366', glyph: 'diamond', freq: 330 },
  { name: 'Lagoon', body: '#37d8ff', glow: 'rgba(55, 216, 255, ALPHA)', belly: '#c6fbff', stripe: '#107bb3', crest: '#ff8ad4', glyph: 'circle', freq: 392 },
  { name: 'Orchid', body: '#f063c8', glow: 'rgba(240, 99, 200, ALPHA)', belly: '#ffd1f2', stripe: '#9e2683', crest: '#7cff9f', glyph: 'star', freq: 440 },
  { name: 'Sunburst', body: '#ffb830', glow: 'rgba(255, 184, 48, ALPHA)', belly: '#fff0a8', stripe: '#cc5e14', crest: '#5beaff', glyph: 'triangle', freq: 523.25 },
]);

/**
 * 8 Pigment Nodes (4 matching pairs) positioned cleanly around the platforms.
 * Connecting a matching pair activates that pigment's monochord string section.
 */
const PIGMENT_NODES = [
  { id: 'emerald-a', pigment: 0, x: 214, y: 462, connected: false, pulse: 0, cooldown: 0 },
  { id: 'emerald-b', pigment: 0, x: 666, y: 290, connected: false, pulse: 0, cooldown: 0 },
  { id: 'lagoon-a', pigment: 1, x: 148, y: 342, connected: false, pulse: 0, cooldown: 0 },
  { id: 'lagoon-b', pigment: 1, x: 780, y: 218, connected: false, pulse: 0, cooldown: 0 },
  { id: 'orchid-a', pigment: 2, x: 180, y: 218, connected: false, pulse: 0, cooldown: 0 },
  { id: 'orchid-b', pigment: 2, x: 812, y: 342, connected: false, pulse: 0, cooldown: 0 },
  { id: 'sunburst-a', pigment: 3, x: 294, y: 290, connected: false, pulse: 0, cooldown: 0 },
  { id: 'sunburst-b', pigment: 3, x: 722, y: 462, connected: false, pulse: 0, cooldown: 0 },
];

/**
 * Tracks the 4 monochord string sections activated by matching pigment pairs.
 * Each section spans a quarter of the monochord string.
 */
const pigmentState = {
  selectedNodeId: null,
  hoveredNodeId: null,
  sections: [
    { pigment: 0, start: 0.0, end: 0.25, active: false, flash: 0 },
    { pigment: 1, start: 0.25, end: 0.5, active: false, flash: 0 },
    { pigment: 2, start: 0.5, end: 0.75, active: false, flash: 0 },
    { pigment: 3, start: 0.75, end: 1.0, active: false, flash: 0 },
  ],
  allConnected: false,
  celebrationTimer: 0,
};

/**
 * Single-screen jungle environment dimensions (20 x 48px ground tiles wide).
 */
const TILE_SIZE = 48;
const GROUND_Y = 492;
const CENTER_ISLAND_Y = 416;

/**
 * Single-screen playable layout:
 * - Continuous 20-tile ground floor (`solid: true`)
 * - Raised earthen step blocks on left/right corners (`solid: true`, side-wall collisions)
 * - Staggered jungle platforms (`solid: false`, one-way top landings)
 */
const PLATFORMS = Object.freeze([
  { id: 'ground-floor', x: 0, y: GROUND_Y, w: GAME_WIDTH, h: TILE_SIZE, style: 'ground-tiles', solid: true, tileCount: 20 },
  { id: 'left-step', x: 0, y: GROUND_Y - TILE_SIZE, w: TILE_SIZE * 2, h: TILE_SIZE, style: 'earth-block', solid: true, tileCount: 2 },
  { id: 'right-step', x: GAME_WIDTH - TILE_SIZE * 2, y: GROUND_Y - TILE_SIZE, w: TILE_SIZE * 2, h: TILE_SIZE, style: 'earth-block', solid: true, tileCount: 2 },
  { id: 'center-island', x: 348, y: CENTER_ISLAND_Y, w: 264, h: 32, style: 'island', solid: false, flowerSet: [382, 446, 518, 578] },
  { id: 'left-mid', x: 96, y: 372, w: 180, h: 30, style: 'moss', solid: false, flowerSet: [128, 192, 248] },
  { id: 'right-mid', x: 684, y: 372, w: 180, h: 30, style: 'moss', solid: false, flowerSet: [716, 778, 834] },
  { id: 'left-stone', x: 240, y: 320, w: 108, h: 26, style: 'stone', solid: false, flowerSet: [284] },
  { id: 'right-stone', x: 612, y: 320, w: 108, h: 26, style: 'stone', solid: false, flowerSet: [676] },
  { id: 'left-canopy', x: 96, y: 248, w: 168, h: 30, style: 'canopy', solid: false, flowerSet: [134, 224] },
  { id: 'right-canopy', x: 696, y: 248, w: 168, h: 30, style: 'canopy', solid: false, flowerSet: [736, 826] },
]);

/**
 * Interactive hanging vines swaying gently from the jungle canopy.
 */
const VINES = [
  { x: 54, length: 245, sway: 13, speed: 1.25, phase: 0.4, color: '#28a665', flower: '#ff70b8', push: 0, pushVel: 0 },
  { x: 122, length: 205, sway: 11, speed: 1.5, phase: 1.9, color: '#39c273', flower: '#ffe366', push: 0, pushVel: 0 },
  { x: 184, length: 344, sway: 10, speed: 1.05, phase: 0.9, color: '#269e60', flower: null, push: 0, pushVel: 0 },
  { x: 248, length: 136, sway: 9, speed: 1.15, phase: 2.8, color: '#22915c', flower: null, push: 0, pushVel: 0 },
  { x: 326, length: 82, sway: 6, speed: 1.35, phase: 0.8, color: '#2eb56c', flower: '#5beaff', push: 0, pushVel: 0 },
  { x: 634, length: 88, sway: 7, speed: 1.2, phase: 3.6, color: '#259e61', flower: '#ff96d2', push: 0, pushVel: 0 },
  { x: 712, length: 142, sway: 10, speed: 1.45, phase: 1.2, color: '#35bd71', flower: null, push: 0, pushVel: 0 },
  { x: 776, length: 340, sway: 10, speed: 1.1, phase: 2.1, color: '#249b5d', flower: null, push: 0, pushVel: 0 },
  { x: 838, length: 205, sway: 12, speed: 1.18, phase: 2.5, color: '#27a363', flower: '#5beaff', push: 0, pushVel: 0 },
  { x: 908, length: 256, sway: 14, speed: 1.3, phase: 4.1, color: '#1e8c56', flower: '#ffe366', push: 0, pushVel: 0 },
];

/**
 * Interactive Monochord configuration & harmonic interval table.
 */
const HARMONIC_TICKS = Object.freeze([
  { ratio: 0.25, label: '1/4', ratioText: '1 : 3', interval: 'Twelfth' },
  { ratio: 1 / 3, label: '1/3', ratioText: '1 : 2', interval: 'Octave' },
  { ratio: 0.4, label: '2/5', ratioText: '2 : 3', interval: 'Fifth' },
  { ratio: 0.5, label: '1/2', ratioText: '1 : 1', interval: 'Unison' },
  { ratio: 0.6, label: '3/5', ratioText: '3 : 2', interval: 'Fifth' },
  { ratio: 4 / 7, label: '4/7', ratioText: '4 : 3', interval: 'Fourth' },
  { ratio: 2 / 3, label: '2/3', ratioText: '2 : 1', interval: 'Octave' },
  { ratio: 0.75, label: '3/4', ratioText: '3 : 1', interval: 'Twelfth' },
]);

const KNOWN_RATIOS = Object.freeze([
  { a: 1, b: 1, name: 'Unison' },
  { a: 2, b: 1, name: 'Octave' },
  { a: 3, b: 1, name: 'Twelfth' },
  { a: 3, b: 2, name: 'Fifth' },
  { a: 4, b: 3, name: 'Fourth' },
  { a: 5, b: 4, name: 'Maj 3rd' },
  { a: 6, b: 5, name: 'Min 3rd' },
  { a: 5, b: 3, name: 'Maj 6th' },
  { a: 7, b: 5, name: 'Tritone' },
  { a: 5, b: 2, name: 'Maj 10th' },
  { a: 4, b: 1, name: '2 Octaves' },
]);

const BASE_FREQUENCY_HZ = 220; // A3 fundamental open string
const MONOCHORD_UNIT_LENGTH = 120; // Clean composite scale for L1 : L2 display

/**
 * Sequential target ratio challenges for exact mathematical division detection.
 */
const TARGET_RATIOS = Object.freeze([
  { a: 3, b: 2, ratio: 3 / 5, label: '3 : 2', name: 'Fifth', fraction: '3/5 | 2/5', tolerance: 0.018 },
  { a: 4, b: 3, ratio: 4 / 7, label: '4 : 3', name: 'Fourth', fraction: '4/7 | 3/7', tolerance: 0.018 },
  { a: 2, b: 1, ratio: 2 / 3, label: '2 : 1', name: 'Octave', fraction: '2/3 | 1/3', tolerance: 0.018 },
  { a: 3, b: 1, ratio: 3 / 4, label: '3 : 1', name: 'Twelfth', fraction: '3/4 | 1/4', tolerance: 0.018 },
  { a: 1, b: 2, ratio: 1 / 3, label: '1 : 2', name: 'Octave ↓', fraction: '1/3 | 2/3', tolerance: 0.018 },
  { a: 1, b: 1, ratio: 1 / 2, label: '1 : 1', name: 'Unison', fraction: '1/2 | 1/2', tolerance: 0.018 },
]);

const ratioChallenge = {
  index: 0,
  solvedCount: 0,
  holdTimer: 0,
  holdRequired: 0.35,
  matchedBannerTimer: 0,
  lastMatchedText: '',
  nextTargetCooldown: 0,
  shockwaveRadius: 0,
  shockwaveAlpha: 0,
  allSolved: false,
  islandSyncActive: false,
};

const monochord = {
  x1: 276,
  x2: 684,
  y: 342,
  minRatio: 0.16,
  maxRatio: 0.84,
  bridgeRatio: 0.5,
  isDraggingBridge: false,
  hoverTarget: null, // 'bridge' | 'left' | 'right' | 'tick' | null
  hoveredTickIndex: -1,
  left: {
    amp: 0,
    phase: 0,
    glow: 0,
    pluckX: 0.5, // relative within left segment (0..1)
  },
  right: {
    amp: 0,
    phase: 0,
    glow: 0,
    pluckX: 0.5, // relative within right segment (0..1)
  },
  soundEnabled: true,
  audioCtx: null,
};

const FLOWER_COLORS = ['#ff6ab8', '#ffe15d', '#54e8ff', '#ff9457', '#c77dff'];

const ambientParticles = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 137.5) % GAME_WIDTH,
  y: 60 + ((i * 73.1) % (GAME_HEIGHT - 120)),
  radius: 1.8 + (i % 4) * 1.15,
  speedY: 7 + (i % 5) * 3.5,
  driftAmp: 10 + (i % 3) * 8,
  phase: i * 0.9,
  color: ['#fff49e', '#7dffcc', '#88f3ff', '#ff99d6'][i % 4],
}));

const butterflies = [
  { baseX: 290, baseY: 315, ampX: 38, ampY: 18, speed: 0.9, phase: 0.2, wing: '#ff70c8' },
  { baseX: 665, baseY: 325, ampX: 34, ampY: 16, speed: 1.05, phase: 2.4, wing: '#5beaff' },
  { baseX: 480, baseY: 392, ampX: 52, ampY: 14, speed: 0.78, phase: 4.1, wing: '#ffe366' },
];

/**
 * Dynamic dust puffs, musical ripples, and chromatic burst particles.
 */
const fxParticles = [];
const floatingTexts = [];
const rippleRings = [];
const energyBeams = [];

const tongueZap = {
  active: false,
  targetX: 0,
  targetY: 0,
  color: '#ff70a6',
  timer: 0,
  duration: 0.24,
};

const NODE_INTERACT_RADIUS = 88;
const NODE_TOUCH_RADIUS = 34;

/**
 * Level definitions with explicit objectives, required ratios, and unstable floor tiles.
 */
const LEVELS = Object.freeze([
  {
    id: 1,
    badge: 'LVL 1',
    name: 'Sunlit Glade',
    requiredPairs: 1,
    requiredRatios: [
      { a: 1, b: 1, ratio: 1 / 2, label: '1 : 1', name: 'Unison', fraction: '1/2 | 1/2', tolerance: 0.018 },
      { a: 3, b: 2, ratio: 3 / 5, label: '3 : 2', name: 'Fifth', fraction: '3/5 | 2/5', tolerance: 0.018 },
    ],
    unstableCols: [5, 14],
    introText: 'Awesome job in the Sunlit Glade! All objectives and required ratios are locked in.',
  },
  {
    id: 2,
    badge: 'LVL 2',
    name: 'Canopy Echoes',
    requiredPairs: 4,
    requiredRatios: [
      { a: 5, b: 3, ratio: 5 / 8, label: '5 : 3', name: 'Maj 6th', fraction: '5/8 | 3/8', tolerance: 0.018 },
      { a: 5, b: 4, ratio: 5 / 9, label: '5 : 4', name: 'Maj 3rd', fraction: '5/9 | 4/9', tolerance: 0.018 },
      { a: 7, b: 5, ratio: 7 / 12, label: '7 : 5', name: 'Tritone', fraction: '7/12 | 5/12', tolerance: 0.018 },
      { a: 4, b: 3, ratio: 4 / 7, label: '4 : 3', name: 'Fourth', fraction: '4/7 | 3/7', tolerance: 0.018 },
    ],
    unstableCols: [4, 8, 11, 15],
    unstablePlatformIds: ['left-stone', 'right-stone', 'left-mid', 'right-mid'],
    predatorMultiplier: 1.35,
    introText: 'Bravo! You conquered the unstable Canopy Echoes, linked all 4 pigment pairs, and mastered complex ratios!',
  },
  {
    id: 3,
    badge: 'LVL 3',
    name: 'Chromatic Labyrinth',
    requiredPairs: 4,
    requiredRatios: [
      { a: 7, b: 5, ratio: 7 / 12, label: '7 : 5', name: 'Tritone', fraction: '7/12 | 5/12', tolerance: 0.016 },
      { a: 5, b: 3, ratio: 5 / 8, label: '5 : 3', name: 'Maj 6th', fraction: '5/8 | 3/8', tolerance: 0.016 },
      { a: 5, b: 4, ratio: 5 / 9, label: '5 : 4', name: 'Maj 3rd', fraction: '5/9 | 4/9', tolerance: 0.016 },
      { a: 3, b: 2, ratio: 3 / 5, label: '3 : 2', name: 'Fifth', fraction: '3/5 | 2/5', tolerance: 0.016 },
      { a: 4, b: 3, ratio: 4 / 7, label: '4 : 3', name: 'Fourth', fraction: '4/7 | 3/7', tolerance: 0.016 },
    ],
    unstableCols: [3, 5, 8, 11, 14, 16],
    unstablePlatformIds: ['left-stone', 'right-stone', 'left-mid', 'right-mid'],
    predatorMultiplier: 1.65,
    introText: 'Mastery achieved! You survived the Chromatic Labyrinth and harmonized every monochord network!',
  },
]);

const levelState = {
  currentIndex: 0,
  freePlay: false,
  allRatiosBannerTimer: 0,
  allRatiosCelebrated: false,
  pairsLinked: 0,
  ratiosSolved: 0,
};

let unstableTiles = [];
let unstablePlatforms = new Map();

function initUnstablePlatforms(level) {
  unstablePlatforms = new Map();
  for (const id of level.unstablePlatformIds || []) {
    unstablePlatforms.set(id, {
      id,
      state: 'solid', // 'solid' | 'shaking' | 'broken'
      timer: 0,
      shakeX: 0,
      fallY: 0,
      alpha: 1,
      crumbleTimer: 0,
    });
  }
}

function updateUnstablePlatforms(dt) {
  const p = game.player;

  for (const [id, up] of unstablePlatforms.entries()) {
    const plat = PLATFORMS.find((pl) => pl.id === id);
    if (!plat) continue;

    if (up.state === 'solid') {
      if (game.state === GameState.PLAYING && p.grounded && p.groundPlatform && p.groundPlatform.id === id) {
        up.state = 'shaking';
        up.timer = UNSTABLE_COLLAPSE_SECONDS;
        up.crumbleTimer = 0;
        playTileCrackSound(175);
        spawnDustBurst(plat.x + plat.w * 0.5, plat.y + 4, 5, '#ffe599', 70, 34);
        spawnFloatingText(plat.x + plat.w * 0.5, plat.y - 16, 'CRACK!', '#ffcf66');
      }
    } else if (up.state === 'shaking') {
      up.timer -= dt;
      const progress = Math.max(0, Math.min(1, 1 - up.timer / UNSTABLE_COLLAPSE_SECONDS));
      up.shakeX = Math.sin(game.time * (28 + progress * 52)) * (1.4 + progress * 3.4);
      up.crumbleTimer -= dt;
      if (up.crumbleTimer <= 0) {
        up.crumbleTimer = Math.max(0.06, 0.24 - progress * 0.16);
        spawnDustBurst(plat.x + plat.w * 0.5, plat.y + plat.h * 0.7, 2, '#ffb038', 50, 14);
      }

      if (up.timer <= 0) {
        up.state = 'broken';
        up.timer = UNSTABLE_RESPAWN_SECONDS;
        up.shakeX = 0;
        up.fallY = 0;
        up.alpha = 1;
        playTileBreakSound();
        spawnDustBurst(plat.x + plat.w * 0.5, plat.y + 10, 10, '#e6b873', 100, 45);
        if (p.grounded && p.groundPlatform && p.groundPlatform.id === id) {
          p.grounded = false;
          p.groundPlatform = null;
          p.vy = Math.max(p.vy, 65);
        }
      }
    } else if (up.state === 'broken') {
      up.fallY += 240 * dt;
      up.alpha = Math.max(0, up.alpha - dt * 2.1);
      up.timer -= dt;
      if (up.timer <= 0) {
        up.state = 'solid';
        up.fallY = 0;
        up.alpha = 1;
        spawnDustBurst(plat.x + plat.w * 0.5, plat.y + 4, 6, '#b8ff9e', 75, 38);
      }
    }
  }
}

const level1 = {
  active: true,
  completed: false,
  step: 0, // 0: Movement, 1: Pigment, 2: Link Node Pair, 3: String Ratios
  distanceWalked: 0,
  didJump: false,
  didShiftPigment: false,
  didLinkPair: false,
  didLockRatio: false,
  completeDelayTimer: 0,
};

const LEVEL1_STEPS = Object.freeze([
  { text: 'Walk with A / D (or ← / →) and press Space to jump!' },
  { text: 'Shift pigment! Press C (or 1–4) to change string color!' },
  { text: 'Link a matching pair! Touch or press F on 2 Emerald nodes!' },
  { text: 'Walk the center island (or use [ / ]) to lock all required ratios!' },
]);

const threatState = {
  level: 0,
  max: 100,
  alarmTimer: 0,
};

const ui = {
  titleScreen: null,
  instructionsScreen: null,
  hudOverlay: null,
  pauseScreen: null,
  hueLabel: null,
  hudState: null,
  pigmentBar: null,
  ratioValue: null,
  ratioInterval: null,
  hudSoundBtn: null,
  sectionsBadge: null,
  sectionsCount: null,
  targetRatioBar: null,
  targetRatioValue: null,
  targetRatioName: null,
  targetMeterFill: null,
  targetHint: null,
  targetProgress: null,
  levelGuideBar: null,
  guideBadge: null,
  guideText: null,
  guideCheck: null,
  guideDots: [],
  levelCompleteScreen: null,
  levelCompleteRibbon: null,
  levelCompleteIntro: null,
  levelCompleteSkills: null,
  nextLevelBtn: null,
  replayLevelBtn: null,
  gameOverScreen: null,
  threatPill: null,
  threatBarFill: null,
  threatPct: null,
  alertBanner: null,
  alertText: null,
  presetButtons: [],
  pigmentButtons: [],
};

const input = {
  left: false,
  right: false,
  jumpHeld: false,
  jumpBufferTimer: 0,
  bridgeLeft: false,
  bridgeRight: false,
};

const game = {
  canvas: null,
  ctx: null,
  state: GameState.TITLE,
  previousState: GameState.TITLE,
  time: 0,
  lastFrameTime: 0,
  rafId: null,
  stringHueShift: 0,
  player: {
    x: GAME_WIDTH / 2,
    y: CENTER_ISLAND_Y,
    w: 36,
    h: 30,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: true,
    groundPlatform: PLATFORMS[3],
    coyoteTimer: 0,
    animState: AnimState.IDLE,
    walkCycle: 0,
    runDustTimer: 0,
    scaleX: 1,
    scaleY: 1,
    tilt: 0,
    paletteIndex: 0,
    blinkTimer: 2.8,
  },
};

/* -------------------------------------------------------------------------- */
/*                       Monochord Math & Web Audio                           */
/* -------------------------------------------------------------------------- */

function getBridgeX() {
  return monochord.x1 + (monochord.x2 - monochord.x1) * monochord.bridgeRatio;
}

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const temp = y;
    y = x % y;
    x = temp;
  }
  return x || 1;
}

function computeMonochordMetrics(ratio) {
  const rLeft = Math.max(monochord.minRatio, Math.min(monochord.maxRatio, ratio));
  const rRight = 1 - rLeft;
  const freqLeft = BASE_FREQUENCY_HZ / rLeft;
  const freqRight = BASE_FREQUENCY_HZ / rRight;

  // Match closest small whole-number ratio a : b (coprime)
  let best = null;
  let bestErr = Infinity;
  for (let a = 1; a <= 8; a += 1) {
    for (let b = 1; b <= 8; b += 1) {
      if (gcd(a, b) !== 1) continue;
      const target = a / (a + b);
      const err = Math.abs(rLeft - target);
      if (err < bestErr) {
        bestErr = err;
        best = { a, b, target };
      }
    }
  }

  let ratioLabel;
  let leftFraction;
  let rightFraction;
  let intervalName = 'Custom';

  if (best && bestErr < 0.018) {
    ratioLabel = `${best.a} : ${best.b}`;
    const denom = best.a + best.b;
    leftFraction = `${best.a}/${denom}`;
    rightFraction = `${best.b}/${denom}`;

    const hi = Math.max(best.a, best.b);
    const lo = Math.min(best.a, best.b);
    const match = KNOWN_RATIOS.find((k) => k.a === hi && k.b === lo);
    intervalName = match ? match.name : `${hi}:${lo}`;
  } else {
    if (rLeft >= rRight) {
      ratioLabel = `${(rLeft / rRight).toFixed(2)} : 1`;
    } else {
      ratioLabel = `1 : ${(rRight / rLeft).toFixed(2)}`;
    }
    leftFraction = `${Math.round(rLeft * 100)}%`;
    rightFraction = `${Math.round(rRight * 100)}%`;
  }

  return {
    rLeft,
    rRight,
    leftPct: Math.round(rLeft * 100),
    rightPct: Math.round(rRight * 100),
    leftUnits: Math.round(rLeft * MONOCHORD_UNIT_LENGTH),
    rightUnits: Math.round(rRight * MONOCHORD_UNIT_LENGTH),
    freqLeft,
    freqRight,
    ratioLabel,
    leftFraction,
    rightFraction,
    intervalName,
    snapped: best && bestErr < 0.018 ? best : null,
  };
}

function getCurrentLevel() {
  return LEVELS[levelState.currentIndex] || LEVELS[0];
}

function getActiveTargetList() {
  return levelState.freePlay ? TARGET_RATIOS : getCurrentLevel().requiredRatios;
}

function getCurrentTarget() {
  const list = getActiveTargetList();
  return list[ratioChallenge.index % list.length];
}

const UNSTABLE_COLLAPSE_SECONDS = 2.0;
const UNSTABLE_RESPAWN_SECONDS = 3.0;

/**
 * Camouflage predator eye pairs tucked into shadowed jungle canopy, trunks, and bushes.
 */
const PREDATOR_EYES = [
  { id: 'canopy-left', x: 106, y: 98, size: 1.0, trackRange: 400, targetRange: 255, state: 'hidden', alert: 0, lookX: 0, lookY: 0, blinkTimer: 1.8, warnSoundCooldown: 0, warnPop: 0, bgTint: '#144c3c' },
  { id: 'canopy-right', x: 854, y: 98, size: 1.0, trackRange: 400, targetRange: 255, state: 'hidden', alert: 0, lookX: 0, lookY: 0, blinkTimer: 3.1, warnSoundCooldown: 0, warnPop: 0, bgTint: '#144c3c' },
  { id: 'trunk-left', x: 64, y: 294, size: 0.92, trackRange: 360, targetRange: 220, state: 'hidden', alert: 0, lookX: 0, lookY: 0, blinkTimer: 2.4, warnSoundCooldown: 0, warnPop: 0, bgTint: '#2b1b13' },
  { id: 'trunk-right', x: 896, y: 292, size: 0.92, trackRange: 360, targetRange: 220, state: 'hidden', alert: 0, lookX: 0, lookY: 0, blinkTimer: 3.9, warnSoundCooldown: 0, warnPop: 0, bgTint: '#2b1b13' },
  { id: 'bush-left', x: 172, y: 422, size: 0.88, trackRange: 340, targetRange: 210, state: 'hidden', alert: 0, lookX: 0, lookY: 0, blinkTimer: 1.4, warnSoundCooldown: 0, warnPop: 0, bgTint: '#114438' },
  { id: 'bush-right', x: 792, y: 420, size: 0.88, trackRange: 340, targetRange: 210, state: 'hidden', alert: 0, lookX: 0, lookY: 0, blinkTimer: 2.7, warnSoundCooldown: 0, warnPop: 0, bgTint: '#114438' },
];

function initUnstableTiles(level) {
  unstableTiles = (level.unstableCols || []).map((col) => ({
    col,
    x: col * TILE_SIZE,
    y: GROUND_Y,
    w: TILE_SIZE,
    h: TILE_SIZE,
    state: 'solid', // 'solid' | 'shaking' | 'broken'
    timer: 0,
    shakeX: 0,
    shakeY: 0,
    fallY: 0,
    alpha: 1,
    crumbleTimer: 0,
    warnHalfPlayed: false,
    warnFinalPlayed: false,
  }));
}

function getUnstableTileByCol(col) {
  return unstableTiles.find((t) => t.col === col) || null;
}

function isFloorSolidUnderFootSpan(leftX, rightX) {
  const startCol = Math.max(0, Math.floor(leftX / TILE_SIZE));
  const endCol = Math.min(19, Math.floor(rightX / TILE_SIZE));
  for (let col = startCol; col <= endCol; col += 1) {
    const ut = getUnstableTileByCol(col);
    if (!ut || ut.state !== 'broken') {
      return true;
    }
  }
  return false;
}

function playTileCrackSound(pitch = 160) {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(pitch, now);
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.45, now + 0.09);
  gain.gain.setValueAtTime(0.075, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.12);
}

function playTileBreakSound() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(135, now);
  osc.frequency.exponentialRampToValueAtTime(42, now + 0.25);
  gain.gain.setValueAtTime(0.15, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.28);
}

function playPredatorWarningSound(pan = 0) {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(195, now);
  osc.frequency.exponentialRampToValueAtTime(290, now + 0.12);
  osc.frequency.exponentialRampToValueAtTime(220, now + 0.22);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.065, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

  osc.connect(gain);
  if (ctx.createStereoPanner) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.8, Math.min(0.8, pan)), now);
    gain.connect(panner);
    panner.connect(ctx.destination);
  } else {
    gain.connect(ctx.destination);
  }
  osc.start(now);
  osc.stop(now + 0.26);
}

function updateUnstableTiles(dt) {
  const p = game.player;

  for (const tile of unstableTiles) {
    if (tile.state === 'solid') {
      const standingOnFloor = p.grounded && p.groundPlatform && p.groundPlatform.id === 'ground-floor';
      if (game.state === GameState.PLAYING && standingOnFloor) {
        const overlapsTile = p.x + p.w * 0.32 > tile.x && p.x - p.w * 0.32 < tile.x + tile.w;
        if (overlapsTile) {
          tile.state = 'shaking';
          tile.timer = UNSTABLE_COLLAPSE_SECONDS;
          tile.crumbleTimer = 0;
          tile.warnHalfPlayed = false;
          tile.warnFinalPlayed = false;
          playTileCrackSound(160);
          spawnDustBurst(tile.x + tile.w * 0.5, tile.y + 4, 5, '#ffe599', 70, 34);
          spawnFloatingText(tile.x + tile.w * 0.5, tile.y - 16, 'CRACK!', '#ffcf66');
        }
      }
    } else if (tile.state === 'shaking') {
      tile.timer -= dt;
      const progress = Math.max(0, Math.min(1, 1 - tile.timer / UNSTABLE_COLLAPSE_SECONDS));

      // Escalating tremor frequency & amplitude as collapse nears
      const shakeFreq = 26 + progress * 56;
      const shakeAmp = 1.4 + progress * 3.8;
      tile.shakeX = Math.sin(game.time * shakeFreq) * shakeAmp;
      tile.shakeY = Math.cos(game.time * shakeFreq * 1.3) * (0.4 + progress * 1.1);

      // Faster falling crumble dust as warning intensifies
      tile.crumbleTimer -= dt;
      if (tile.crumbleTimer <= 0) {
        tile.crumbleTimer = Math.max(0.055, 0.24 - progress * 0.17);
        spawnDustBurst(tile.x + tile.w * 0.5, tile.y + tile.h * 0.72, progress > 0.6 ? 3 : 1, progress > 0.65 ? '#ff9d5c' : '#d4a359', 48, 12);
      }

      // Escalating audio warning ticks at 1.0s and 0.45s left
      if (!tile.warnHalfPlayed && tile.timer <= 1.0) {
        tile.warnHalfPlayed = true;
        playTileCrackSound(205);
      }
      if (!tile.warnFinalPlayed && tile.timer <= 0.45) {
        tile.warnFinalPlayed = true;
        playTileCrackSound(260);
      }

      if (tile.timer <= 0) {
        tile.state = 'broken';
        tile.timer = UNSTABLE_RESPAWN_SECONDS;
        tile.shakeX = 0;
        tile.shakeY = 0;
        tile.fallY = 0;
        tile.alpha = 1;
        playTileBreakSound();
        spawnDustBurst(tile.x + tile.w * 0.5, tile.y + 12, 11, '#e6b873', 110, 48);
        spawnRippleRing(tile.x + tile.w * 0.5, tile.y + 10, '#ff8d52', 42);

        // Immediately release the chameleon if standing over this collapsed tile
        if (p.grounded && p.groundPlatform && p.groundPlatform.id === 'ground-floor') {
          if (!isFloorSolidUnderFootSpan(p.x - p.w * 0.5 + 7, p.x + p.w * 0.5 - 7)) {
            p.grounded = false;
            p.groundPlatform = null;
            p.vy = Math.max(p.vy, 65);
          }
        }
      }
    } else if (tile.state === 'broken') {
      tile.fallY += 280 * dt;
      tile.alpha = Math.max(0, tile.alpha - dt * 2.1);
      tile.timer -= dt;
      if (tile.timer <= 0) {
        tile.state = 'solid';
        tile.fallY = 0;
        tile.alpha = 1;
        spawnDustBurst(tile.x + tile.w * 0.5, tile.y + 4, 6, '#b8ff9e', 75, 42);
      }
    }
  }
}

function playCaughtSound() {
  const notes = [330, 261.63, 196, 130.81];
  notes.forEach((freq, idx) => {
    window.setTimeout(() => {
      playStringTone(freq, 0.7, 0);
    }, idx * 80);
  });
}

function updateThreatHud() {
  const pct = Math.min(100, Math.max(0, Math.round(threatState.level)));
  if (ui.threatBarFill) {
    ui.threatBarFill.style.width = `${pct}%`;
  }
  if (ui.threatPct && ui.threatPct.textContent !== `${pct}%`) {
    ui.threatPct.textContent = `${pct}%`;
  }
  if (ui.threatPill) {
    ui.threatPill.classList.toggle('danger', pct >= 70);
  }
}

function resetThreat() {
  threatState.level = 0;
  threatState.alarmTimer = 0;
  for (const eye of PREDATOR_EYES) {
    eye.state = 'hidden';
    eye.alert = 0;
    eye.warnPop = 0;
  }
  updateThreatHud();
}

function triggerGameOver() {
  if (game.state === GameState.GAME_OVER) return;
  clearInput();
  setState(GameState.GAME_OVER);
  playCaughtSound();
  spawnColorBurst(game.player.x, game.player.y - game.player.h * 0.5, '#ff4638', 18);
}

function updatePredatorEyes(dt) {
  const p = game.player;
  const px = p.x;
  const py = p.y - p.h * 0.5;
  const isPlaying = game.state === GameState.PLAYING;

  for (const eye of PREDATOR_EYES) {
    eye.blinkTimer -= dt;
    eye.warnSoundCooldown = Math.max(0, eye.warnSoundCooldown - dt);
    eye.warnPop = Math.max(0, eye.warnPop - dt * 2.5);

    const dx = px - eye.x;
    const dy = py - eye.y;
    const dist = Math.hypot(dx, dy);

    const prevState = eye.state;
    if (isPlaying && dist <= eye.targetRange) {
      eye.state = 'targeting';
      eye.alert = Math.min(1, eye.alert + dt * 1.15);
      if (prevState !== 'targeting') {
        eye.warnPop = 1;
        if (eye.warnSoundCooldown <= 0) {
          eye.warnSoundCooldown = 2.6;
          playPredatorWarningSound((eye.x - GAME_WIDTH / 2) / (GAME_WIDTH / 2));
        }
      }
    } else if (isPlaying && dist <= eye.trackRange) {
      eye.state = 'tracking';
      eye.alert = Math.max(0, eye.alert - dt * 0.85);
    } else {
      eye.state = 'hidden';
      eye.alert = Math.max(0, eye.alert - dt * 1.1);
    }

    // Smoothly track the player's position with pupil offset, or drift gently when idle
    let desiredX = Math.sin(game.time * 0.65 + eye.x * 0.03) * 2.8;
    let desiredY = Math.cos(game.time * 0.45 + eye.y * 0.04) * 1.2;
    if (eye.state !== 'hidden' && dist > 1) {
      desiredX = (dx / dist) * 4.2;
      desiredY = (dy / dist) * 2.6;
    }

    const followSpeed = eye.state === 'targeting' ? 14 : eye.state === 'tracking' ? 8 : 2.5;
    eye.lookX += (desiredX - eye.lookX) * Math.min(1, dt * followSpeed);
    eye.lookY += (desiredY - eye.lookY) * Math.min(1, dt * followSpeed);

    // Occasional camouflaged blink (never blink while actively targeting!)
    if (eye.state !== 'targeting' && eye.blinkTimer < -0.15) {
      eye.blinkTimer = 2.4 + Math.random() * 2.8;
    } else if (eye.state === 'targeting' && eye.blinkTimer < 0.2) {
      eye.blinkTimer = 1.8;
    }
  }

  // Increasing predator threat system (scales up in Level 2+; active pigment section grants camouflage!)
  if (isPlaying) {
    const mult = getCurrentLevel().predatorMultiplier || 1;
    const activeSection = pigmentState.sections[game.player.paletteIndex];
    const camoMult = activeSection && activeSection.active ? 0.55 : 1.0;
    let targetingPressure = 0;
    let trackingCount = 0;
    for (const eye of PREDATOR_EYES) {
      if (eye.state === 'targeting') {
        targetingPressure += (18 + eye.alert * 18) * mult * camoMult;
      } else if (eye.state === 'tracking') {
        trackingCount += 1;
      }
    }

    if (targetingPressure > 0) {
      threatState.level = Math.min(threatState.max, threatState.level + targetingPressure * dt);
      if (threatState.level >= 70) {
        threatState.alarmTimer -= dt;
        if (threatState.alarmTimer <= 0) {
          threatState.alarmTimer = 0.52;
          playTileCrackSound(310);
        }
      }
    } else {
      const decay = trackingCount > 0 ? 7 : 15;
      threatState.level = Math.max(0, threatState.level - decay * dt);
      threatState.alarmTimer = 0;
    }

    updateThreatHud();

    if (threatState.level >= threatState.max) {
      triggerGameOver();
    }
  }
}

function evaluateTargetRatio(ratio, target) {
  const error = ratio - target.ratio;
  const absErr = Math.abs(error);
  const isExact = absErr <= target.tolerance;
  const accuracy = Math.max(0, Math.min(100, Math.round((1 - absErr / 0.25) * 100)));
  const direction = isExact ? 'exact' : error > 0 ? 'left' : 'right';

  return {
    error,
    absErr,
    isExact,
    accuracy,
    direction,
  };
}

function resetLevel1Guide(activate = true) {
  level1.active = activate;
  level1.completed = false;
  level1.step = 0;
  level1.distanceWalked = 0;
  level1.didJump = false;
  level1.didShiftPigment = false;
  level1.didLinkPair = false;
  level1.didLockRatio = false;
  level1.completeDelayTimer = 0;
  ui.levelCompleteScreen?.classList.add('hidden');
  updateLevel1Hud();
}

function skipLevel1Guide() {
  level1.active = false;
  level1.completed = true;
  level1.completeDelayTimer = 0;
  ui.levelCompleteScreen?.classList.add('hidden');
  updateLevel1Hud();
}

function playStepCompleteSound() {
  playStringTone(523.25, 0.55, -0.15);
  window.setTimeout(() => {
    playStringTone(659.25, 0.6, 0.15);
  }, 75);
}

function playLevelCompleteFanfare() {
  const notes = [392, 493.88, 587.33, 783.99];
  notes.forEach((freq, idx) => {
    window.setTimeout(() => {
      playStringTone(freq, 0.72, -0.45 + idx * 0.3);
    }, idx * 105);
  });
}

function showLevelCompleteModal() {
  const lvl = getCurrentLevel();
  const hasNext = levelState.currentIndex < LEVELS.length - 1;

  if (ui.levelCompleteRibbon) {
    ui.levelCompleteRibbon.textContent = hasNext ? `LEVEL ${lvl.id} COMPLETE!` : 'VICTORY! ALL LEVELS COMPLETE!';
  }
  if (ui.levelCompleteIntro) {
    ui.levelCompleteIntro.textContent = lvl.introText;
  }
  if (ui.levelCompleteSkills) {
    const ratioList = lvl.requiredRatios.map((r) => r.label).join(', ');
    ui.levelCompleteSkills.innerHTML =
      lvl.id === 1
        ? `<li>&#10003; Movement &amp; Jump</li><li>&#10003; Pigment Shift</li><li>&#10003; ${lvl.requiredPairs} Node Pair</li><li>&#10003; Ratios (${ratioList})</li>`
        : `<li>&#10003; Unstable Tiles</li><li>&#10003; Pigment Shift</li><li>&#10003; ${lvl.requiredPairs} Node Pairs</li><li>&#10003; Ratios (${ratioList})</li>`;
  }
  if (ui.nextLevelBtn) {
    ui.nextLevelBtn.style.display = hasNext ? 'inline-flex' : 'none';
  }
  if (ui.replayLevelBtn) {
    ui.replayLevelBtn.textContent = `Retry Lvl ${lvl.id}`;
  }

  ui.levelCompleteScreen?.classList.remove('hidden');
  playLevelCompleteFanfare();
}

function updateLevel1Hud() {
  const lvl = getCurrentLevel();
  const showGuide =
    game.state === GameState.PLAYING && !levelState.freePlay && level1.active && !level1.completed;
  const showTarget =
    game.state === GameState.PLAYING && (levelState.freePlay || lvl.id > 1 || !level1.active || level1.step >= 3);

  ui.levelGuideBar?.classList.toggle('hidden', !showGuide);
  ui.levelGuideBar?.classList.toggle('below-target', showGuide && showTarget);
  ui.targetRatioBar?.classList.toggle('hidden', !showTarget);
  ui.pigmentBar?.classList.toggle('guide-pulse', showGuide && lvl.id === 1 && level1.step === 1);

  if (ui.guideBadge) {
    const badgeLabel = `${lvl.badge} · ${lvl.name}`;
    if (ui.guideBadge.textContent !== badgeLabel) {
      ui.guideBadge.textContent = badgeLabel;
    }
  }

  if (!showGuide) return;

  if (lvl.id > 1) {
    const pairsDone = Math.min(lvl.requiredPairs, getActiveSectionCount());
    const ratiosDone = Math.min(lvl.requiredRatios.length, ratioChallenge.solvedCount);
    const msg =
      ratiosDone < lvl.requiredRatios.length
        ? `Watch unstable floor tiles! Link ${lvl.requiredPairs} pairs & lock all ${lvl.requiredRatios.length} ratios!`
        : pairsDone < lvl.requiredPairs
          ? `All ratios correct! Now link ${lvl.requiredPairs - pairsDone} more pigment pair!`
          : 'All Level 2 objectives complete!';
    if (ui.guideText && ui.guideText.textContent !== msg) ui.guideText.textContent = msg;

    const status = `Pairs ${pairsDone}/${lvl.requiredPairs} · Ratios ${ratiosDone}/${lvl.requiredRatios.length}`;
    if (ui.guideCheck && ui.guideCheck.textContent !== status) ui.guideCheck.textContent = status;

    for (const dot of ui.guideDots) {
      const idx = Number(dot.dataset.step);
      dot.classList.toggle('done', (idx < 2 && pairsDone >= lvl.requiredPairs) || (idx >= 2 && ratiosDone >= lvl.requiredRatios.length));
      dot.classList.toggle('active', !dot.classList.contains('done'));
    }
    return;
  }

  const stepDef = LEVEL1_STEPS[level1.step] || LEVEL1_STEPS[0];
  if (ui.guideText && ui.guideText.textContent !== stepDef.text) {
    ui.guideText.textContent = stepDef.text;
  }

  let checkLabel = '';
  if (level1.step === 0) {
    const moved = level1.distanceWalked >= 70;
    checkLabel = `Move ${moved ? '✓' : '○'} · Jump ${level1.didJump ? '✓' : '○'}`;
  } else if (level1.step === 1) {
    checkLabel = `Shift ${level1.didShiftPigment ? '✓' : '○'}`;
  } else if (level1.step === 2) {
    checkLabel = `Pair ${getActiveSectionCount()}/${lvl.requiredPairs}`;
  } else {
    checkLabel = `Ratios ${Math.min(lvl.requiredRatios.length, ratioChallenge.solvedCount)}/${lvl.requiredRatios.length}`;
  }
  if (ui.guideCheck && ui.guideCheck.textContent !== checkLabel) {
    ui.guideCheck.textContent = checkLabel;
  }

  for (const dot of ui.guideDots) {
    const idx = Number(dot.dataset.step);
    dot.classList.toggle('done', idx < level1.step);
    dot.classList.toggle('active', idx === level1.step);
  }
}

function advanceLevel1Step(completedLabel) {
  const p = game.player;
  spawnColorBurst(p.x, p.y - p.h - 10, '#ffe366', 12);
  spawnFloatingText(p.x, p.y - p.h - 24, completedLabel, '#ffe366');
  playStepCompleteSound();
  level1.step += 1;

  if (level1.step >= LEVEL1_STEPS.length) {
    level1.step = LEVEL1_STEPS.length;
    level1.completeDelayTimer = 1.05;
  }
  updateLevel1Hud();
}

function updateLevel1(dt) {
  if (game.state !== GameState.PLAYING || levelState.freePlay || !level1.active || level1.completed) {
    return;
  }

  if (levelState.allRatiosBannerTimer > 0) {
    levelState.allRatiosBannerTimer = Math.max(0, levelState.allRatiosBannerTimer - dt);
  }

  if (level1.completeDelayTimer > 0) {
    level1.completeDelayTimer -= dt;
    if (level1.completeDelayTimer <= 0) {
      level1.completed = true;
      level1.active = false;
      clearInput();
      updateLevel1Hud();
      showLevelCompleteModal();
    }
    return;
  }

  const lvl = getCurrentLevel();

  // Level 2+ objective completion check
  if (lvl.id > 1) {
    const pairsDone = getActiveSectionCount() >= lvl.requiredPairs;
    const ratiosDone = ratioChallenge.solvedCount >= lvl.requiredRatios.length;
    if (pairsDone && ratiosDone) {
      level1.completeDelayTimer = 1.1;
    } else {
      updateLevel1Hud();
    }
    return;
  }

  if (level1.step === 0) {
    if (Math.abs(game.player.vx) > 20) {
      level1.distanceWalked += Math.abs(game.player.vx) * dt;
    }
    if (level1.distanceWalked >= 70 && level1.didJump) {
      advanceLevel1Step('MOVEMENT ✓');
    } else {
      updateLevel1Hud();
    }
  } else if (level1.step === 1 && level1.didShiftPigment) {
    advanceLevel1Step('PIGMENT SHIFT ✓');
  } else if (level1.step === 2 && getActiveSectionCount() >= lvl.requiredPairs) {
    advanceLevel1Step('NODE LINKED ✓');
  } else if (level1.step === 3) {
    if (ratioChallenge.solvedCount >= lvl.requiredRatios.length && getActiveSectionCount() >= lvl.requiredPairs) {
      advanceLevel1Step('ALL RATIOS ✓');
    } else {
      updateLevel1Hud();
    }
  }
}

function updateRatioChallengeHud() {
  if (!ui.targetRatioBar) return;

  const activeList = getActiveTargetList();
  const target = getCurrentTarget();
  const evalResult = evaluateTargetRatio(monochord.bridgeRatio, target);

  if (ui.targetRatioValue && ui.targetRatioValue.textContent !== target.label) {
    ui.targetRatioValue.textContent = target.label;
  }
  if (ui.targetRatioName && ui.targetRatioName.textContent !== target.name) {
    ui.targetRatioName.textContent = target.name;
  }
  if (ui.targetMeterFill) {
    ui.targetMeterFill.style.width = `${evalResult.accuracy}%`;
  }

  let hintText;
  if (ratioChallenge.nextTargetCooldown > 0) {
    hintText = `★ Exact ${ratioChallenge.lastMatchedText}!`;
  } else if (evalResult.isExact) {
    hintText = 'Hold · Locking…';
  } else if (evalResult.direction === 'right') {
    hintText = 'Move Right →';
  } else {
    hintText = '← Move Left';
  }

  if (ui.targetHint && ui.targetHint.textContent !== hintText) {
    ui.targetHint.textContent = hintText;
  }

  const progText = ratioChallenge.allSolved
    ? `${activeList.length}/${activeList.length} ★`
    : `${Math.min(activeList.length, ratioChallenge.solvedCount)}/${activeList.length}`;
  if (ui.targetProgress && ui.targetProgress.textContent !== progText) {
    ui.targetProgress.textContent = progText;
  }

  ui.targetRatioBar.classList.toggle(
    'matched',
    ratioChallenge.nextTargetCooldown > 0 || evalResult.isExact
  );
}

function resetRatioChallenge() {
  ratioChallenge.index = 0;
  ratioChallenge.solvedCount = 0;
  ratioChallenge.holdTimer = 0;
  ratioChallenge.matchedBannerTimer = 0;
  ratioChallenge.nextTargetCooldown = 0;
  ratioChallenge.allSolved = false;
  ratioChallenge.shockwaveAlpha = 0;
  updateRatioChallengeHud();
}

function updateRatioChallenge(dt) {
  // Expand golden shockwave ring after an exact ratio lock
  if (ratioChallenge.shockwaveAlpha > 0) {
    ratioChallenge.shockwaveRadius += dt * 165;
    ratioChallenge.shockwaveAlpha = Math.max(0, ratioChallenge.shockwaveAlpha - dt * 1.45);
  }

  if (ratioChallenge.matchedBannerTimer > 0) {
    ratioChallenge.matchedBannerTimer = Math.max(0, ratioChallenge.matchedBannerTimer - dt);
  }

  if (game.state !== GameState.PLAYING) {
    ratioChallenge.islandSyncActive = false;
    return;
  }

  // 1. Fine-tune bridge division with keyboard [ / ] anywhere on screen
  if (input.bridgeLeft || input.bridgeRight) {
    const dir = (input.bridgeRight ? 1 : 0) - (input.bridgeLeft ? 1 : 0);
    if (dir !== 0) {
      monochord.bridgeRatio = Math.max(
        monochord.minRatio,
        Math.min(monochord.maxRatio, monochord.bridgeRatio + dir * 0.28 * dt)
      );
    }
  }

  // 2. Movement-based bridge adjustment while walking on the Center Island!
  const p = game.player;
  const onCenterIsland = p.grounded && p.groundPlatform && p.groundPlatform.id === 'center-island';
  ratioChallenge.islandSyncActive = onCenterIsland && !monochord.isDraggingBridge && !input.bridgeLeft && !input.bridgeRight;

  if (ratioChallenge.islandSyncActive && Math.abs(p.vx) > 6) {
    const island = p.groundPlatform;
    const norm = Math.max(0, Math.min(1, (p.x - (island.x + 22)) / (island.w - 44)));
    const targetRatio = monochord.minRatio + norm * (monochord.maxRatio - monochord.minRatio);
    monochord.bridgeRatio += (targetRatio - monochord.bridgeRatio) * Math.min(1, dt * 14);
  }

  // 3. Cooldown after matching before advancing to the next ratio challenge
  const activeList = getActiveTargetList();
  if (ratioChallenge.nextTargetCooldown > 0) {
    ratioChallenge.nextTargetCooldown -= dt;
    if (ratioChallenge.nextTargetCooldown <= 0) {
      ratioChallenge.index = (ratioChallenge.index + 1) % activeList.length;
      ratioChallenge.holdTimer = 0;
    }
    updateRatioChallengeHud();
    return;
  }

  // 4. Exact ratio detection with crisp hold-to-lock resonance ring
  const target = getCurrentTarget();
  const evalResult = evaluateTargetRatio(monochord.bridgeRatio, target);

  if (evalResult.isExact) {
    ratioChallenge.holdTimer += dt;
    if (ratioChallenge.holdTimer >= ratioChallenge.holdRequired) {
      monochord.bridgeRatio = target.ratio;
      ratioChallenge.holdTimer = 0;
      ratioChallenge.lastMatchedText = `${target.label}`;
      ratioChallenge.matchedBannerTimer = 1.9;
      ratioChallenge.nextTargetCooldown = 1.45;
      ratioChallenge.shockwaveRadius = 12;
      ratioChallenge.shockwaveAlpha = 1;

      if (ratioChallenge.solvedCount < activeList.length) {
        ratioChallenge.solvedCount += 1;
        if (ratioChallenge.solvedCount === activeList.length) {
          ratioChallenge.allSolved = true;
          levelState.allRatiosCelebrated = true;
          levelState.allRatiosBannerTimer = 2.6;
          spawnFloatingText(GAME_WIDTH / 2, monochord.y - 78, 'ALL REQUIRED RATIOS CORRECT! ★', '#ffe366');
          playLevelCompleteFanfare();
        }
      }

      const bx = getBridgeX();
      spawnColorBurst(bx, monochord.y, '#ffe366', 18);
      spawnColorBurst(bx, monochord.y, '#3de085', 10);
      spawnRippleRing(bx, monochord.y, '#ffe366', 64);
      pluckSegment('both', 1.15, 0.5, true);

      if (ratioChallenge.allSolved) {
        level1.didLockRatio = true;
      }
    }
  } else {
    ratioChallenge.holdTimer = Math.max(0, ratioChallenge.holdTimer - dt * 2.2);
  }

  updateRatioChallengeHud();
}

const jungleAmbience = {
  active: false,
  windGain: null,
  windSource: null,
  chirpTimer: 1.5,
};

function startJungleAmbience() {
  if (jungleAmbience.active || !monochord.soundEnabled) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;

  // Soft filtered wind / leaf rustle using looping noise buffer
  const bufferSize = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < bufferSize; i += 1) {
    const white = Math.random() * 2 - 1;
    data[i] = (lastOut + 0.04 * white) / 1.04;
    lastOut = data[i];
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(420, ctx.currentTime);
  filter.Q.setValueAtTime(0.7, ctx.currentTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.035, ctx.currentTime);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();

  jungleAmbience.windSource = source;
  jungleAmbience.windGain = gain;
  jungleAmbience.active = true;
}

function stopJungleAmbience() {
  if (!jungleAmbience.active) return;
  try {
    jungleAmbience.windSource?.stop();
  } catch {
    // Ignore if already stopped
  }
  jungleAmbience.windSource = null;
  jungleAmbience.windGain = null;
  jungleAmbience.active = false;
}

function playJungleChirp() {
  const ctx = ensureAudioContext();
  if (!ctx || !monochord.soundEnabled) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const base = 1100 + Math.random() * 750;

  osc.type = 'sine';
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.exponentialRampToValueAtTime(base * 1.38, now + 0.06);
  osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.14);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.025, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

  osc.connect(gain);
  if (ctx.createStereoPanner) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime((Math.random() - 0.5) * 1.4, now);
    gain.connect(panner);
    panner.connect(ctx.destination);
  } else {
    gain.connect(ctx.destination);
  }

  osc.start(now);
  osc.stop(now + 0.18);
}

function playJumpSound() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(240, now);
  osc.frequency.exponentialRampToValueAtTime(520, now + 0.11);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.09, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.14);
}

function ensureAudioContext() {
  if (!monochord.soundEnabled) return null;
  if (!monochord.audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    monochord.audioCtx = new AudioCtx();
  }
  if (monochord.audioCtx.state === 'suspended') {
    monochord.audioCtx.resume().catch(() => {});
  }
  return monochord.audioCtx;
}

function playStringTone(frequency, strength = 0.85, pan = 0) {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const duration = Math.max(0.55, Math.min(1.6, 360 / frequency));

  // Fundamental warm triangle wave + gentle octave overtone
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();
  const overtoneGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(frequency, now);

  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(frequency * 2, now);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(3600, frequency * 6), now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(420, frequency * 1.8), now + duration);

  const peak = 0.16 * Math.min(1, Math.max(0.2, strength));
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  overtoneGain.gain.setValueAtTime(0.26, now);
  overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.6);

  osc1.connect(filter);
  osc2.connect(overtoneGain);
  overtoneGain.connect(filter);

  if (ctx.createStereoPanner) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, now);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(ctx.destination);
  } else {
    filter.connect(gain);
    gain.connect(ctx.destination);
  }

  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + duration + 0.04);
  osc2.stop(now + duration + 0.04);
}

function pluckSegment(side, strength = 1, relativeX = 0.5, playAudio = true) {
  const metrics = computeMonochordMetrics(monochord.bridgeRatio);
  const bx = getBridgeX();

  if (side === 'left' || side === 'both') {
    monochord.left.amp = Math.max(monochord.left.amp, 20 * strength);
    monochord.left.glow = 1;
    monochord.left.pluckX = side === 'left' ? relativeX : 0.5;
    const sparkX = monochord.x1 + (bx - monochord.x1) * monochord.left.pluckX;
    spawnColorBurst(sparkX, monochord.y, '#54e8ff', 7);
    if (playAudio) playStringTone(metrics.freqLeft, strength * 0.85, -0.35);
  }

  if (side === 'right' || side === 'both') {
    monochord.right.amp = Math.max(monochord.right.amp, 20 * strength);
    monochord.right.glow = 1;
    monochord.right.pluckX = side === 'right' ? relativeX : 0.5;
    const sparkX = bx + (monochord.x2 - bx) * monochord.right.pluckX;
    spawnColorBurst(sparkX, monochord.y, '#ff77c6', 7);
    if (playAudio) playStringTone(metrics.freqRight, strength * 0.85, 0.35);
  }

  game.stringHueShift += 28;
}

function setBridgeRatio(nextRatio, shouldSnap = true, pluckAfter = true) {
  let target = Math.max(monochord.minRatio, Math.min(monochord.maxRatio, nextRatio));

  if (shouldSnap) {
    for (const tick of HARMONIC_TICKS) {
      if (Math.abs(target - tick.ratio) < 0.022) {
        target = tick.ratio;
        break;
      }
    }
  }

  monochord.bridgeRatio = target;
  updateMonochordHud();

  if (pluckAfter) {
    pluckSegment('both', 0.88, 0.5, true);
  }
}

function updateMonochord(dt) {
  const metrics = computeMonochordMetrics(monochord.bridgeRatio);

  // Shorter segments oscillate noticeably faster, matching real string physics
  const leftSpeed = 24 + (metrics.freqLeft / BASE_FREQUENCY_HZ) * 14;
  const rightSpeed = 24 + (metrics.freqRight / BASE_FREQUENCY_HZ) * 14;

  monochord.left.phase += leftSpeed * dt;
  monochord.right.phase += rightSpeed * dt;

  monochord.left.amp = Math.max(0, monochord.left.amp * Math.exp(-3.1 * dt) - dt * 0.8);
  monochord.right.amp = Math.max(0, monochord.right.amp * Math.exp(-3.1 * dt) - dt * 0.8);

  monochord.left.glow = Math.max(0, monochord.left.glow - dt * 1.6);
  monochord.right.glow = Math.max(0, monochord.right.glow - dt * 1.6);
}

/* -------------------------------------------------------------------------- */
/*                             Helpers & Effects                              */
/* -------------------------------------------------------------------------- */

function approach(current, target, maxDelta) {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return target;
}

function isJumpKey(code) {
  return code === 'Space' || code === 'ArrowUp' || code === 'KeyW';
}

function spawnDustBurst(x, y, count, color = '#e8fff0', spreadX = 95, upward = 60) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.PI + (Math.random() - 0.5) * 2.2;
    const speed = 22 + Math.random() * spreadX;
    fxParticles.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y - 2 - Math.random() * 4,
      vx: Math.cos(angle) * speed * 0.65,
      vy: -20 - Math.random() * upward,
      radius: 3.5 + Math.random() * 4.5,
      life: 0,
      maxLife: 0.28 + Math.random() * 0.2,
      color,
      gravity: 160,
    });
  }
}

function spawnColorBurst(x, y, color, count = 10) {
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
    const speed = 52 + Math.random() * 88;
    fxParticles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 28,
      radius: 2.8 + Math.random() * 3,
      life: 0,
      maxLife: 0.32 + Math.random() * 0.18,
      color,
      gravity: 210,
    });
  }
}

function playNodeActivateSound(baseFreq, pan = 0) {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(baseFreq * 0.85, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.08);
  osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.16);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.16, now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

  osc.connect(gain);
  if (ctx.createStereoPanner) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, now);
    gain.connect(panner);
    panner.connect(ctx.destination);
  } else {
    gain.connect(ctx.destination);
  }

  osc.start(now);
  osc.stop(now + 0.3);
}

function playPairConnectSound(baseFreq) {
  playStringTone(baseFreq, 0.85, -0.35);
  window.setTimeout(() => {
    playStringTone(baseFreq * 1.25, 0.7, 0);
  }, 60);
  window.setTimeout(() => {
    playStringTone(baseFreq * 1.5, 0.78, 0.35);
  }, 120);
}

function spawnFloatingText(x, y, text, color = '#fff9de') {
  floatingTexts.push({
    x,
    y,
    text,
    color,
    life: 0,
    maxLife: 1.05,
  });
}

function spawnRippleRing(x, y, color, maxRadius = 46) {
  rippleRings.push({
    x,
    y,
    color,
    radius: 10,
    maxRadius,
    life: 0,
    maxLife: 0.52,
  });
}

function spawnEnergyBeam(fromX, fromY, toX, toY, color) {
  energyBeams.push({
    fromX,
    fromY,
    toX,
    toY,
    color,
    life: 0,
    maxLife: 0.42,
  });
}

function triggerTongueZap(targetX, targetY, color) {
  tongueZap.active = true;
  tongueZap.targetX = targetX;
  tongueZap.targetY = targetY;
  tongueZap.color = color;
  tongueZap.timer = tongueZap.duration;

  // Orient chameleon toward the zapped node with a joyful squash-pop
  if (Math.abs(targetX - game.player.x) > 4) {
    game.player.facing = targetX >= game.player.x ? 1 : -1;
  }
  game.player.scaleX = 1.18;
  game.player.scaleY = 0.85;
}

function updateFxParticles(dt) {
  for (let i = fxParticles.length - 1; i >= 0; i -= 1) {
    const p = fxParticles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      fxParticles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  for (let i = floatingTexts.length - 1; i >= 0; i -= 1) {
    const ft = floatingTexts[i];
    ft.life += dt;
    ft.y -= 28 * dt;
    if (ft.life >= ft.maxLife) floatingTexts.splice(i, 1);
  }

  for (let i = rippleRings.length - 1; i >= 0; i -= 1) {
    const r = rippleRings[i];
    r.life += dt;
    const progress = r.life / r.maxLife;
    r.radius = 10 + (r.maxRadius - 10) * (1 - Math.pow(1 - progress, 2));
    if (r.life >= r.maxLife) rippleRings.splice(i, 1);
  }

  for (let i = energyBeams.length - 1; i >= 0; i -= 1) {
    const b = energyBeams[i];
    b.life += dt;
    if (b.life >= b.maxLife) energyBeams.splice(i, 1);
  }

  if (tongueZap.active) {
    tongueZap.timer -= dt;
    if (tongueZap.timer <= 0) {
      tongueZap.active = false;
    }
  }
}

/* -------------------------------------------------------------------------- */
/*                       Pigment Nodes & String Sections                      */
/* -------------------------------------------------------------------------- */

function getNodeById(id) {
  return PIGMENT_NODES.find((node) => node.id === id) || null;
}

function getActiveSectionCount() {
  return pigmentState.sections.filter((s) => s.active).length;
}

function resetPigmentPuzzle(withBurst = false) {
  pigmentState.selectedNodeId = null;
  pigmentState.allConnected = false;
  pigmentState.celebrationTimer = 0;

  for (const node of PIGMENT_NODES) {
    node.connected = false;
    node.pulse = 0;
    node.cooldown = 0;
  }

  for (const section of pigmentState.sections) {
    section.active = false;
    section.flash = 0;
  }

  if (withBurst) {
    spawnColorBurst(GAME_WIDTH / 2, monochord.y, CHAMELEON_PALETTES[game.player.paletteIndex].body, 12);
    playStringTone(BASE_FREQUENCY_HZ * 1.5, 0.45, 0);
  }
  updateHud();
}

function setPigment(index, withFeedback = true) {
  const safeIndex = ((index % CHAMELEON_PALETTES.length) + CHAMELEON_PALETTES.length) % CHAMELEON_PALETTES.length;
  game.player.paletteIndex = safeIndex;
  game.stringHueShift += 45;

  const pal = CHAMELEON_PALETTES[safeIndex];
  if (withFeedback) {
    spawnColorBurst(game.player.x, game.player.y - game.player.h * 0.5, pal.body, 8);
    // Soft harmonic ping hinting at the shifted pigment
    monochord.left.glow = Math.max(monochord.left.glow, 0.55);
    monochord.right.glow = Math.max(monochord.right.glow, 0.55);
    playStringTone(pal.freq, 0.42, 0);
    if (game.state === GameState.PLAYING && level1.active && level1.step === 1) {
      level1.didShiftPigment = true;
    }
  }
  updateHud();
}

function findNearestInteractableNode() {
  const p = game.player;
  const pCenterY = p.y - p.h * 0.5;
  let best = null;
  let bestDist = NODE_INTERACT_RADIUS;

  for (const node of PIGMENT_NODES) {
    if (node.connected || node.cooldown > 0) continue;
    const d = Math.hypot(p.x - node.x, pCenterY - node.y);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

function connectPigmentPair(nodeA, nodeB) {
  nodeA.connected = true;
  nodeB.connected = true;
  nodeA.pulse = 1;
  nodeB.pulse = 1;
  pigmentState.selectedNodeId = null;

  const pigmentIndex = nodeA.pigment;
  const pal = CHAMELEON_PALETTES[pigmentIndex];
  const section = pigmentState.sections[pigmentIndex];
  if (section) {
    section.active = true;
    section.flash = 1;
  }

  const secMidRatio = (section.start + section.end) * 0.5;
  const secX = monochord.x1 + (monochord.x2 - monochord.x1) * secMidRatio;

  // Celebratory bursts, ripples, energy comets, and floating callout!
  spawnColorBurst(nodeA.x, nodeA.y, pal.body, 14);
  spawnColorBurst(nodeB.x, nodeB.y, pal.body, 14);
  spawnRippleRing(nodeA.x, nodeA.y, pal.body, 54);
  spawnRippleRing(nodeB.x, nodeB.y, pal.body, 54);
  spawnEnergyBeam(nodeA.x, nodeA.y, secX, monochord.y, pal.body);
  spawnEnergyBeam(nodeB.x, nodeB.y, secX, monochord.y, pal.body);
  spawnFloatingText(nodeB.x, nodeB.y - 22, `${pal.name.toUpperCase()} LINKED!`, pal.body);
  spawnFloatingText(secX, monochord.y - 36, `SECTION ${pigmentIndex + 1} ON`, '#fff9de');

  spawnColorBurst(secX, monochord.y, pal.body, 14);

  // Pluck the vibrating monochord segment containing the newly activated section
  const bx = getBridgeX();
  pluckSegment(secX < bx ? 'left' : 'right', 1.0, 0.5, false);

  // Lush harmonic triad chime for successful pair activation!
  playPairConnectSound(pal.freq);

  // Happy chameleon jump-pop bounce
  game.player.scaleX = 1.2;
  game.player.scaleY = 0.84;

  if (level1.active && level1.step === 2) {
    level1.didLinkPair = true;
  }

  if (getActiveSectionCount() === pigmentState.sections.length) {
    pigmentState.allConnected = true;
    pigmentState.celebrationTimer = 2.6;
    pluckSegment('both', 1.15, 0.5, false);
    CHAMELEON_PALETTES.forEach((p, idx) => {
      window.setTimeout(() => {
        if (game.state === GameState.PLAYING) {
          playStringTone(p.freq, 0.65, -0.45 + idx * 0.3);
        }
      }, idx * 95);
    });
  }

  updateHud();
}

function interactWithNode(node, viaChameleon = true) {
  if (!node || node.connected) return;

  const pal = CHAMELEON_PALETTES[node.pigment];
  node.pulse = 1;
  node.cooldown = 0.45;

  if (viaChameleon) {
    triggerTongueZap(node.x, node.y, '#ff77aa');
  }

  // Shift chameleon & active string pigment to match the activated node
  setPigment(node.pigment, false);
  if (game.state === GameState.PLAYING && level1.active && level1.step === 1) {
    level1.didShiftPigment = true;
  }

  const selected = getNodeById(pigmentState.selectedNodeId);
  const pan = Math.max(-0.7, Math.min(0.7, (node.x - GAME_WIDTH / 2) / (GAME_WIDTH / 2)));

  if (!selected || selected.connected) {
    pigmentState.selectedNodeId = node.id;
    spawnColorBurst(node.x, node.y, pal.body, 9);
    spawnRippleRing(node.x, node.y, pal.body, 42);
    spawnFloatingText(node.x, node.y - 20, `${pal.name}!`, pal.body);
    playNodeActivateSound(pal.freq, pan);
    updateHud();
    return;
  }

  if (selected.id === node.id) {
    spawnColorBurst(node.x, node.y, pal.body, 6);
    spawnRippleRing(node.x, node.y, pal.body, 36);
    playNodeActivateSound(pal.freq, pan);
    return;
  }

  if (selected.pigment === node.pigment) {
    connectPigmentPair(selected, node);
  } else {
    pigmentState.selectedNodeId = node.id;
    spawnColorBurst(node.x, node.y, pal.body, 9);
    spawnRippleRing(node.x, node.y, pal.body, 42);
    spawnFloatingText(node.x, node.y - 20, `${pal.name}!`, pal.body);
    playNodeActivateSound(pal.freq, pan);
    updateHud();
  }
}

function updatePigmentNodes(dt) {
  const p = game.player;
  const pCenterY = p.y - p.h * 0.5;

  for (const node of PIGMENT_NODES) {
    node.pulse = Math.max(0, node.pulse - dt * 1.8);
    node.cooldown = Math.max(0, node.cooldown - dt);

    if (game.state === GameState.PLAYING && !node.connected && node.cooldown <= 0) {
      if (Math.hypot(p.x - node.x, pCenterY - node.y) < NODE_TOUCH_RADIUS) {
        interactWithNode(node, true);
      }
    }
  }

  for (const section of pigmentState.sections) {
    section.flash = Math.max(0, section.flash - dt * 1.4);
  }

  if (pigmentState.celebrationTimer > 0) {
    pigmentState.celebrationTimer = Math.max(0, pigmentState.celebrationTimer - dt);
  }
}

/* -------------------------------------------------------------------------- */
/*                                 UI & State                                 */
/* -------------------------------------------------------------------------- */

function updateMonochordHud() {
  const metrics = computeMonochordMetrics(monochord.bridgeRatio);
  if (ui.ratioValue && ui.ratioValue.textContent !== metrics.ratioLabel) {
    ui.ratioValue.textContent = metrics.ratioLabel;
  }
  if (ui.ratioInterval && ui.ratioInterval.textContent !== metrics.intervalName) {
    ui.ratioInterval.textContent = metrics.intervalName;
  }

  for (const btn of ui.presetButtons) {
    const presetRatio = parseFloat(btn.dataset.ratio || '0.5');
    btn.classList.toggle('active', Math.abs(monochord.bridgeRatio - presetRatio) < 0.015);
  }

  const count = getActiveSectionCount();
  const countText = `${count}/4`;
  if (ui.sectionsCount && ui.sectionsCount.textContent !== countText) {
    ui.sectionsCount.textContent = countText;
  }
  if (ui.sectionsBadge) {
    ui.sectionsBadge.classList.toggle('complete', count === pigmentState.sections.length);
  }
}

function updateHud() {
  const palette = CHAMELEON_PALETTES[game.player.paletteIndex];
  const nextHueText = palette.name;
  const nextStateText = game.player.animState.toUpperCase();

  if (ui.hueLabel && ui.hueLabel.textContent !== nextHueText) {
    ui.hueLabel.textContent = nextHueText;
  }
  if (ui.hudState && ui.hudState.textContent !== nextStateText) {
    ui.hudState.textContent = nextStateText;
  }
  for (const btn of ui.pigmentButtons) {
    btn.classList.toggle('active', Number(btn.dataset.pigment) === game.player.paletteIndex);
  }
  updateMonochordHud();
}

function clearInput() {
  input.left = false;
  input.right = false;
  input.jumpHeld = false;
  input.jumpBufferTimer = 0;
  input.bridgeLeft = false;
  input.bridgeRight = false;
  monochord.isDraggingBridge = false;
}

function setState(nextState) {
  game.state = nextState;

  ui.titleScreen?.classList.toggle('hidden', nextState !== GameState.TITLE);
  ui.instructionsScreen?.classList.toggle('hidden', nextState !== GameState.INSTRUCTIONS);
  ui.hudOverlay?.classList.toggle(
    'hidden',
    nextState !== GameState.PLAYING && nextState !== GameState.PAUSED
  );
  ui.pauseScreen?.classList.toggle('hidden', nextState !== GameState.PAUSED);
  ui.gameOverScreen?.classList.toggle('hidden', nextState !== GameState.GAME_OVER);

  if (nextState === GameState.TITLE) {
    resetPlayerToPerch();
    clearInput();
    ui.levelCompleteScreen?.classList.add('hidden');
  } else if (nextState === GameState.PAUSED || nextState === GameState.INSTRUCTIONS) {
    clearInput();
  }

  if (nextState === GameState.PLAYING) {
    updateHud();
    updateRatioChallengeHud();
  }
  updateLevel1Hud();
}

function resetPlayerToPerch(withBurst = false) {
  const p = game.player;
  p.x = GAME_WIDTH / 2;
  p.y = CENTER_ISLAND_Y;
  p.vx = 0;
  p.vy = 0;
  p.facing = 1;
  p.grounded = true;
  p.groundPlatform = PLATFORMS[3];
  p.coyoteTimer = PHYSICS.COYOTE_TIME;
  p.animState = AnimState.IDLE;
  p.walkCycle = 0;
  p.scaleX = 1;
  p.scaleY = 1;
  p.tilt = 0;

  if (withBurst) {
    spawnColorBurst(p.x, p.y - p.h * 0.5, CHAMELEON_PALETTES[p.paletteIndex].body);
  }
}

function startLevel(index = 0) {
  levelState.currentIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
  levelState.freePlay = false;
  levelState.allRatiosBannerTimer = 0;
  levelState.allRatiosCelebrated = false;

  const lvl = getCurrentLevel();
  initUnstableTiles(lvl);
  initUnstablePlatforms(lvl);
  resetThreat();
  resetPlayerToPerch(true);
  resetPigmentPuzzle(false);
  resetRatioChallenge();
  resetLevel1Guide(true);
  // Start Level 1 slightly offset from 1:1 so the player actively tunes the first ratio
  monochord.bridgeRatio = lvl.id === 1 ? 0.36 : 0.5;
  setState(GameState.PLAYING);
  pluckSegment('both', 0.72, 0.5, true);
}

function startGame() {
  startLevel(levelState.currentIndex || 0);
}

function openInstructions(fromState) {
  game.previousState = fromState;
  setState(GameState.INSTRUCTIONS);
}

function closeInstructions() {
  setState(game.previousState === GameState.PAUSED ? GameState.PAUSED : GameState.TITLE);
}

function cycleChameleonColor() {
  setPigment((game.player.paletteIndex + 1) % CHAMELEON_PALETTES.length, true);
}

/* -------------------------------------------------------------------------- */
/*                               Canvas & Events                              */
/* -------------------------------------------------------------------------- */

function getCanvasPointerPos(event) {
  const rect = game.canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * GAME_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * GAME_HEIGHT,
  };
}

function hitTestPigmentNode(px, py) {
  for (const node of PIGMENT_NODES) {
    if (Math.hypot(px - node.x, py - node.y) <= 22) {
      return node;
    }
  }
  return null;
}

function hitTestMonochord(px, py) {
  const bx = getBridgeX();
  const sy = monochord.y;

  // 1. Movable bridge peg handle (highest priority)
  if (Math.hypot(px - bx, py - sy) <= 22) {
    return { target: 'bridge', tickIndex: -1 };
  }

  // 2. Harmonic division tick beads resting on the rail just below the string
  const railY = sy + 20;
  if (Math.abs(py - railY) <= 13) {
    for (let i = 0; i < HARMONIC_TICKS.length; i += 1) {
      const tx = monochord.x1 + (monochord.x2 - monochord.x1) * HARMONIC_TICKS[i].ratio;
      if (Math.abs(px - tx) <= 14) {
        return { target: 'tick', tickIndex: i };
      }
    }
  }

  // 3. Left or right vibrating string segments
  if (px >= monochord.x1 - 6 && px <= monochord.x2 + 6 && Math.abs(py - sy) <= 24) {
    if (px < bx) {
      const rel = Math.max(0.08, Math.min(0.92, (px - monochord.x1) / Math.max(1, bx - monochord.x1)));
      return { target: 'left', tickIndex: -1, relX: rel };
    }
    const rel = Math.max(0.08, Math.min(0.92, (px - bx) / Math.max(1, monochord.x2 - bx)));
    return { target: 'right', tickIndex: -1, relX: rel };
  }

  return { target: null, tickIndex: -1 };
}

function updateCursorForHover() {
  if (!game.canvas) return;
  if (game.state !== GameState.PLAYING) {
    game.canvas.style.cursor = 'default';
    return;
  }

  if (monochord.isDraggingBridge || monochord.hoverTarget === 'bridge') {
    game.canvas.style.cursor = 'ew-resize';
  } else if (
    pigmentState.hoveredNodeId ||
    monochord.hoverTarget === 'left' ||
    monochord.hoverTarget === 'right' ||
    monochord.hoverTarget === 'tick'
  ) {
    game.canvas.style.cursor = 'pointer';
  } else {
    game.canvas.style.cursor = 'default';
  }
}

function resizeCanvas() {
  const { canvas, ctx } = game;
  if (!canvas || !ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(GAME_WIDTH * dpr);
  canvas.height = Math.round(GAME_HEIGHT * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function bindEvents() {
  window.addEventListener('resize', resizeCanvas);

  // Overlay button wiring
  document.getElementById('startBtn')?.addEventListener('click', startGame);
  document.getElementById('instructionsBtn')?.addEventListener('click', () => openInstructions(GameState.TITLE));
  document.getElementById('backBtn')?.addEventListener('click', closeInstructions);
  document.getElementById('instructionsStartBtn')?.addEventListener('click', startGame);
  document.getElementById('hudMenuBtn')?.addEventListener('click', () => setState(GameState.TITLE));
  document.getElementById('hudPauseBtn')?.addEventListener('click', () => {
    setState(game.state === GameState.PAUSED ? GameState.PLAYING : GameState.PAUSED);
  });
  document.getElementById('hudHelpBtn')?.addEventListener('click', () => openInstructions(GameState.PAUSED));
  document.getElementById('resumeBtn')?.addEventListener('click', () => setState(GameState.PLAYING));
  document.getElementById('pauseHelpBtn')?.addEventListener('click', () => openInstructions(GameState.PAUSED));
  document.getElementById('pauseMenuBtn')?.addEventListener('click', () => setState(GameState.TITLE));

  document.getElementById('hudResetBtn')?.addEventListener('click', () => {
    startLevel(levelState.currentIndex);
  });

  for (const chip of document.querySelectorAll('.level-chip')) {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.level-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      levelState.currentIndex = Number(chip.dataset.level || 0);
    });
  }

  document.getElementById('skipGuideBtn')?.addEventListener('click', skipLevel1Guide);

  document.getElementById('replayLevelBtn')?.addEventListener('click', () => {
    startLevel(levelState.currentIndex);
  });

  document.getElementById('nextLevelBtn')?.addEventListener('click', () => {
    startLevel(levelState.currentIndex + 1);
  });

  document.getElementById('retryLevelBtn')?.addEventListener('click', () => {
    startLevel(levelState.currentIndex);
  });

  document.getElementById('gameOverMenuBtn')?.addEventListener('click', () => {
    setState(GameState.TITLE);
  });

  document.getElementById('keepExploringBtn')?.addEventListener('click', () => {
    ui.levelCompleteScreen?.classList.add('hidden');
    levelState.freePlay = true;
    level1.active = false;
    level1.completed = true;
    updateLevel1Hud();
  });

  for (const btn of ui.pigmentButtons) {
    btn.addEventListener('click', () => {
      setPigment(Number(btn.dataset.pigment || 0), true);
    });
  }

  ui.hudSoundBtn?.addEventListener('click', () => {
    monochord.soundEnabled = !monochord.soundEnabled;
    ui.hudSoundBtn.setAttribute('aria-pressed', String(monochord.soundEnabled));
    ui.hudSoundBtn.innerHTML = monochord.soundEnabled ? '&#128266;' : '&#128263;';
    if (monochord.soundEnabled) {
      startJungleAmbience();
      pluckSegment('both', 0.55, 0.5, true);
    } else {
      stopJungleAmbience();
    }
  });

  for (const btn of ui.presetButtons) {
    btn.addEventListener('click', () => {
      const r = parseFloat(btn.dataset.ratio || '0.5');
      setBridgeRatio(r, false, true);
    });
  }

  // Interactive pointer events: pigment nodes + monochord strings/bridge/ticks
  game.canvas.addEventListener('pointerdown', (event) => {
    if (game.state !== GameState.PLAYING) return;
    ensureAudioContext();

    const pos = getCanvasPointerPos(event);

    // 1. Check pigment nodes first so clicking a color node always feels crisp
    const clickedNode = hitTestPigmentNode(pos.x, pos.y);
    if (clickedNode && !clickedNode.connected) {
      const distToPlayer = Math.hypot(game.player.x - clickedNode.x, game.player.y - game.player.h * 0.5 - clickedNode.y);
      interactWithNode(clickedNode, distToPlayer <= 220);
      return;
    }

    // 2. Monochord bridge, tick beads, and vibrating strings
    const hit = hitTestMonochord(pos.x, pos.y);

    if (hit.target === 'bridge') {
      monochord.isDraggingBridge = true;
      game.canvas.setPointerCapture?.(event.pointerId);
      updateCursorForHover();
      return;
    }

    if (hit.target === 'tick') {
      setBridgeRatio(HARMONIC_TICKS[hit.tickIndex].ratio, false, true);
      return;
    }

    if (hit.target === 'left' || hit.target === 'right') {
      if (event.shiftKey) {
        const rawRatio = (pos.x - monochord.x1) / (monochord.x2 - monochord.x1);
        setBridgeRatio(rawRatio, true, true);
      } else {
        pluckSegment(hit.target, 1.0, hit.relX, true);
      }
    }
  });

  game.canvas.addEventListener('pointermove', (event) => {
    if (game.state !== GameState.PLAYING) {
      monochord.hoverTarget = null;
      monochord.hoveredTickIndex = -1;
      pigmentState.hoveredNodeId = null;
      updateCursorForHover();
      return;
    }

    const pos = getCanvasPointerPos(event);

    if (monochord.isDraggingBridge) {
      const rawRatio = (pos.x - monochord.x1) / (monochord.x2 - monochord.x1);
      setBridgeRatio(rawRatio, true, false);
      updateCursorForHover();
      return;
    }

    const hoveredNode = hitTestPigmentNode(pos.x, pos.y);
    pigmentState.hoveredNodeId = hoveredNode && !hoveredNode.connected ? hoveredNode.id : null;

    const hit = hitTestMonochord(pos.x, pos.y);
    monochord.hoverTarget = hit.target;
    monochord.hoveredTickIndex = hit.tickIndex;
    updateCursorForHover();
  });

  const releaseBridge = () => {
    if (monochord.isDraggingBridge) {
      monochord.isDraggingBridge = false;
      pluckSegment('both', 0.85, 0.5, true);
      updateCursorForHover();
    }
  };
  game.canvas.addEventListener('pointerup', releaseBridge);
  game.canvas.addEventListener('pointercancel', releaseBridge);

  window.addEventListener('keydown', (event) => {
    const code = event.code;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      if (game.state === GameState.PLAYING) {
        event.preventDefault();
      }
    }

    if (code === 'Escape') {
      if (game.state === GameState.INSTRUCTIONS) {
        closeInstructions();
      } else if (game.state === GameState.PLAYING) {
        setState(GameState.PAUSED);
      } else if (game.state === GameState.PAUSED) {
        setState(GameState.PLAYING);
      }
      return;
    }

    if (code === 'KeyP') {
      if (game.state === GameState.PLAYING) {
        setState(GameState.PAUSED);
      } else if (game.state === GameState.PAUSED) {
        setState(GameState.PLAYING);
      }
      return;
    }

    if (game.state !== GameState.PLAYING) {
      return;
    }

    if (code === 'ArrowLeft' || code === 'KeyA') {
      input.left = true;
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      input.right = true;
    } else if (isJumpKey(code)) {
      if (!event.repeat) {
        input.jumpBufferTimer = PHYSICS.JUMP_BUFFER_TIME;
      }
      input.jumpHeld = true;
    } else if ((code === 'KeyC' || code === 'KeyE') && !event.repeat) {
      cycleChameleonColor();
    } else if (code === 'Digit1' && !event.repeat) {
      setPigment(0, true);
    } else if (code === 'Digit2' && !event.repeat) {
      setPigment(1, true);
    } else if (code === 'Digit3' && !event.repeat) {
      setPigment(2, true);
    } else if (code === 'Digit4' && !event.repeat) {
      setPigment(3, true);
    } else if (code === 'KeyR' && !event.repeat) {
      startLevel(levelState.currentIndex);
    } else if (code === 'KeyF' || code === 'Enter') {
      const nearby = findNearestInteractableNode();
      if (nearby) {
        interactWithNode(nearby, true);
      }
    } else if (code === 'BracketLeft') {
      input.bridgeLeft = true;
    } else if (code === 'BracketRight') {
      input.bridgeRight = true;
    }
  });

  window.addEventListener('keyup', (event) => {
    const code = event.code;

    if (code === 'ArrowLeft' || code === 'KeyA') {
      input.left = false;
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      input.right = false;
    } else if (code === 'BracketLeft') {
      input.bridgeLeft = false;
    } else if (code === 'BracketRight') {
      input.bridgeRight = false;
    } else if (isJumpKey(code)) {
      input.jumpHeld = false;
      if (game.state === GameState.PLAYING && game.player.vy < -160) {
        game.player.vy *= PHYSICS.JUMP_CUT_MULT;
      }
    }
  });

  window.addEventListener('blur', clearInput);
}

/* -------------------------------------------------------------------------- */
/*                       Physics, Grounding & Collision                       */
/* -------------------------------------------------------------------------- */

function getPlayerBounds(p) {
  return {
    left: p.x - p.w * 0.5,
    right: p.x + p.w * 0.5,
    top: p.y - p.h,
    bottom: p.y,
  };
}

function rectsOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function resolveHorizontalCollisions(p) {
  const halfW = p.w * 0.5;

  if (p.x - halfW < 4) {
    p.x = 4 + halfW;
    p.vx = 0;
  } else if (p.x + halfW > GAME_WIDTH - 4) {
    p.x = GAME_WIDTH - 4 - halfW;
    p.vx = 0;
  }

  const pBox = getPlayerBounds(p);
  for (const plat of PLATFORMS) {
    if (!plat.solid) continue;

    const platBox = {
      left: plat.x,
      right: plat.x + plat.w,
      top: plat.y,
      bottom: plat.y + plat.h,
    };

    if (!rectsOverlap(pBox, platBox)) continue;
    if (pBox.bottom <= platBox.top + 6) continue;

    if (p.vx > 0) {
      p.x = platBox.left - halfW;
      p.vx = 0;
    } else if (p.vx < 0) {
      p.x = platBox.right + halfW;
      p.vx = 0;
    }
  }
}

function resolveVerticalCollisions(p, prevBottom, prevTop) {
  const halfW = p.w * 0.5;
  p.grounded = false;
  p.groundPlatform = null;

  if (p.y - p.h < 0) {
    p.y = p.h;
    if (p.vy < 0) p.vy = 0;
  }

  for (const plat of PLATFORMS) {
    const platLeft = plat.x;
    const platRight = plat.x + plat.w;
    const platTop = plat.y;
    const platBottom = plat.y + plat.h;

    const overlapsX = p.x + halfW > platLeft + 2 && p.x - halfW < platRight - 2;
    if (!overlapsX) continue;

    if (p.vy >= 0 && prevBottom <= platTop + 8 && p.y >= platTop) {
      const up = unstablePlatforms.get(plat.id);
      if (up && up.state === 'broken') {
        continue;
      }
      // Allow falling cleanly through broken unstable floor tiles!
      if (plat.id === 'ground-floor' && !isFloorSolidUnderFootSpan(p.x - halfW + 7, p.x + halfW - 7)) {
        continue;
      }
      p.y = platTop;
      p.vy = 0;
      p.grounded = true;
      p.groundPlatform = plat;
      return;
    }

    if (plat.solid && p.vy < 0 && prevTop >= platBottom - 6 && p.y - p.h <= platBottom) {
      p.y = platBottom + p.h;
      p.vy = 0;
    }
  }
}

function executeJump(p) {
  p.vy = PHYSICS.JUMP_VELOCITY;
  p.grounded = false;
  p.groundPlatform = null;
  p.coyoteTimer = 0;
  input.jumpBufferTimer = 0;

  p.scaleX = 0.82;
  p.scaleY = 1.22;
  spawnDustBurst(p.x, p.y, 7, '#f2fff5', 110, 45);
  playJumpSound();
  if (level1.active && level1.step === 0) {
    level1.didJump = true;
  }
}

function updatePlayer(dt) {
  const p = game.player;
  const wasGrounded = p.grounded;
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  const accel = p.grounded ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
  const decel = p.grounded ? PHYSICS.GROUND_DECEL : PHYSICS.AIR_DECEL;
  if (moveDir !== 0) {
    p.vx = approach(p.vx, moveDir * PHYSICS.MOVE_SPEED, accel * dt);
    p.facing = moveDir;
  } else {
    p.vx = approach(p.vx, 0, decel * dt);
  }

  if (p.grounded) {
    p.coyoteTimer = PHYSICS.COYOTE_TIME;
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  }

  if (input.jumpBufferTimer > 0) {
    input.jumpBufferTimer = Math.max(0, input.jumpBufferTimer - dt);
  }

  if (input.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
    executeJump(p);
  }

  const gravityMult = p.vy > 0 ? PHYSICS.FALL_GRAVITY_MULT : 1;
  p.vy = Math.min(p.vy + PHYSICS.GRAVITY * gravityMult * dt, PHYSICS.MAX_FALL_SPEED);

  p.x += p.vx * dt;
  resolveHorizontalCollisions(p);

  const prevBottom = p.y;
  const prevTop = p.y - p.h;
  const impactSpeed = p.vy;
  p.y += p.vy * dt;
  resolveVerticalCollisions(p, prevBottom, prevTop);

  if (!wasGrounded && p.grounded) {
    const intensity = Math.min(1, impactSpeed / 560);
    p.scaleX = 1 + 0.24 * intensity;
    p.scaleY = 1 - 0.22 * intensity;
    spawnDustBurst(p.x, p.y, 6, '#e3ffe8', 95, 55);
  }

  // Pluck whichever side of the monochord the chameleon jumps through!
  const midYPrev = prevBottom - p.h * 0.5;
  const midYNow = p.y - p.h * 0.5;
  const inStringX = p.x >= monochord.x1 && p.x <= monochord.x2;
  const crossedString =
    (midYPrev <= monochord.y && midYNow >= monochord.y) ||
    (midYPrev >= monochord.y && midYNow <= monochord.y);
  if (inStringX && crossedString && Math.abs(p.vy) > 40) {
    const bx = getBridgeX();
    if (p.x < bx) {
      const rel = Math.max(0.1, Math.min(0.9, (p.x - monochord.x1) / Math.max(1, bx - monochord.x1)));
      pluckSegment('left', 0.95, rel, true);
    } else {
      const rel = Math.max(0.1, Math.min(0.9, (p.x - bx) / Math.max(1, monochord.x2 - bx)));
      pluckSegment('right', 0.95, rel, true);
    }
    cycleChameleonColor();
  }

  if (p.y > GAME_HEIGHT + 72) {
    resetPlayerToPerch(true);
  }

  if (!p.grounded) {
    p.animState = p.vy < 0 ? AnimState.JUMP : AnimState.FALL;
    p.walkCycle += dt * 4;
    p.tilt = approach(p.tilt, p.vy * 0.00028, dt * 6);
  } else if (Math.abs(p.vx) > 18) {
    p.animState = AnimState.RUN;
    p.walkCycle += dt * (Math.abs(p.vx) / 22);
    p.tilt = approach(p.tilt, 0.06, dt * 8);

    p.runDustTimer -= dt;
    if (p.runDustTimer <= 0) {
      p.runDustTimer = 0.16;
      spawnDustBurst(p.x - p.facing * 12, p.y, 1, 'rgba(232,255,235,0.85)', 36, 22);
    }
  } else {
    p.animState = AnimState.IDLE;
    p.walkCycle = approach(p.walkCycle, 0, dt * 8);
    p.tilt = approach(p.tilt, 0, dt * 9);
  }

  const springSpeed = 12 * dt;
  p.scaleX += (1 - p.scaleX) * springSpeed;
  p.scaleY += (1 - p.scaleY) * springSpeed;

  updateHud();
}

function updateVines(dt) {
  const p = game.player;
  const pCenterY = p.y - p.h * 0.5;
  const speedX = Math.abs(p.vx);

  for (const vine of VINES) {
    const springForce = -22 * vine.push;
    const damping = -4.2 * vine.pushVel;
    vine.pushVel += (springForce + damping) * dt;
    vine.push += vine.pushVel * dt;

    if (game.state === GameState.PLAYING && speedX > 25 && pCenterY <= vine.length + 12) {
      const tipSway = Math.sin(game.time * vine.speed + vine.phase) * vine.sway;
      const u = Math.max(0, Math.min(1, pCenterY / vine.length));
      const vineXAtPlayer = vine.x + (tipSway + vine.push) * u * u;
      if (Math.abs(p.x - vineXAtPlayer) < 20) {
        vine.pushVel += p.vx * 0.45 * dt * 10;
        vine.pushVel = Math.max(-95, Math.min(95, vine.pushVel));
      }
    }
  }
}

function updateAlertBanner() {
  if (!ui.alertBanner || !ui.alertText) return;

  if (game.state !== GameState.PLAYING) {
    ui.alertBanner.classList.add('hidden');
    return;
  }

  let message = '';
  if (threatState.level >= 65) {
    message = `WARNING: PREDATOR LOCKING ON (${Math.round(threatState.level)}%)!`;
  } else {
    const p = game.player;
    const onShakingPlatform = p.grounded && p.groundPlatform && unstablePlatforms.get(p.groundPlatform.id)?.state === 'shaking';
    const onShakingTile =
      p.grounded &&
      p.groundPlatform?.id === 'ground-floor' &&
      unstableTiles.some((t) => t.state === 'shaking' && p.x + p.w * 0.35 > t.x && p.x - p.w * 0.35 < t.x + t.w);

    if (onShakingPlatform || onShakingTile) {
      message = 'WARNING: UNSTABLE SURFACE COLLAPSING!';
    }
  }

  ui.alertBanner.classList.toggle('hidden', !message);
  if (message && ui.alertText.textContent !== message) {
    ui.alertText.textContent = message;
  }
}

function update(dt) {
  game.time += dt;
  if (game.state === GameState.PLAYING && monochord.soundEnabled) {
    startJungleAmbience();
    jungleAmbience.chirpTimer -= dt;
    if (jungleAmbience.chirpTimer <= 0) {
      jungleAmbience.chirpTimer = 3.2 + Math.random() * 4.5;
      playJungleChirp();
    }
  }
  updateFxParticles(dt);
  updateVines(dt);
  updateUnstableTiles(dt);
  updateUnstablePlatforms(dt);
  updatePredatorEyes(dt);
  updateMonochord(dt);
  updatePigmentNodes(dt);
  updateRatioChallenge(dt);
  updateLevel1(dt);
  updateAlertBanner();

  game.player.blinkTimer -= dt;
  if (game.player.blinkTimer < -0.14) {
    game.player.blinkTimer = 2.4 + (Math.sin(game.time * 1.7) + 1) * 1.2;
  }

  if (game.state === GameState.TITLE || game.state === GameState.INSTRUCTIONS) {
    game.stringHueShift += dt * 18;
    game.player.animState = AnimState.IDLE;
    return;
  }

  if (game.state !== GameState.PLAYING) {
    return;
  }

  updatePlayer(dt);
}

/* -------------------------------------------------------------------------- */
/*                         2D Cartoon Drawing Helpers                         */
/* -------------------------------------------------------------------------- */

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawLeaf(ctx, x, y, length, width, angle, fillColor, veinColor) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * 0.45, -width, length, 0);
  ctx.quadraticCurveTo(length * 0.45, width, 0, 0);
  ctx.closePath();

  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  if (veinColor) {
    ctx.beginPath();
    ctx.moveTo(length * 0.14, 0);
    ctx.lineTo(length * 0.8, 0);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = veinColor;
    ctx.stroke();
  }

  ctx.restore();
}

function drawFlower(ctx, x, y, size, petalColor) {
  ctx.save();
  ctx.translate(x, y);

  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * size * 0.65, Math.sin(a) * size * 0.65, size * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = petalColor;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = '#fff08a';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  ctx.restore();
}

function drawLeafCluster(ctx, cx, cy, circles, fillColor, highlightColor) {
  ctx.fillStyle = OUTLINE_COLOR;
  for (const [ox, oy, r] of circles) {
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, r + 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = fillColor;
  for (const [ox, oy, r] of circles) {
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = highlightColor;
  for (const [ox, oy, r] of circles) {
    if (oy <= 10) {
      ctx.beginPath();
      ctx.arc(cx + ox - r * 0.16, cy + oy - r * 0.22, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/* -------------------------------------------------------------------------- */
/*                           Background Art Layers                            */
/* -------------------------------------------------------------------------- */

function drawSkyAndSunbeams(ctx, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
  sky.addColorStop(0, '#105966');
  sky.addColorStop(0.28, '#28a898');
  sky.addColorStop(0.62, '#99f0b8');
  sky.addColorStop(0.84, '#fff19c');
  sky.addColorStop(1, '#ffd07a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  const sunGrad = ctx.createRadialGradient(480, 210, 12, 480, 210, 280);
  sunGrad.addColorStop(0, 'rgba(255, 252, 210, 0.92)');
  sunGrad.addColorStop(0.35, 'rgba(255, 238, 148, 0.45)');
  sunGrad.addColorStop(1, 'rgba(153, 240, 184, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.save();
  const beams = [
    { x: 180, w: 92, slant: 135, alpha: 0.13 },
    { x: 380, w: 128, slant: 120, alpha: 0.18 },
    { x: 560, w: 78, slant: 105, alpha: 0.12 },
    { x: 700, w: 86, slant: 95, alpha: 0.09 },
  ];
  for (let i = 0; i < beams.length; i += 1) {
    const b = beams[i];
    const pulse = 0.78 + Math.sin(t * 0.9 + i * 1.4) * 0.22;
    const beamGrad = ctx.createLinearGradient(b.x, 0, b.x + b.slant, GAME_HEIGHT);
    beamGrad.addColorStop(0, `rgba(255, 252, 200, ${(b.alpha * pulse).toFixed(3)})`);
    beamGrad.addColorStop(1, 'rgba(255, 252, 200, 0)');

    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(b.x, 0);
    ctx.lineTo(b.x + b.w, 0);
    ctx.lineTo(b.x + b.w + b.slant + 70, GAME_HEIGHT);
    ctx.lineTo(b.x + b.slant - 20, GAME_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawDistantHillsAndWaterfall(ctx, t) {
  ctx.fillStyle = '#38a693';
  ctx.beginPath();
  ctx.moveTo(0, 410);
  ctx.quadraticCurveTo(160, 290, 340, 355);
  ctx.quadraticCurveTo(480, 260, 625, 345);
  ctx.quadraticCurveTo(800, 275, 960, 370);
  ctx.lineTo(960, GAME_HEIGHT);
  ctx.lineTo(0, GAME_HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  const wfGrad = ctx.createLinearGradient(480, 290, 480, 500);
  wfGrad.addColorStop(0, 'rgba(186, 255, 255, 0.72)');
  wfGrad.addColorStop(1, 'rgba(116, 240, 232, 0.22)');
  ctx.fillStyle = wfGrad;
  ctx.beginPath();
  ctx.moveTo(458, 305);
  ctx.quadraticCurveTo(480, 300, 504, 305);
  ctx.lineTo(524, GAME_HEIGHT);
  ctx.lineTo(440, GAME_HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i += 1) {
    const sx = 464 + i * 11;
    const offset = (t * 90 + i * 48) % 150;
    ctx.beginPath();
    ctx.moveTo(sx, 315 + offset);
    ctx.lineTo(sx, 345 + offset);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#25876f';
  ctx.beginPath();
  ctx.moveTo(0, 430);
  ctx.quadraticCurveTo(185, 345, 380, 412);
  ctx.quadraticCurveTo(480, 442, 600, 404);
  ctx.quadraticCurveTo(800, 336, 960, 416);
  ctx.lineTo(960, GAME_HEIGHT);
  ctx.lineTo(0, GAME_HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1f7761';
  const hillBushes = [
    [130, 418, 42],
    [172, 412, 34],
    [220, 424, 28],
    [740, 416, 46],
    [792, 408, 36],
    [838, 422, 30],
    [350, 426, 26],
    [618, 426, 30],
  ];
  for (const [bx, by, r] of hillBushes) {
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const mist = ctx.createLinearGradient(0, 400, 0, GAME_HEIGHT);
  mist.addColorStop(0, 'rgba(196, 255, 224, 0)');
  mist.addColorStop(0.65, 'rgba(196, 255, 224, 0.25)');
  mist.addColorStop(1, 'rgba(148, 250, 210, 0.5)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 400, GAME_WIDTH, 140);
}

function drawTreeTrunk(ctx, x, topY, baseW, topW, curve, fillColor, shadeColor) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - baseW / 2, GAME_HEIGHT + 20);
  ctx.quadraticCurveTo(x - baseW * 0.35 + curve, (topY + GAME_HEIGHT) / 2, x - topW / 2, topY);
  ctx.lineTo(x + topW / 2, topY);
  ctx.quadraticCurveTo(x + baseW * 0.35 + curve, (topY + GAME_HEIGHT) / 2, x + baseW / 2, GAME_HEIGHT + 20);
  ctx.closePath();

  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - topW * 0.12, topY + 20);
  ctx.quadraticCurveTo(x - baseW * 0.08 + curve, (topY + GAME_HEIGHT) / 2, x - baseW * 0.14, GAME_HEIGHT);
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = shadeColor;
  ctx.stroke();

  ctx.restore();
}

function drawJungleTrees(ctx, t) {
  const sway = Math.sin(t * 0.9) * 3;

  drawTreeTrunk(ctx, 56, 70, 96, 60, 22, '#69432d', '#8c5d41');
  drawTreeTrunk(ctx, 180, 140, 56, 36, -12, '#5a3a29', '#78503a');
  drawTreeTrunk(ctx, 904, 70, 102, 62, -24, '#69432d', '#8c5d41');
  drawTreeTrunk(ctx, 778, 138, 58, 38, 14, '#5a3a29', '#78503a');

  ctx.save();
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.lineCap = 'round';
  ctx.lineWidth = 28;
  ctx.beginPath();
  ctx.moveTo(30, 188);
  ctx.quadraticCurveTo(150, 220, 290, 272);
  ctx.stroke();
  ctx.lineWidth = 21;
  ctx.strokeStyle = '#754b32';
  ctx.stroke();

  ctx.lineWidth = 28;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.beginPath();
  ctx.moveTo(930, 188);
  ctx.quadraticCurveTo(810, 220, 670, 272);
  ctx.stroke();
  ctx.lineWidth = 21;
  ctx.strokeStyle = '#754b32';
  ctx.stroke();
  ctx.restore();

  drawLeafCluster(
    ctx,
    80 + sway * 0.5,
    58,
    [
      [-70, 12, 68],
      [0, -12, 74],
      [78, 10, 64],
      [146, -14, 52],
      [-20, 62, 56],
      [48, 54, 48],
    ],
    '#20a367',
    '#4ce087'
  );

  drawLeafCluster(
    ctx,
    880 - sway * 0.5,
    58,
    [
      [70, 12, 68],
      [0, -12, 74],
      [-78, 10, 64],
      [-146, -14, 52],
      [20, 62, 56],
      [-48, 54, 48],
    ],
    '#1f9d69',
    '#46dd8c'
  );

  drawLeafCluster(
    ctx,
    18 + sway * 0.4,
    24,
    [
      [0, 0, 46],
      [54, -8, 38],
      [14, 46, 36],
    ],
    '#e84d9f',
    '#ff8ad0'
  );

  drawLeafCluster(
    ctx,
    942 - sway * 0.4,
    24,
    [
      [0, 0, 46],
      [-54, -8, 38],
      [-14, 46, 36],
    ],
    '#2ac9d8',
    '#80f5ff'
  );

  drawLeafCluster(
    ctx,
    300 + sway * 0.3,
    12,
    [
      [-40, -10, 42],
      [16, -18, 44],
      [68, -22, 34],
    ],
    '#79d93f',
    '#beff6b'
  );

  drawLeafCluster(
    ctx,
    660 - sway * 0.3,
    12,
    [
      [40, -10, 42],
      [-16, -18, 44],
      [-68, -22, 34],
    ],
    '#79d93f',
    '#beff6b'
  );

  drawMushroom(ctx, 32, GROUND_Y - TILE_SIZE, 0.92, '#ff63b1', '#fff2d1');
  drawMushroom(ctx, 64, GROUND_Y - TILE_SIZE, 0.66, '#ffae36', '#fff2d1');
  drawMushroom(ctx, 134, GROUND_Y, 0.72, '#4ce2ff', '#fff2d1');
  drawMushroom(ctx, 784, GROUND_Y, 0.74, '#ffae36', '#fff2d1');
  drawMushroom(ctx, 898, GROUND_Y - TILE_SIZE, 0.94, '#4ce2ff', '#fff2d1');
  drawMushroom(ctx, 930, GROUND_Y - TILE_SIZE, 0.66, '#ff63b1', '#fff2d1');
}

function drawMushroom(ctx, x, groundY, scale, capColor, stemColor) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);

  drawRoundedRect(ctx, -9, -24, 18, 26, 7);
  ctx.fillStyle = stemColor;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-24, -18);
  ctx.quadraticCurveTo(-22, -46, 0, -46);
  ctx.quadraticCurveTo(22, -46, 24, -18);
  ctx.quadraticCurveTo(0, -12, -24, -18);
  ctx.closePath();
  ctx.fillStyle = capColor;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fff9de';
  for (const [dx, dy, r] of [[-9, -31, 4.2], [5, -35, 3.6], [11, -24, 3]]) {
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawVines(ctx, t) {
  for (const vine of VINES) {
    const tipSway = Math.sin(t * vine.speed + vine.phase) * vine.sway + vine.push;
    const midSway = Math.sin(t * vine.speed + vine.phase - 0.6) * vine.sway * 0.45 + vine.push * 0.45;
    const startX = vine.x;
    const startY = -6;
    const ctrlX = vine.x + midSway;
    const ctrlY = vine.length * 0.52;
    const endX = vine.x + tipSway;
    const endY = vine.length;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
    ctx.lineWidth = 9;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();

    ctx.lineWidth = 4.6;
    ctx.strokeStyle = vine.color;
    ctx.stroke();
    ctx.restore();

    const leafCount = Math.floor(vine.length / 40);
    for (let i = 1; i <= leafCount; i += 1) {
      const u = i / (leafCount + 0.5);
      const inv = 1 - u;
      const lx = inv * inv * startX + 2 * inv * u * ctrlX + u * u * endX;
      const ly = inv * inv * startY + 2 * inv * u * ctrlY + u * u * endY;
      const side = i % 2 === 0 ? 1 : -1;
      const wobble = Math.sin(t * 2 + vine.phase + i) * 0.08;
      drawLeaf(
        ctx,
        lx,
        ly,
        24,
        9.5,
        side * 0.58 + Math.PI * 0.5 * (side === 1 ? -0.25 : 0.25) + wobble + (side === -1 ? Math.PI : 0),
        i % 3 === 0 ? '#79f062' : '#40d174',
        '#b8ff9e'
      );
    }

    if (vine.flower) {
      drawFlower(ctx, endX, endY + 2, 7.5, vine.flower);
    }
  }
}

function drawPigmentGlyph(ctx, x, y, radius, glyph, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.lineWidth = 1.6;

  if (glyph === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(radius * 0.85, 0);
    ctx.lineTo(0, radius);
    ctx.lineTo(-radius * 0.85, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (glyph === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0.5, radius * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (glyph === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? radius : radius * 0.45;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.95);
    ctx.lineTo(radius * 0.92, radius * 0.72);
    ctx.lineTo(-radius * 0.92, radius * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawPigmentNodesAndLinks(ctx, t) {
  if (game.state === GameState.TITLE || game.state === GameState.INSTRUCTIONS) {
    return;
  }

  // 1. Draw glowing arcs between connected matching pigment pairs
  for (let pIdx = 0; pIdx < CHAMELEON_PALETTES.length; pIdx += 1) {
    const pair = PIGMENT_NODES.filter((n) => n.pigment === pIdx);
    if (pair.length !== 2 || !pair[0].connected || !pair[1].connected) continue;

    const pal = CHAMELEON_PALETTES[pIdx];
    const [a, b] = pair;
    const midX = (a.x + b.x) / 2;
    const midY = Math.min(a.y, b.y) - 42;
    const shimmer = 0.55 + Math.sin(t * 4 + pIdx) * 0.25;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(midX, midY, b.x, b.y);
    ctx.lineWidth = 8;
    ctx.strokeStyle = pal.glow.replace('ALPHA', (0.28 * shimmer).toFixed(3));
    ctx.stroke();

    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -t * 24;
    ctx.lineWidth = 3;
    ctx.strokeStyle = pal.body;
    ctx.stroke();
    ctx.restore();
  }

  // 2. Active tether beam trailing from the selected anchor node to the chameleon
  const selected = getNodeById(pigmentState.selectedNodeId);
  if (selected && !selected.connected) {
    const pal = CHAMELEON_PALETTES[selected.pigment];
    const px = game.player.x;
    const py = game.player.y - game.player.h * 0.55;
    const midX = (selected.x + px) / 2;
    const midY = (selected.y + py) / 2 - 28;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(selected.x, selected.y);
    ctx.quadraticCurveTo(midX, midY, px, py);
    ctx.lineWidth = 8;
    ctx.strokeStyle = pal.glow.replace('ALPHA', '0.32');
    ctx.stroke();

    ctx.setLineDash([6, 7]);
    ctx.lineDashOffset = -t * 36;
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fffef0';
    ctx.stroke();
    ctx.restore();
  }

  // 3. Draw each individual jewel-like pigment node
  for (let i = 0; i < PIGMENT_NODES.length; i += 1) {
    const node = PIGMENT_NODES[i];
    const pal = CHAMELEON_PALETTES[node.pigment];
    const bob = Math.sin(t * 2.8 + i * 0.9) * 3;
    const ny = node.y + bob;
    const isSelected = pigmentState.selectedNodeId === node.id;
    const isHovered = pigmentState.hoveredNodeId === node.id;
    const isPartnerHint = Boolean(selected && !node.connected && selected.id !== node.id && selected.pigment === node.pigment);
    const radius = isSelected ? 15.5 : isHovered || isPartnerHint ? 14.5 : 13;

    ctx.save();

    // Pulsing outer ring for selected anchor or matching target partner
    if (isSelected || isPartnerHint || node.pulse > 0.05 || node.connected) {
      const auraR = radius + 6 + Math.sin(t * 5.2 + i) * 2.5 + node.pulse * 8;
      const alpha = node.connected ? 0.25 : isPartnerHint ? 0.45 : 0.36;
      ctx.beginPath();
      ctx.arc(node.x, ny, auraR, 0, Math.PI * 2);
      ctx.fillStyle = pal.glow.replace('ALPHA', alpha.toFixed(3));
      ctx.fill();
    }

    // Outer dashed ring highlighting the matching twin!
    if (isPartnerHint) {
      ctx.beginPath();
      ctx.arc(node.x, ny, radius + 5, 0, Math.PI * 2);
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = -t * 20;
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#fffef0';
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Outer cartoon ink shell
    ctx.beginPath();
    ctx.arc(node.x, ny, radius, 0, Math.PI * 2);
    ctx.fillStyle = node.connected ? '#fffef0' : pal.body;
    ctx.fill();
    ctx.lineWidth = isSelected ? 3.5 : 2.8;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();

    // Glossy inner rim
    ctx.beginPath();
    ctx.arc(node.x, ny, radius - 3.2, 0, Math.PI * 2);
    ctx.fillStyle = pal.body;
    ctx.fill();

    // Soft top highlight bubble
    ctx.beginPath();
    ctx.arc(node.x - 4, ny - 4.5, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fill();

    // Distinct shape glyph for crisp accessibility
    drawPigmentGlyph(ctx, node.x, ny + 0.5, 5.2, pal.glyph, node.connected ? '#fffef2' : '#fff8de');

    ctx.restore();
  }

  // 4. Floating [F] prompt above nearest reachable unlinked node!
  if (game.state === GameState.PLAYING) {
    const nearby = findNearestInteractableNode();
    if (nearby) {
      const dist = Math.hypot(game.player.x - nearby.x, game.player.y - game.player.h * 0.5 - nearby.y);
      if (dist >= NODE_TOUCH_RADIUS) {
        const pal = CHAMELEON_PALETTES[nearby.pigment];
        const px = game.player.x;
        const py = game.player.y - game.player.h * 0.6;

        ctx.save();
        ctx.strokeStyle = pal.glow.replace('ALPHA', '0.52');
        ctx.lineWidth = 2.2;
        ctx.setLineDash([4, 5]);
        ctx.lineDashOffset = -t * 26;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(nearby.x, nearby.y);
        ctx.stroke();
        ctx.restore();

        drawSegmentBadge(ctx, nearby.x, nearby.y - 26 + Math.sin(t * 6) * 2, '[F]', '#fffef0');
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/*                  Interactive Monochord Rendering & Labels                  */
/* -------------------------------------------------------------------------- */

function drawVibratingSegment(ctx, xStart, xEnd, y, segState, color, glowColor, isHovered) {
  const length = xEnd - xStart;
  const steps = Math.max(16, Math.round(length / 5));

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawWavePath = (waveScale, phaseOffset) => {
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const x = xStart + u * length;
      const envelope = Math.sin(u * Math.PI);
      const harmonic2 = Math.sin(u * Math.PI * 2) * 0.24 * Math.sin(segState.phase * 1.9 + phaseOffset);
      const offset = (Math.sin(segState.phase + phaseOffset) * envelope + harmonic2) * segState.amp * waveScale;
      if (i === 0) ctx.moveTo(x, y + offset);
      else ctx.lineTo(x, y + offset);
    }
  };

  // Soft outer glowing halo when plucked or hovered
  const auraAlpha = 0.22 + segState.glow * 0.45 + (isHovered ? 0.2 : 0);
  drawWavePath(1, 0);
  ctx.lineWidth = 11 + segState.glow * 5;
  ctx.strokeStyle = glowColor.replace('ALPHA', auraAlpha.toFixed(3));
  ctx.stroke();

  // Secondary harmonic ghost ribbon for lively cartoon vibration trail
  if (segState.amp > 1.2) {
    drawWavePath(-0.72, 0.9);
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.stroke();
  }

  // Dark cartoon outline stroke
  drawWavePath(1, 0);
  ctx.lineWidth = isHovered ? 7.8 : 6.6;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  // Bright core string color
  drawWavePath(1, 0);
  ctx.lineWidth = isHovered ? 4 : 3.2;
  ctx.strokeStyle = color;
  ctx.stroke();

  ctx.restore();
}

function drawSegmentBadge(ctx, cx, y, lineTop, bgColor) {
  ctx.save();
  ctx.font = '700 11px "Fredoka", "Nunito", system-ui, sans-serif';
  const padX = 8;
  const textW = ctx.measureText(lineTop).width;
  const w = Math.max(54, textW + padX * 2);
  const h = 21;

  drawRoundedRect(ctx, cx - w / 2, y - h / 2, w, h, 999);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = OUTLINE_COLOR;
  ctx.fillText(lineTop, cx, y + 0.5);
  ctx.restore();
}

function drawMonochord(ctx) {
  const { x1, x2, y } = monochord;
  const totalLen = x2 - x1;
  const bx = getBridgeX();
  const metrics = computeMonochordMetrics(monochord.bridgeRatio);
  const showInteractiveUi = game.state === GameState.PLAYING || game.state === GameState.PAUSED;
  const activePigment = CHAMELEON_PALETTES[game.player.paletteIndex];

  ctx.save();

  // 4-section pigment activation bar just beneath the string
  if (showInteractiveUi) {
    const barY = y + 11;
    const barH = 5.5;
    for (let s = 0; s < pigmentState.sections.length; s += 1) {
      const sec = pigmentState.sections[s];
      const pal = CHAMELEON_PALETTES[sec.pigment];
      const sx = x1 + totalLen * sec.start + 1.5;
      const sw = totalLen * (sec.end - sec.start) - 3;

      drawRoundedRect(ctx, sx, barY, sw, barH, 3);
      ctx.fillStyle = sec.active ? pal.body : 'rgba(17, 43, 47, 0.28)';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.stroke();

      if (sec.active && sec.flash > 0.05) {
        ctx.fillStyle = pal.glow.replace('ALPHA', (sec.flash * 0.65).toFixed(3));
        drawRoundedRect(ctx, sx - 2, barY - 2, sw + 4, barH + 4, 4);
        ctx.fill();
      }
    }

    const railY = y + 25;
    ctx.strokeStyle = 'rgba(17, 43, 47, 0.35)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, railY);
    ctx.lineTo(x2, railY);
    ctx.stroke();

    // Harmonic tick marks clickable to divide the string
    for (let i = 0; i < HARMONIC_TICKS.length; i += 1) {
      const tick = HARMONIC_TICKS[i];
      const tx = x1 + totalLen * tick.ratio;
      const isActive = Math.abs(monochord.bridgeRatio - tick.ratio) < 0.015;
      const isHover = monochord.hoverTarget === 'tick' && monochord.hoveredTickIndex === i;

      ctx.beginPath();
      ctx.arc(tx, railY, isActive ? 5.6 : isHover ? 5 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? '#ffe366' : isHover ? '#ffffff' : 'rgba(255, 250, 224, 0.85)';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.stroke();

      if (isActive || isHover || tick.label === '1/4' || tick.label === '1/3' || tick.label === '1/2' || tick.label === '2/3' || tick.label === '3/4') {
        ctx.font = isActive || isHover ? '700 10px "Fredoka", system-ui, sans-serif' : '700 9px "Nunito", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = isActive || isHover ? '#ffe97a' : 'rgba(17, 43, 47, 0.8)';
        if (isActive || isHover) {
          ctx.lineWidth = 2.8;
          ctx.strokeStyle = OUTLINE_COLOR;
          ctx.strokeText(tick.label, tx, railY + 7);
        }
        ctx.fillText(tick.label, tx, railY + 7);
      }
    }
  }

  // Left & Right string colors respond directly to the shifted pigment!
  const leftSec = pigmentState.sections[Math.min(3, Math.floor((monochord.bridgeRatio * 0.5) * 4))];
  const rightSec = pigmentState.sections[Math.min(3, Math.floor((monochord.bridgeRatio + (1 - monochord.bridgeRatio) * 0.5) * 4))];
  const leftColor = pigmentState.allConnected ? '#6cf7a2' : leftSec.active ? CHAMELEON_PALETTES[leftSec.pigment].body : activePigment.body;
  const leftGlow = pigmentState.allConnected ? 'rgba(108, 247, 162, ALPHA)' : leftSec.active ? CHAMELEON_PALETTES[leftSec.pigment].glow : activePigment.glow;
  const rightColor = pigmentState.allConnected ? '#ff88d4' : rightSec.active ? CHAMELEON_PALETTES[rightSec.pigment].body : activePigment.body;
  const rightGlow = pigmentState.allConnected ? 'rgba(255, 136, 212, ALPHA)' : rightSec.active ? CHAMELEON_PALETTES[rightSec.pigment].glow : activePigment.glow;

  // Left & Right independently vibrating string segments
  drawVibratingSegment(
    ctx,
    x1,
    bx,
    y,
    monochord.left,
    leftColor,
    leftGlow,
    showInteractiveUi && monochord.hoverTarget === 'left'
  );

  drawVibratingSegment(
    ctx,
    bx,
    x2,
    y,
    monochord.right,
    rightColor,
    rightGlow,
    showInteractiveUi && monochord.hoverTarget === 'right'
  );

  // Carved wooden/gold fixed bridge anchor pegs on both ends
  for (const [nx, col] of [[x1, '#62f598'], [x2, '#ffe366']]) {
    ctx.beginPath();
    ctx.arc(nx, y, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(nx - 2.2, y - 2.2, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fill();
  }

  // Movable chromatic bridge slider peg dividing the string
  const isBridgeActive = showInteractiveUi && (monochord.isDraggingBridge || monochord.hoverTarget === 'bridge');
  ctx.save();
  ctx.translate(bx, y);

  if (showInteractiveUi) {
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, 25);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();
  }

  if (isBridgeActive) {
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 232, 102, 0.35)';
    ctx.fill();
  }

  const pegR = isBridgeActive ? 13 : 11.5;
  ctx.beginPath();
  ctx.moveTo(0, -pegR);
  ctx.lineTo(pegR, 0);
  ctx.lineTo(0, pegR);
  ctx.lineTo(-pegR, 0);
  ctx.closePath();

  const pegGrad = ctx.createLinearGradient(0, -pegR, 0, pegR);
  pegGrad.addColorStop(0, '#fff39e');
  pegGrad.addColorStop(1, '#ffaa2b');
  ctx.fillStyle = pegGrad;
  ctx.fill();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  if (showInteractiveUi) {
    ctx.fillStyle = OUTLINE_COLOR;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(-2.5, -3);
    ctx.lineTo(-2.5, 3);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(2.5, -3);
    ctx.lineTo(2.5, 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Floating vertical tuning beam connecting chameleon on the center island to the bridge peg
  if (showInteractiveUi && ratioChallenge.islandSyncActive) {
    const px = game.player.x;
    const py = game.player.y - game.player.h - 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 240, 148, 0.55)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([5, 6]);
    ctx.lineDashOffset = -game.time * 28;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(bx, y + 12);
    ctx.stroke();
    ctx.restore();
  }

  // Target division zone highlight & chevron on the ruler rail
  if (showInteractiveUi) {
    const target = getCurrentTarget();
    const targetX = x1 + totalLen * target.ratio;
    const tolPx = totalLen * target.tolerance;
    const railY = y + 25;

    ctx.save();
    drawRoundedRect(ctx, targetX - tolPx, railY - 4, tolPx * 2, 8, 4);
    ctx.fillStyle = 'rgba(255, 227, 102, 0.52)';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(17, 43, 47, 0.55)';
    ctx.stroke();

    const chevBob = Math.sin(game.time * 4.5) * 2;
    ctx.fillStyle = '#ffe366';
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(targetX, railY - 6 + chevBob);
    ctx.lineTo(targetX - 5.5, railY - 14 + chevBob);
    ctx.lineTo(targetX + 5.5, railY - 14 + chevBob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Expanding golden shockwave ring when exact ratio locks!
  if (ratioChallenge.shockwaveAlpha > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx, y, ratioChallenge.shockwaveRadius, 0, Math.PI * 2);
    ctx.lineWidth = 5 * ratioChallenge.shockwaveAlpha;
    ctx.strokeStyle = `rgba(255, 232, 102, ${ratioChallenge.shockwaveAlpha.toFixed(3)})`;
    ctx.stroke();
    ctx.restore();
  }

  // Hold-to-lock golden resonance progress ring around the diamond bridge peg
  if (showInteractiveUi && ratioChallenge.holdTimer > 0) {
    const progress = Math.min(1, ratioChallenge.holdTimer / ratioChallenge.holdRequired);
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx, y, 20, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#3de085';
    ctx.stroke();
    ctx.restore();
  }

  // Floating division, unit length (L=120), & frequency pills above each segment
  if (showInteractiveUi) {
    const leftMid = (x1 + bx) / 2;
    const rightMid = (bx + x2) / 2;
    const leftText = `${metrics.leftFraction} (${metrics.leftUnits}) · ${Math.round(metrics.freqLeft)} Hz`;
    const rightText = `${metrics.rightFraction} (${metrics.rightUnits}) · ${Math.round(metrics.freqRight)} Hz`;

    drawSegmentBadge(ctx, leftMid, y - 24, leftText, 'rgba(255, 252, 236, 0.94)');
    drawSegmentBadge(ctx, rightMid, y - 24, rightText, 'rgba(255, 252, 236, 0.94)');
  }

  // Celebratory feedback toast when exact ratio is achieved!
  if (showInteractiveUi && ratioChallenge.matchedBannerTimer > 0) {
    const pop = Math.min(1, ratioChallenge.matchedBannerTimer * 2);
    ctx.save();
    ctx.globalAlpha = pop;
    ctx.translate(GAME_WIDTH / 2, y - 62);
    drawSegmentBadge(ctx, 0, 0, `EXACT ${ratioChallenge.lastMatchedText}! RATIO LOCKED ★`, '#86f5a3');
    ctx.restore();
  } else if (showInteractiveUi && pigmentState.allConnected) {
    const pulse = 0.95 + Math.sin(game.time * 5) * 0.05;
    ctx.save();
    ctx.translate(GAME_WIDTH / 2, y - 62);
    ctx.scale(pulse, pulse);
    drawSegmentBadge(ctx, 0, 0, 'ALL 4 SECTIONS HARMONIZED!', '#ffe97a');
    ctx.restore();
  }

  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/*                     Tiled Ground & Jungle Platforms                        */
/* -------------------------------------------------------------------------- */

function drawGroundTileUnit(ctx, tx, ty, size, index, isTopEdge, t) {
  const dirtShades = [
    { top: '#8f5a38', mid: '#704328', low: '#4e2e1b' },
    { top: '#845234', mid: '#683d25', low: '#482a19' },
    { top: '#955e3a', mid: '#74462a', low: '#52301c' },
  ];
  const shade = dirtShades[index % dirtShades.length];

  const tileGrad = ctx.createLinearGradient(tx, ty, tx, ty + size);
  tileGrad.addColorStop(0, shade.top);
  tileGrad.addColorStop(0.68, shade.mid);
  tileGrad.addColorStop(1, shade.low);
  ctx.fillStyle = tileGrad;
  ctx.fillRect(tx, ty, size, size);

  ctx.strokeStyle = 'rgba(17, 43, 47, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(tx + 1, ty + 1, size - 2, size - 2);

  ctx.fillStyle = 'rgba(255, 224, 178, 0.14)';
  drawRoundedRect(ctx, tx + 6, ty + 18, size - 16, 6, 3);
  ctx.fill();

  ctx.fillStyle = index % 2 === 0 ? '#5c3721' : '#80685a';
  ctx.beginPath();
  ctx.ellipse(tx + 15 + (index % 3) * 6, ty + 31, 6, 3.8, 0.1, 0, Math.PI * 2);
  ctx.fill();

  if (index % 3 === 1) {
    ctx.fillStyle = '#4f2f1c';
    ctx.beginPath();
    ctx.ellipse(tx + 34, ty + 38, 4.5, 3, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(17, 43, 47, 0.28)';
  ctx.fillRect(tx, ty + size - 7, size, 7);

  if (isTopEdge) {
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + size, ty);
    ctx.lineTo(tx + size, ty + 11);
    ctx.quadraticCurveTo(tx + size * 0.78, ty + 20, tx + size * 0.56, ty + 12);
    ctx.quadraticCurveTo(tx + size * 0.28, ty + 21, tx, ty + 11);
    ctx.closePath();

    const gGrad = ctx.createLinearGradient(tx, ty - 2, tx, ty + 19);
    gGrad.addColorStop(0, '#9cf55d');
    gGrad.addColorStop(0.55, '#3fd16c');
    gGrad.addColorStop(1, '#1fa65c');
    ctx.fillStyle = gGrad;
    ctx.fill();

    ctx.lineWidth = 2.6;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tx + 6, ty + 3.5);
    ctx.lineTo(tx + size - 6, ty + 3.5);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(225, 255, 160, 0.78)';
    ctx.stroke();

    if (index === 4 || index === 9 || index === 14 || index === 17) {
      const bob = Math.sin(t * 2.2 + index) * 1.1;
      drawFlower(ctx, tx + size * 0.5, ty - 5 + bob, 4.8, FLOWER_COLORS[index % FLOWER_COLORS.length]);
    }
  }
}

function drawUnstableGroundTile(ctx, tile) {
  ctx.save();

  const progress = tile.state === 'shaking' ? Math.max(0, Math.min(1, 1 - tile.timer / UNSTABLE_COLLAPSE_SECONDS)) : 0;
  const flashOn = tile.state === 'shaking' && Math.sin(game.time * (14 + progress * 34)) > 0;

  if (tile.state === 'broken') {
    // Faint dashed ghost outline counting down until respawn
    const respawnProgress = 1 - Math.max(0, tile.timer / UNSTABLE_RESPAWN_SECONDS);
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = `rgba(255, 224, 128, ${(0.25 + respawnProgress * 0.6).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(tile.x + 2, tile.y + 2, tile.w - 4, tile.h - 4);
    ctx.setLineDash([]);

    // Draw tiny progress bar showing tile reforming
    ctx.fillStyle = 'rgba(184, 255, 158, 0.5)';
    ctx.fillRect(tile.x + 6, tile.y + tile.h - 6, (tile.w - 12) * respawnProgress, 3);

    if (tile.alpha > 0.04) {
      ctx.globalAlpha = tile.alpha;
      ctx.translate(0, tile.fallY);
    } else {
      ctx.restore();
      return;
    }
  } else if (tile.state === 'shaking') {
    ctx.translate(tile.shakeX, tile.shakeY);

    // Pulsing danger glow around unstable tile prior to collapse
    const glowAlpha = 0.25 + progress * 0.45 + (flashOn ? 0.2 : 0);
    ctx.fillStyle = progress > 0.65
      ? `rgba(255, 76, 56, ${glowAlpha.toFixed(3)})`
      : `rgba(255, 178, 60, ${glowAlpha.toFixed(3)})`;
    drawRoundedRect(ctx, tile.x - 4, tile.y - 4, tile.w + 8, tile.h + 8, 6);
    ctx.fill();
  }

  const { x, y, w, h } = tile;

  // Warm cracked clay tile body shifting amber -> orange -> red-warning
  const tGrad = ctx.createLinearGradient(x, y, x, y + h);
  if (tile.state === 'shaking') {
    if (progress > 0.68 && flashOn) {
      tGrad.addColorStop(0, '#ff6d59');
      tGrad.addColorStop(0.65, '#c93326');
      tGrad.addColorStop(1, '#7a1919');
    } else {
      tGrad.addColorStop(0, '#ffb859');
      tGrad.addColorStop(0.65, '#d46628');
      tGrad.addColorStop(1, '#8c3518');
    }
  } else {
    tGrad.addColorStop(0, '#c28c4e');
    tGrad.addColorStop(0.65, '#915f2e');
    tGrad.addColorStop(1, '#613c1b');
  }
  ctx.fillStyle = tGrad;
  ctx.fillRect(x, y, w, h);

  // Warning moss/amber/red turf cap
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + 11);
  ctx.quadraticCurveTo(x + w * 0.5, y + 19, x, y + 11);
  ctx.closePath();
  ctx.fillStyle =
    tile.state === 'shaking'
      ? progress > 0.68
        ? '#ff5544'
        : '#ff9642'
      : '#d8df54';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  // Multi-stage expanding cartoon fracture cracks
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.lineWidth = tile.state === 'shaking' ? 2.4 + progress * 1.4 : 2.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 8);
  ctx.lineTo(x + 19, y + 22);
  ctx.lineTo(x + 15, y + 34);
  ctx.moveTo(x + 19, y + 22);
  ctx.lineTo(x + 31, y + 28);
  ctx.lineTo(x + 36, y + 40);

  if (tile.state === 'shaking' && progress > 0.35) {
    ctx.moveTo(x + 34, y + 8);
    ctx.lineTo(x + 28, y + 18);
    ctx.lineTo(x + 19, y + 22);
  }
  if (tile.state === 'shaking' && progress > 0.68) {
    ctx.moveTo(x + 6, y + 30);
    ctx.lineTo(x + 15, y + 34);
    ctx.moveTo(x + 31, y + 28);
    ctx.lineTo(x + 42, y + 24);
  }
  ctx.stroke();

  // Crisp countdown fuse bar & timer readout right on top while collapsing!
  if (tile.state === 'shaking') {
    const remaining = Math.max(0, 1 - progress);
    drawRoundedRect(ctx, x + 4, y - 8, w - 8, 5, 3);
    ctx.fillStyle = 'rgba(17, 43, 47, 0.72)';
    ctx.fill();

    if (remaining > 0.02) {
      drawRoundedRect(ctx, x + 5, y - 7, Math.max(2, (w - 10) * remaining), 3, 2);
      ctx.fillStyle = progress > 0.68 ? '#ff5447' : progress > 0.35 ? '#ffb038' : '#ffe97a';
      ctx.fill();
    }

    ctx.font = '700 10px "Fredoka", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = OUTLINE_COLOR;
    const label = `${Math.max(0.1, tile.timer).toFixed(1)}s`;
    ctx.strokeText(label, x + w * 0.5, y - 10);
    ctx.fillStyle = progress > 0.68 ? '#ff8b7d' : '#fff4a8';
    ctx.fillText(label, x + w * 0.5, y - 10);
  }

  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.restore();
}

function drawTiledGroundPlatform(ctx, plat, t) {
  ctx.save();
  const cols = Math.max(1, Math.round(plat.w / TILE_SIZE));
  for (let i = 0; i < cols; i += 1) {
    const unstable = plat.id === 'ground-floor' ? getUnstableTileByCol(i) : null;
    if (unstable) {
      drawUnstableGroundTile(ctx, unstable);
    } else {
      drawGroundTileUnit(ctx, plat.x + i * TILE_SIZE, plat.y, TILE_SIZE, i + (plat.id === 'right-step' ? 12 : 0), true, t);
    }
  }

  if (plat.id !== 'ground-floor') {
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.lineWidth = 3.2;
    ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
  }
  ctx.restore();
}

function drawPlatform(ctx, plat, t) {
  if (plat.style === 'ground-tiles' || plat.style === 'earth-block') {
    drawTiledGroundPlatform(ctx, plat, t);
    return;
  }

  const up = unstablePlatforms.get(plat.id);
  const { x, y, w, h, style, flowerSet } = plat;

  if (up && up.state === 'broken') {
    ctx.save();
    const respawnProgress = 1 - Math.max(0, up.timer / UNSTABLE_RESPAWN_SECONDS);
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = `rgba(255, 224, 128, ${(0.25 + respawnProgress * 0.6).toFixed(3)})`;
    ctx.lineWidth = 2.4;
    drawRoundedRect(ctx, x, y, w, h, 14);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    if (up.alpha <= 0.04) return;
  }
  const bodyColors =
    style === 'stone'
      ? { top: '#7f999d', mid: '#566f76', dark: '#3d5159' }
      : style === 'canopy'
        ? { top: '#9c633b', mid: '#78482b', dark: '#56321e' }
        : { top: '#8f5b3a', mid: '#6e4229', dark: '#4f2e1c' };

  ctx.save();

  if (up) {
    if (up.state === 'broken') {
      ctx.globalAlpha = up.alpha;
      ctx.translate(0, up.fallY);
    } else if (up.state === 'shaking') {
      ctx.translate(up.shakeX, 0);
      const progress = Math.max(0, Math.min(1, 1 - up.timer / UNSTABLE_COLLAPSE_SECONDS));
      ctx.fillStyle = progress > 0.65 ? 'rgba(255, 76, 56, 0.35)' : 'rgba(255, 178, 60, 0.3)';
      drawRoundedRect(ctx, x - 4, y - 4, w + 8, h + 8, 16);
      ctx.fill();
    }
  }

  ctx.fillStyle = 'rgba(10, 34, 36, 0.24)';
  drawRoundedRect(ctx, x + 4, y + 8, w, h, style === 'island' ? 20 : 14);
  ctx.fill();

  const baseRadius = style === 'island' ? 18 : 14;
  drawRoundedRect(ctx, x, y + 5, w, h - 5, baseRadius);
  const bodyGrad = ctx.createLinearGradient(0, y, 0, y + h);
  bodyGrad.addColorStop(0, bodyColors.top);
  bodyGrad.addColorStop(0.55, bodyColors.mid);
  bodyGrad.addColorStop(1, bodyColors.dark);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  const pebbleCount = Math.max(2, Math.floor(w / 62));
  for (let i = 0; i < pebbleCount; i += 1) {
    const px = x + 22 + i * ((w - 44) / Math.max(1, pebbleCount - 0.5));
    const py = y + 20;
    if (py < y + h - 8) {
      drawRoundedRect(ctx, px, py, 20 + (i % 2) * 10, 6, 3);
      ctx.fill();
    }
  }

  if (style === 'island') {
    const crystals = [
      [x + 64, y + h - 10, '#58eaff'],
      [x + w - 76, y + h - 10, '#ff77c6'],
      [x + w / 2, y + h - 9, '#ffe164'],
    ];
    for (const [cx, cy, col] of crystals) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(cx + 7, cy);
      ctx.lineTo(cx, cy + 8);
      ctx.lineTo(cx - 7, cy);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.stroke();
    }
  }

  const turfH = style === 'stone' ? 12 : 15;
  ctx.beginPath();
  ctx.moveTo(x - 4, y + 8);
  ctx.quadraticCurveTo(x - 4, y - 2, x + 10, y - 2);
  ctx.lineTo(x + w - 10, y - 2);
  ctx.quadraticCurveTo(x + w + 4, y - 2, x + w + 4, y + 8);

  const scallops = Math.max(4, Math.round(w / 28));
  const step = (w + 8) / scallops;
  for (let i = scallops; i > 0; i -= 1) {
    const rx = x - 4 + i * step;
    const lx = rx - step;
    const dip = i % 2 === 0 ? turfH + 4 : turfH - 2;
    ctx.quadraticCurveTo((lx + rx) / 2, y + dip + 2, lx, y + turfH * 0.56);
  }
  ctx.closePath();

  const grassGrad = ctx.createLinearGradient(0, y - 3, 0, y + turfH + 4);
  grassGrad.addColorStop(0, '#9cf55d');
  grassGrad.addColorStop(0.55, '#3fd16c');
  grassGrad.addColorStop(1, '#1fa65c');
  ctx.fillStyle = grassGrad;
  ctx.fill();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + 12, y + 2.5);
  ctx.lineTo(x + w - 12, y + 2.5);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(225, 255, 160, 0.78)';
  ctx.stroke();

  for (let i = 0; i < flowerSet.length; i += 1) {
    const fx = flowerSet[i];
    const bob = Math.sin(t * 2.2 + fx * 0.05) * 1.2;
    const petalColor = FLOWER_COLORS[(Math.floor(fx) + i) % FLOWER_COLORS.length];
    drawFlower(ctx, fx, y - 5 + bob, 5.2, petalColor);
  }

  // Countdown fuse bar & timer on shaking unstable platforms
  if (up && up.state === 'shaking') {
    const progress = Math.max(0, Math.min(1, 1 - up.timer / UNSTABLE_COLLAPSE_SECONDS));
    const remaining = Math.max(0, 1 - progress);
    drawRoundedRect(ctx, x + 8, y - 9, w - 16, 5, 3);
    ctx.fillStyle = 'rgba(17, 43, 47, 0.72)';
    ctx.fill();

    if (remaining > 0.02) {
      drawRoundedRect(ctx, x + 9, y - 8, Math.max(2, (w - 18) * remaining), 3, 2);
      ctx.fillStyle = progress > 0.68 ? '#ff5447' : progress > 0.35 ? '#ffb038' : '#ffe97a';
      ctx.fill();
    }

    ctx.font = '700 10px "Fredoka", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = OUTLINE_COLOR;
    const label = `${Math.max(0.1, up.timer).toFixed(1)}s`;
    ctx.strokeText(label, x + w * 0.5, y - 11);
    ctx.fillStyle = progress > 0.68 ? '#ff8b7d' : '#fff4a8';
    ctx.fillText(label, x + w * 0.5, y - 11);
  }

  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/*                    Animated Playable Cartoon Chameleon                     */
/* -------------------------------------------------------------------------- */

function drawChameleon(ctx, p, t) {
  const palette = CHAMELEON_PALETTES[p.paletteIndex];
  const isIdle = p.animState === AnimState.IDLE;
  const isRun = p.animState === AnimState.RUN;
  const isJump = p.animState === AnimState.JUMP;
  const isFall = p.animState === AnimState.FALL;

  const breathe = isIdle ? Math.sin(t * 3.4) * 1.4 : Math.sin(t * 5.2) * 0.6;
  const runBob = isRun ? Math.abs(Math.sin(p.walkCycle)) * -4.2 : 0;
  const tailWag = isIdle
    ? Math.sin(t * 2.6) * 0.1
    : isRun
      ? Math.sin(p.walkCycle) * 0.18
      : isJump
        ? -0.25
        : 0.2;

  let frontLegA = 0;
  let frontLegB = 0;
  let backLegA = 0;
  let backLegB = 0;
  let legLiftY = 0;

  if (isRun) {
    const s = Math.sin(p.walkCycle);
    frontLegA = s * 6;
    backLegA = -s * 6;
    frontLegB = -s * 5.5;
    backLegB = s * 5.5;
  } else if (isJump) {
    frontLegA = 5;
    backLegA = -6;
    frontLegB = 3;
    backLegB = -4;
    legLiftY = -2;
  } else if (isFall) {
    frontLegA = 2;
    backLegA = -2;
    frontLegB = -2;
    backLegB = 2;
    legLiftY = 2;
  }

  ctx.save();

  if (p.grounded) {
    ctx.fillStyle = 'rgba(12, 38, 34, 0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 1, 22 * p.scaleX, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(p.x, p.y + runBob);
  ctx.scale(p.facing * p.scaleX, p.scaleY);
  ctx.rotate(p.tilt);
  ctx.translate(0, -16);

  ctx.save();
  ctx.translate(-17, 1 + breathe * 0.3);
  ctx.rotate(tailWag);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-18, 2, -22, -16, -9, -18);
  ctx.bezierCurveTo(-1, -19, 1, -10, -7, -9);
  ctx.lineWidth = 11.5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  ctx.lineWidth = 6.2;
  ctx.strokeStyle = palette.body;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = palette.stripe;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.lineWidth = 2.6;
  drawRoundedRect(ctx, -12 + backLegB, 5 + legLiftY, 8, 11, 3.5);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(ctx, 5 + frontLegB, 5 + legLiftY, 8, 11, 3.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = palette.crest;
  for (let i = 0; i < 4; i += 1) {
    const rx = -11 + i * 7.2;
    const ry = -13 + Math.abs(i - 1.5) * 1.4 + breathe * 0.6;
    ctx.beginPath();
    ctx.moveTo(rx - 4, ry + 5);
    ctx.lineTo(rx, ry - 4);
    ctx.lineTo(rx + 4, ry + 5);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(-2, -1 + breathe * 0.4, 21, 13.5, -0.05, 0, Math.PI * 2);
  ctx.fillStyle = palette.body;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(-1, 4.5 + breathe * 0.4, 15, 6.2, 0, 0, Math.PI);
  ctx.fillStyle = palette.belly;
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = palette.stripe;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const sx of [-11, -3, 5]) {
    ctx.beginPath();
    ctx.moveTo(sx, -8.5 + breathe * 0.4);
    ctx.lineTo(sx - 1.5, 4 + breathe * 0.4);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = palette.body;
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = OUTLINE_COLOR;
  drawRoundedRect(ctx, -7 + backLegA, 6 + legLiftY, 8.5, 10.5, 3.5);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(ctx, 10 + frontLegA, 6 + legLiftY, 8.5, 10.5, 3.5);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(11, -9 + breathe * 0.5);
  ctx.quadraticCurveTo(18, -24 + breathe * 0.5, 25, -14 + breathe * 0.5);
  ctx.quadraticCurveTo(32, -8 + breathe * 0.5, 29, 2 + breathe * 0.5);
  ctx.quadraticCurveTo(22, 8 + breathe * 0.5, 11, 5 + breathe * 0.5);
  ctx.closePath();
  ctx.fillStyle = palette.body;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 112, 166, 0.5)';
  ctx.beginPath();
  ctx.ellipse(24.5, 0.5 + breathe * 0.5, 3.6, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(21, 3.2 + breathe * 0.5);
  ctx.quadraticCurveTo(25.5, isJump ? 6.6 : 5.4 + breathe * 0.5, 29, 1.5 + breathe * 0.5);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  const eyeX = 19.5;
  const eyeY = -7 + breathe * 0.5;
  const eyeRadius = isJump || isFall ? 7.3 : 6.8;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, eyeRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#fffef2';
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  if (p.blinkTimer < 0 && isIdle) {
    ctx.beginPath();
    ctx.moveTo(eyeX - 3.5, eyeY);
    ctx.lineTo(eyeX + 3.5, eyeY);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();
  } else {
    const pupilYOffset = isJump ? -1.4 : isFall ? 1.4 : Math.sin(t * 0.9) * 0.5;
    ctx.beginPath();
    ctx.arc(eyeX + 1.6, eyeY + pupilYOffset, 2.9, 0, Math.PI * 2);
    ctx.fillStyle = OUTLINE_COLOR;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(eyeX + 2.5, eyeY - 1.1 + pupilYOffset, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  ctx.restore();
}

function drawFxParticles(ctx) {
  // Expanding ripple rings
  for (const r of rippleRings) {
    const alpha = Math.max(0, 1 - r.life / r.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 4 * alpha + 1;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Luminous energy comet beams racing to the monochord string section
  for (const b of energyBeams) {
    const u = Math.min(1, b.life / b.maxLife);
    const alpha = 1 - u * 0.85;
    const midX = (b.fromX + b.toX) / 2;
    const midY = Math.min(b.fromY, b.toY) - 48;
    const inv = 1 - u;
    const hx = inv * inv * b.fromX + 2 * inv * u * midX + u * u * b.toX;
    const hy = inv * inv * b.fromY + 2 * inv * u * midY + u * u * b.toY;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 5 * (1 - u * 0.4);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.fromX, b.fromY);
    ctx.quadraticCurveTo(midX, midY, b.toX, b.toY);
    ctx.stroke();

    ctx.fillStyle = '#fffef0';
    ctx.beginPath();
    ctx.arc(hx, hy, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Playful elastic chameleon tongue zap beam
  if (tongueZap.active) {
    const progress = 1 - tongueZap.timer / tongueZap.duration;
    const extend = Math.sin(progress * Math.PI);
    const mouthX = game.player.x + game.player.facing * 24;
    const mouthY = game.player.y - 16;
    const tipX = mouthX + (tongueZap.targetX - mouthX) * extend;
    const tipY = mouthY + (tongueZap.targetY - mouthY) * extend;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mouthX, mouthY);
    ctx.lineTo(tipX, tipY);
    ctx.lineWidth = 8.5;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();

    ctx.lineWidth = 4.5;
    ctx.strokeStyle = tongueZap.color;
    ctx.stroke();

    ctx.fillStyle = '#fff4f8';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();
    ctx.restore();
  }

  // Dust & chromatic burst particles
  for (const p of fxParticles) {
    const alpha = Math.max(0, 1 - p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Floating cartoon feedback labels
  for (const ft of floatingTexts) {
    const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 13px "Fredoka", "Nunito", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.6;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
}

/* -------------------------------------------------------------------------- */
/*                       Atmosphere & Foreground Framing                      */
/* -------------------------------------------------------------------------- */

function drawPollenAndButterflies(ctx, t) {
  for (const pt of ambientParticles) {
    const px = pt.x + Math.sin(t * 0.8 + pt.phase) * pt.driftAmp;
    const py = ((pt.y - t * pt.speedY) % GAME_HEIGHT + GAME_HEIGHT) % GAME_HEIGHT;
    const twinkle = 0.45 + Math.sin(t * 2.8 + pt.phase) * 0.4;

    ctx.save();
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(px, py, pt.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const bf of butterflies) {
    const x = bf.baseX + Math.sin(t * bf.speed + bf.phase) * bf.ampX;
    const y = bf.baseY + Math.cos(t * bf.speed * 1.6 + bf.phase) * bf.ampY;
    const flap = Math.abs(Math.sin(t * 10 + bf.phase));

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = bf.wing;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.lineWidth = 1.6;

    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * (4.2 * flap + 1.5), -1, 5.2 * flap + 1.5, 4.2, side * -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = OUTLINE_COLOR;
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawForegroundFoliage(ctx, t) {
  const sway = Math.sin(t * 1.4) * 0.05;

  drawLeaf(ctx, -10, 520, 118, 28, -0.55 + sway, '#197553', '#49cf85');
  drawLeaf(ctx, 18, 535, 96, 24, -0.22 - sway * 0.7, '#29ab66', '#86f27e');
  drawLeaf(ctx, -14, 488, 86, 20, -0.92 + sway, '#2bc47a', '#9affb0');

  drawLeaf(ctx, 970, 520, 118, 28, Math.PI + 0.55 - sway, '#197553', '#49cf85');
  drawLeaf(ctx, 942, 535, 96, 24, Math.PI + 0.22 + sway * 0.7, '#29ab66', '#86f27e');
  drawLeaf(ctx, 974, 488, 86, 20, Math.PI + 0.92 - sway, '#2bc47a', '#9affb0');
}

function drawLevel1Hints(ctx, t) {
  if (game.state !== GameState.PLAYING || !level1.active || level1.completed) {
    return;
  }

  const p = game.player;
  const bob = Math.sin(t * 4.5) * 3;

  // Step 0: Friendly floating movement cues right beside the chameleon
  if (level1.step === 0) {
    ctx.save();
    if (level1.distanceWalked < 70) {
      drawSegmentBadge(ctx, p.x - 52 - bob * 0.5, p.y - 18, '← A', 'rgba(255, 248, 200, 0.92)');
      drawSegmentBadge(ctx, p.x + 52 + bob * 0.5, p.y - 18, 'D →', 'rgba(255, 248, 200, 0.92)');
    }
    if (!level1.didJump) {
      drawSegmentBadge(ctx, p.x, p.y - 54 + bob, '↑ SPACE', '#ffe97a');
    }
    ctx.restore();
  }

  // Step 2: Bouncing pointer chevron above unlinked Emerald nodes (easiest first pair!)
  if (level1.step === 2) {
    for (const node of PIGMENT_NODES) {
      if (node.pigment !== 0 || node.connected) continue;
      if (pigmentState.selectedNodeId === node.id) continue;

      const ny = node.y - 26 + bob;
      ctx.save();
      ctx.fillStyle = '#ffe366';
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(node.x, ny + 8);
      ctx.lineTo(node.x - 7, ny - 2);
      ctx.lineTo(node.x + 7, ny - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}

/* -------------------------------------------------------------------------- */
/*                             Render & Main Loop                             */
/* -------------------------------------------------------------------------- */

function drawPredatorEyes(ctx, t) {
  for (const eye of PREDATOR_EYES) {
    const isHidden = eye.state === 'hidden';
    const isTargeting = eye.state === 'targeting';
    const isBlinking = eye.blinkTimer < 0 && !isTargeting;
    const openness = isBlinking ? 0.12 : isHidden ? 0.58 : isTargeting ? 1.1 : 0.92;
    const s = eye.size;

    ctx.save();
    ctx.translate(eye.x, eye.y);
    ctx.scale(s, s);

    // Subtle shadowed foliage hollow so eyes camouflage naturally into the jungle
    ctx.fillStyle = eye.bgTint;
    ctx.globalAlpha = isHidden ? 0.58 : 0.82;
    ctx.beginPath();
    ctx.ellipse(0, 0, 25, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft predator glow aura when tracking or targeting
    if (!isHidden) {
      const pulse = 0.5 + Math.sin(t * (isTargeting ? 12 : 4)) * 0.28;
      ctx.globalAlpha = (isTargeting ? 0.34 + eye.alert * 0.25 : 0.2) * (0.7 + pulse * 0.4);
      ctx.fillStyle = isTargeting ? (eye.alert > 0.55 ? '#ff3f34' : '#ffaa2b') : '#dfff58';
      ctx.beginPath();
      ctx.ellipse(0, 0, 29, 17, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Iris color blends smoothly from camouflaged lime -> glowing amber -> fierce crimson
    const irisColor = isTargeting
      ? eye.alert > 0.58
        ? '#ff5142'
        : '#ffb830'
      : isHidden
        ? '#a7d94e'
        : '#ffe94d';

    ctx.globalAlpha = isHidden ? 0.62 : 1;

    for (const side of [-1, 1]) {
      const ex = side * 10.5;
      ctx.save();
      ctx.translate(ex, 0);

      // Almond cartoon predator eye shape
      ctx.beginPath();
      ctx.ellipse(0, 0, 7.8, Math.max(1.2, 5.8 * openness), side * -0.18, 0, Math.PI * 2);
      ctx.fillStyle = irisColor;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.stroke();

      // Sharp vertical reptile slit pupil tracking the player!
      if (!isBlinking) {
        const px = Math.max(-3.6, Math.min(3.6, eye.lookX * 0.85));
        const py = Math.max(-2.2, Math.min(2.2, eye.lookY * 0.65));
        const pupilW = isTargeting ? 1.7 + Math.sin(t * 14) * 0.2 : 2.3;
        ctx.fillStyle = '#0d1414';
        ctx.beginPath();
        ctx.ellipse(px, py, pupilW, Math.max(1.2, 4.4 * openness), 0, 0, Math.PI * 2);
        ctx.fill();

        // Glint highlight
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px + 1.2, py - 1.4, 1.05, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fierce furrowed upper brow sloping downward toward the center when targeting
      if (isTargeting) {
        ctx.strokeStyle = '#112b2f';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(side * 7.5, -6.4);
        ctx.lineTo(side * -7.5, -2.0);
        ctx.stroke();
      }

      ctx.restore();
    }

    ctx.restore();
  }
}

function drawPredatorWarnings(ctx, t) {
  if (game.state !== GameState.PLAYING) return;

  const p = game.player;
  const px = p.x;
  const py = p.y - p.h * 0.5;

  for (const eye of PREDATOR_EYES) {
    if (eye.state !== 'targeting' && eye.alert <= 0.08) continue;

    const isFull = eye.alert > 0.6;
    const warnColor = isFull ? '#ff4638' : '#ffb830';
    const pulse = 0.5 + Math.sin(t * 14) * 0.5;

    ctx.save();

    // Expanding target-lock warning ring around the predator eyes
    const ringR = 22 + pulse * 10;
    ctx.globalAlpha = Math.max(0.18, eye.alert * 0.72);
    ctx.strokeStyle = warnColor;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = -t * 28;
    ctx.beginPath();
    ctx.arc(eye.x, eye.y, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Faint tracking sightline cone toward the player
    ctx.globalAlpha = Math.max(0.12, eye.alert * 0.48);
    ctx.strokeStyle = warnColor;
    ctx.lineWidth = isFull ? 2.4 : 1.8;
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -t * 42;
    ctx.beginPath();
    ctx.moveTo(eye.x, eye.y);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.setLineDash([]);

    // Popping '!' warning badge above targeting eyes
    const popScale = 1 + eye.warnPop * 0.45;
    const badgeY = eye.y - 24 + Math.sin(t * 10) * 1.6;
    ctx.globalAlpha = Math.min(1, 0.55 + eye.alert * 0.45);
    ctx.translate(eye.x, badgeY);
    ctx.scale(popScale, popScale);
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = warnColor;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();

    ctx.fillStyle = '#fffef5';
    ctx.font = '700 13px "Fredoka", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 0.5);

    ctx.restore();
  }
}

function drawThreatVignette(ctx) {
  if (game.state !== GameState.PLAYING && game.state !== GameState.GAME_OVER) return;
  if (threatState.level < 55) return;

  const intensity = Math.min(1, (threatState.level - 55) / 45);
  const pulse = 0.72 + Math.sin(game.time * 9) * 0.28;
  const alpha = (intensity * 0.34 * pulse).toFixed(3);

  ctx.save();
  const grad = ctx.createRadialGradient(
    GAME_WIDTH / 2,
    GAME_HEIGHT / 2,
    GAME_HEIGHT * 0.32,
    GAME_WIDTH / 2,
    GAME_HEIGHT / 2,
    GAME_WIDTH * 0.62
  );
  grad.addColorStop(0, 'rgba(255, 42, 34, 0)');
  grad.addColorStop(1, `rgba(255, 42, 34, ${alpha})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  ctx.restore();
}

function render() {
  const { ctx, time } = game;
  if (!ctx) return;

  drawSkyAndSunbeams(ctx, time);
  drawDistantHillsAndWaterfall(ctx, time);
  drawJungleTrees(ctx, time);
  drawPredatorEyes(ctx, time);
  drawVines(ctx, time);

  for (const plat of PLATFORMS) {
    drawPlatform(ctx, plat, time);
  }

  drawMonochord(ctx);
  drawPigmentNodesAndLinks(ctx, time);
  drawFxParticles(ctx);
  drawChameleon(ctx, game.player, time);
  drawPredatorWarnings(ctx, time);
  drawLevel1Hints(ctx, time);
  drawPollenAndButterflies(ctx, time);
  drawForegroundFoliage(ctx, time);
  drawThreatVignette(ctx);
}

function gameLoop(timestamp) {
  if (!game.lastFrameTime) {
    game.lastFrameTime = timestamp;
  }

  const rawDt = (timestamp - game.lastFrameTime) / 1000;
  const dt = Math.min(Math.max(rawDt, 0), MAX_DELTA_SECONDS);
  game.lastFrameTime = timestamp;

  update(dt);
  render();

  game.rafId = window.requestAnimationFrame(gameLoop);
}

function init() {
  const canvas = document.getElementById('gameCanvas');
  if (!canvas) {
    throw new Error('Could not find #gameCanvas element.');
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D rendering context.');
  }

  game.canvas = canvas;
  game.ctx = ctx;

  ui.titleScreen = document.getElementById('titleScreen');
  ui.instructionsScreen = document.getElementById('instructionsScreen');
  ui.hudOverlay = document.getElementById('hudOverlay');
  ui.pauseScreen = document.getElementById('pauseScreen');
  ui.hueLabel = document.getElementById('hueLabel');
  ui.hudState = document.getElementById('hudState');
  ui.pigmentBar = document.getElementById('pigmentBar');
  ui.ratioValue = document.getElementById('ratioValue');
  ui.ratioInterval = document.getElementById('ratioInterval');
  ui.hudSoundBtn = document.getElementById('hudSoundBtn');
  ui.sectionsBadge = document.getElementById('sectionsBadge');
  ui.sectionsCount = document.getElementById('sectionsCount');
  ui.targetRatioBar = document.getElementById('targetRatioBar');
  ui.targetRatioValue = document.getElementById('targetRatioValue');
  ui.targetRatioName = document.getElementById('targetRatioName');
  ui.targetMeterFill = document.getElementById('targetMeterFill');
  ui.targetHint = document.getElementById('targetHint');
  ui.targetProgress = document.getElementById('targetProgress');
  ui.levelGuideBar = document.getElementById('levelGuideBar');
  ui.guideBadge = document.getElementById('guideBadge');
  ui.guideText = document.getElementById('guideText');
  ui.guideCheck = document.getElementById('guideCheck');
  ui.guideDots = Array.from(document.querySelectorAll('.guide-dot'));
  ui.levelCompleteScreen = document.getElementById('levelCompleteScreen');
  ui.levelCompleteRibbon = document.getElementById('levelCompleteRibbon');
  ui.levelCompleteIntro = document.getElementById('levelCompleteIntro');
  ui.levelCompleteSkills = document.getElementById('levelCompleteSkills');
  ui.nextLevelBtn = document.getElementById('nextLevelBtn');
  ui.replayLevelBtn = document.getElementById('replayLevelBtn');
  ui.gameOverScreen = document.getElementById('gameOverScreen');
  ui.threatPill = document.getElementById('threatPill');
  ui.threatBarFill = document.getElementById('threatBarFill');
  ui.threatPct = document.getElementById('threatPct');
  ui.alertBanner = document.getElementById('alertBanner');
  ui.alertText = document.getElementById('alertText');
  ui.presetButtons = Array.from(document.querySelectorAll('.preset-btn'));
  ui.pigmentButtons = Array.from(document.querySelectorAll('.pigment-dot'));

  initUnstableTiles(LEVELS[0]);

  resizeCanvas();
  bindEvents();
  updateHud();
  setState(GameState.TITLE);
  render();

  game.rafId = window.requestAnimationFrame(gameLoop);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
