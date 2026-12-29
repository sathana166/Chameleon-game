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
});

const AnimState = Object.freeze({
  IDLE: 'idle',
  RUN: 'run',
  JUMP: 'jump',
  FALL: 'fall',
});

const CHAMELEON_PALETTES = Object.freeze([
  { name: 'Emerald', body: '#3de085', belly: '#b9ffba', stripe: '#148f60', crest: '#ffe366' },
  { name: 'Lagoon', body: '#37d8ff', belly: '#c6fbff', stripe: '#107bb3', crest: '#ff8ad4' },
  { name: 'Orchid', body: '#f063c8', belly: '#ffd1f2', stripe: '#9e2683', crest: '#7cff9f' },
  { name: 'Sunburst', body: '#ffb830', belly: '#fff0a8', stripe: '#cc5e14', crest: '#5beaff' },
  { name: 'Lime', body: '#9de83a', belly: '#edffab', stripe: '#41941b', crest: '#ff70a6' },
]);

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
 * Passing through a vine adds a spring sway impulse and rustles tiny leaves.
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

const MONOCHORD_STRING = Object.freeze({
  x1: 276,
  x2: 684,
  y: 348,
});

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
 * Dynamic dust puffs and chromatic burst particles for movement feedback.
 */
const fxParticles = [];

const ui = {
  titleScreen: null,
  instructionsScreen: null,
  hudOverlay: null,
  pauseScreen: null,
  hueSwatch: null,
  hueLabel: null,
  hudState: null,
};

const input = {
  left: false,
  right: false,
  jumpHeld: false,
  jumpBufferTimer: 0,
};

const game = {
  canvas: null,
  ctx: null,
  state: GameState.TITLE,
  previousState: GameState.TITLE,
  time: 0,
  lastFrameTime: 0,
  rafId: null,
  stringVibration: 0,
  stringHueShift: 0,
  player: {
    // Bottom-center of the explicit AABB collision box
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

function spawnColorBurst(x, y, color) {
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2 + Math.random() * 0.3;
    const speed = 60 + Math.random() * 90;
    fxParticles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 35,
      radius: 3 + Math.random() * 3.2,
      life: 0,
      maxLife: 0.35 + Math.random() * 0.2,
      color,
      gravity: 260,
    });
  }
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
}

/* -------------------------------------------------------------------------- */
/*                                 UI & State                                 */
/* -------------------------------------------------------------------------- */

function updateHud() {
  const palette = CHAMELEON_PALETTES[game.player.paletteIndex];
  const nextHueText = palette.name;
  const nextStateText = game.player.animState.toUpperCase();

  if (ui.hueSwatch && ui.hueSwatch.dataset.color !== palette.body) {
    ui.hueSwatch.style.background = palette.body;
    ui.hueSwatch.dataset.color = palette.body;
  }
  if (ui.hueLabel && ui.hueLabel.textContent !== nextHueText) {
    ui.hueLabel.textContent = nextHueText;
  }
  if (ui.hudState && ui.hudState.textContent !== nextStateText) {
    ui.hudState.textContent = nextStateText;
  }
}

function clearInput() {
  input.left = false;
  input.right = false;
  input.jumpHeld = false;
  input.jumpBufferTimer = 0;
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

  if (nextState === GameState.TITLE) {
    resetPlayerToPerch();
    clearInput();
  } else if (nextState === GameState.PAUSED || nextState === GameState.INSTRUCTIONS) {
    clearInput();
  }

  if (nextState === GameState.PLAYING) {
    updateHud();
  }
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

function startGame() {
  resetPlayerToPerch(true);
  game.stringVibration = 16;
  setState(GameState.PLAYING);
}

function openInstructions(fromState) {
  game.previousState = fromState;
  setState(GameState.INSTRUCTIONS);
}

function closeInstructions() {
  setState(game.previousState === GameState.PAUSED ? GameState.PAUSED : GameState.TITLE);
}

function cycleChameleonColor() {
  const p = game.player;
  p.paletteIndex = (p.paletteIndex + 1) % CHAMELEON_PALETTES.length;
  game.stringHueShift += 45;
  game.stringVibration = Math.max(game.stringVibration, 9);
  spawnColorBurst(p.x, p.y - p.h * 0.5, CHAMELEON_PALETTES[p.paletteIndex].body);
  updateHud();
}

/* -------------------------------------------------------------------------- */
/*                               Canvas & Events                              */
/* -------------------------------------------------------------------------- */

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
    }
  });

  window.addEventListener('keyup', (event) => {
    const code = event.code;

    if (code === 'ArrowLeft' || code === 'KeyA') {
      input.left = false;
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      input.right = false;
    } else if (isJumpKey(code)) {
      input.jumpHeld = false;
      // Variable jump height: gently cut upward velocity when releasing jump early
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

  // World left & right wall boundaries
  if (p.x - halfW < 4) {
    p.x = 4 + halfW;
    p.vx = 0;
  } else if (p.x + halfW > GAME_WIDTH - 4) {
    p.x = GAME_WIDTH - 4 - halfW;
    p.vx = 0;
  }

  // Side AABB collision against solid ground ledges & center island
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

    // Ignore tiny grazing contact at the top surface while walking onto/off ledges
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

  // Top ceiling boundary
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

    // Landing on top of any platform (both solid and one-way ledges)
    if (p.vy >= 0 && prevBottom <= platTop + 8 && p.y >= platTop) {
      p.y = platTop;
      p.vy = 0;
      p.grounded = true;
      p.groundPlatform = plat;
      return;
    }

    // Bottom collision against solid platforms (head bonk)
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

  // Stretch vertically on launch
  p.scaleX = 0.82;
  p.scaleY = 1.22;
  spawnDustBurst(p.x, p.y, 7, '#f2fff5', 110, 45);
}

function updatePlayer(dt) {
  const p = game.player;
  const wasGrounded = p.grounded;
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  // Horizontal velocity with smooth acceleration & deceleration
  const accel = p.grounded ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
  const decel = p.grounded ? PHYSICS.GROUND_DECEL : PHYSICS.AIR_DECEL;
  if (moveDir !== 0) {
    p.vx = approach(p.vx, moveDir * PHYSICS.MOVE_SPEED, accel * dt);
    p.facing = moveDir;
  } else {
    p.vx = approach(p.vx, 0, decel * dt);
  }

  // Update coyote time and jump buffer timers
  if (p.grounded) {
    p.coyoteTimer = PHYSICS.COYOTE_TIME;
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  }

  if (input.jumpBufferTimer > 0) {
    input.jumpBufferTimer = Math.max(0, input.jumpBufferTimer - dt);
  }

  // Trigger jump when buffered and standing on ground (or within coyote window)
  if (input.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
    executeJump(p);
  }

  // Apply gravity (slightly heavier when descending for crisp platforming)
  const gravityMult = p.vy > 0 ? PHYSICS.FALL_GRAVITY_MULT : 1;
  p.vy = Math.min(p.vy + PHYSICS.GRAVITY * gravityMult * dt, PHYSICS.MAX_FALL_SPEED);

  // Move horizontally & resolve X collisions
  p.x += p.vx * dt;
  resolveHorizontalCollisions(p);

  // Move vertically & resolve Y collisions (ground detection)
  const prevBottom = p.y;
  const prevTop = p.y - p.h;
  const impactSpeed = p.vy;
  p.y += p.vy * dt;
  resolveVerticalCollisions(p, prevBottom, prevTop);

  // Detect landing impact for squash-and-stretch + dust puff
  if (!wasGrounded && p.grounded) {
    const intensity = Math.min(1, impactSpeed / 560);
    p.scaleX = 1 + 0.24 * intensity;
    p.scaleY = 1 - 0.22 * intensity;
    spawnDustBurst(p.x, p.y, 6, '#e3ffe8', 95, 55);
  }

  // Pluck the glowing monochord string when passing through it
  const midYPrev = prevBottom - p.h * 0.5;
  const midYNow = p.y - p.h * 0.5;
  const inStringX = p.x >= MONOCHORD_STRING.x1 && p.x <= MONOCHORD_STRING.x2;
  const crossedString =
    (midYPrev <= MONOCHORD_STRING.y && midYNow >= MONOCHORD_STRING.y) ||
    (midYPrev >= MONOCHORD_STRING.y && midYNow <= MONOCHORD_STRING.y);
  if (inStringX && crossedString && Math.abs(p.vy) > 40) {
    game.stringVibration = 22;
    cycleChameleonColor();
  }

  // Rescue if chameleon drops into the misty chasm
  if (p.y > GAME_HEIGHT + 72) {
    resetPlayerToPerch(true);
    game.stringVibration = 14;
  }

  // Animation state machine
  if (!p.grounded) {
    p.animState = p.vy < 0 ? AnimState.JUMP : AnimState.FALL;
    p.walkCycle += dt * 4;
    p.tilt = approach(p.tilt, p.vy * 0.00028, dt * 6);
  } else if (Math.abs(p.vx) > 18) {
    p.animState = AnimState.RUN;
    p.walkCycle += dt * (Math.abs(p.vx) / 22);
    p.tilt = approach(p.tilt, 0.06, dt * 8);

    // Subtle grass dust puffs while sprinting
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

  // Smooth spring recovery back to normal scale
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
    // Damped spring back to neutral sway
    const springForce = -22 * vine.push;
    const damping = -4.2 * vine.pushVel;
    vine.pushVel += (springForce + damping) * dt;
    vine.push += vine.pushVel * dt;

    // Gentle interactive rustle when the chameleon brushes past a vine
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

function update(dt) {
  game.time += dt;
  game.stringVibration = Math.max(0, game.stringVibration - dt * 18);
  updateFxParticles(dt);
  updateVines(dt);

  // Periodic cute chameleon blink
  game.player.blinkTimer -= dt;
  if (game.player.blinkTimer < -0.14) {
    game.player.blinkTimer = 2.4 + (Math.sin(game.time * 1.7) + 1) * 1.2;
  }

  // Keep title & instructions backdrop alive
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

  // Ground-anchored polka-dot mushrooms on raised earth blocks & tiled floor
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

function drawMonochordString(ctx, t) {
  const { x1, x2, y } = MONOCHORD_STRING;
  const midX = (x1 + x2) / 2;
  const vib = Math.sin(t * 36) * game.stringVibration;
  const idleSway = Math.sin(t * 2.1) * 3.5;
  const ctrlY = y + idleSway + vib;
  const baseHue = (game.stringHueShift + CHAMELEON_PALETTES[game.player.paletteIndex].name.length * 25) % 360;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.quadraticCurveTo(midX, ctrlY, x2, y);
  ctx.lineWidth = 10;
  ctx.strokeStyle = `hsla(${baseHue}, 95%, 68%, 0.28)`;
  ctx.stroke();

  ctx.lineWidth = 6.5;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  const grad = ctx.createLinearGradient(x1, y, x2, y);
  grad.addColorStop(0, '#62f598');
  grad.addColorStop(0.33, '#54e8ff');
  grad.addColorStop(0.66, '#ff70c8');
  grad.addColorStop(1, '#ffe366');
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = grad;
  ctx.stroke();

  const endNodes = [
    [x1, y, '#62f598'],
    [x2, y, '#ffe366'],
  ];
  for (const [nx, ny, col] of endNodes) {
    ctx.beginPath();
    ctx.arc(nx, ny, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();
  }

  ctx.restore();
}

function drawGroundTileUnit(ctx, tx, ty, size, index, isTopEdge, t) {
  const dirtShades = [
    { top: '#8f5a38', mid: '#704328', low: '#4e2e1b' },
    { top: '#845234', mid: '#683d25', low: '#482a19' },
    { top: '#955e3a', mid: '#74462a', low: '#52301c' },
  ];
  const shade = dirtShades[index % dirtShades.length];

  // Tile body base
  const tileGrad = ctx.createLinearGradient(tx, ty, tx, ty + size);
  tileGrad.addColorStop(0, shade.top);
  tileGrad.addColorStop(0.68, shade.mid);
  tileGrad.addColorStop(1, shade.low);
  ctx.fillStyle = tileGrad;
  ctx.fillRect(tx, ty, size, size);

  // Subtle cartoon beveled stone/earth inner face & mortar seam
  ctx.strokeStyle = 'rgba(17, 43, 47, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(tx + 1, ty + 1, size - 2, size - 2);

  // Soft top-left highlight inside each tile
  ctx.fillStyle = 'rgba(255, 224, 178, 0.14)';
  drawRoundedRect(ctx, tx + 6, ty + 18, size - 16, 6, 3);
  ctx.fill();

  // Stylized embedded pebbles / roots varied by tile index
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

  // Darker stone bedrock lip along the bottom edge of each floor tile
  ctx.fillStyle = 'rgba(17, 43, 47, 0.28)';
  ctx.fillRect(tx, ty + size - 7, size, 7);

  // Lush grassy tile cap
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

    // Crisp sunlit turf highlight
    ctx.beginPath();
    ctx.moveTo(tx + 6, ty + 3.5);
    ctx.lineTo(tx + size - 6, ty + 3.5);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(225, 255, 160, 0.78)';
    ctx.stroke();

    // Occasional little flower sprouting from specific ground tiles
    if (index === 4 || index === 9 || index === 14 || index === 17) {
      const bob = Math.sin(t * 2.2 + index) * 1.1;
      drawFlower(ctx, tx + size * 0.5, ty - 5 + bob, 4.8, FLOWER_COLORS[index % FLOWER_COLORS.length]);
    }
  }
}

function drawTiledGroundPlatform(ctx, plat, t) {
  ctx.save();
  const cols = Math.max(1, Math.round(plat.w / TILE_SIZE));
  for (let i = 0; i < cols; i += 1) {
    drawGroundTileUnit(ctx, plat.x + i * TILE_SIZE, plat.y, TILE_SIZE, i + (plat.id === 'right-step' ? 12 : 0), true, t);
  }

  // Crisp outer ink frame around step blocks so they pop against the floor
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.lineWidth = 3.2;
  ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
  ctx.restore();
}

function drawPlatform(ctx, plat, t) {
  if (plat.style === 'ground-tiles' || plat.style === 'earth-block') {
    drawTiledGroundPlatform(ctx, plat, t);
    return;
  }

  const { x, y, w, h, style, flowerSet } = plat;
  const bodyColors =
    style === 'stone'
      ? { top: '#7f999d', mid: '#566f76', dark: '#3d5159' }
      : style === 'canopy'
        ? { top: '#9c633b', mid: '#78482b', dark: '#56321e' }
        : { top: '#8f5b3a', mid: '#6e4229', dark: '#4f2e1c' };

  ctx.save();

  if (style !== 'lush') {
    ctx.fillStyle = 'rgba(10, 34, 36, 0.24)';
    drawRoundedRect(ctx, x + 4, y + 8, w, h, style === 'island' ? 24 : 14);
    ctx.fill();
  }

  const baseRadius = style === 'island' ? 26 : style === 'lush' ? 18 : 14;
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
    const py = y + 22 + (i % 2) * 8;
    if (py < y + h - 10) {
      drawRoundedRect(ctx, px, py, 20 + (i % 2) * 10, 7, 4);
      ctx.fill();
    }
  }

  if (style === 'island') {
    const crystals = [
      [x + 64, y + h - 16, '#58eaff'],
      [x + w - 76, y + h - 14, '#ff77c6'],
      [x + w / 2, y + h - 12, '#ffe164'],
    ];
    for (const [cx, cy, col] of crystals) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 9);
      ctx.lineTo(cx + 8, cy);
      ctx.lineTo(cx, cy + 9);
      ctx.lineTo(cx - 8, cy);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.stroke();
    }
  }

  const turfH = style === 'stone' ? 13 : 17;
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
    const dip = i % 2 === 0 ? turfH + 5 : turfH - 2;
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

  // Limb offsets tailored per animation state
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

  // Dynamic grounded shadow (shrinks gently when high in the air)
  if (p.grounded) {
    ctx.fillStyle = 'rgba(12, 38, 34, 0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 1, 22 * p.scaleX, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Anchor transform at bottom-center (feet) for crisp squash-and-stretch
  ctx.translate(p.x, p.y + runBob);
  ctx.scale(p.facing * p.scaleX, p.scaleY);
  ctx.rotate(p.tilt);
  ctx.translate(0, -16);

  // Curled spiral tail with state-driven wag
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

  // Back legs
  ctx.fillStyle = palette.stripe;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.lineWidth = 2.6;
  drawRoundedRect(ctx, -12 + backLegB, 5 + legLiftY, 8, 11, 3.5);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(ctx, 5 + frontLegB, 5 + legLiftY, 8, 11, 3.5);
  ctx.fill();
  ctx.stroke();

  // Dorsal crest ridges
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

  // Plump rounded cartoon body
  ctx.beginPath();
  ctx.ellipse(-2, -1 + breathe * 0.4, 21, 13.5, -0.05, 0, Math.PI * 2);
  ctx.fillStyle = palette.body;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  // Lighter belly curve
  ctx.beginPath();
  ctx.ellipse(-1, 4.5 + breathe * 0.4, 15, 6.2, 0, 0, Math.PI);
  ctx.fillStyle = palette.belly;
  ctx.fill();

  // Chromatic vertical stripes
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

  // Front legs
  ctx.fillStyle = palette.body;
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = OUTLINE_COLOR;
  drawRoundedRect(ctx, -7 + backLegA, 6 + legLiftY, 8.5, 10.5, 3.5);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(ctx, 10 + frontLegA, 6 + legLiftY, 8.5, 10.5, 3.5);
  ctx.fill();
  ctx.stroke();

  // Head & playful casque crown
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

  // Rosy cheek
  ctx.fillStyle = 'rgba(255, 112, 166, 0.5)';
  ctx.beginPath();
  ctx.ellipse(24.5, 0.5 + breathe * 0.5, 3.6, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Happy smile (opens slightly while jumping!)
  ctx.beginPath();
  ctx.moveTo(21, 3.2 + breathe * 0.5);
  ctx.quadraticCurveTo(25.5, isJump ? 6.6 : 5.4 + breathe * 0.5, 29, 1.5 + breathe * 0.5);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.stroke();

  // Iconic big cartoon chameleon turret eye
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

/* -------------------------------------------------------------------------- */
/*                             Render & Main Loop                             */
/* -------------------------------------------------------------------------- */

function render() {
  const { ctx, time } = game;
  if (!ctx) return;

  drawSkyAndSunbeams(ctx, time);
  drawDistantHillsAndWaterfall(ctx, time);
  drawJungleTrees(ctx, time);
  drawVines(ctx, time);
  drawMonochordString(ctx, time);

  for (const plat of PLATFORMS) {
    drawPlatform(ctx, plat, time);
  }

  drawFxParticles(ctx);
  drawChameleon(ctx, game.player, time);
  drawPollenAndButterflies(ctx, time);
  drawForegroundFoliage(ctx, time);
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
  ui.hueSwatch = document.getElementById('hueSwatch');
  ui.hueLabel = document.getElementById('hueLabel');
  ui.hudState = document.getElementById('hudState');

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
