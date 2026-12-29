'use strict';

/**
 * Logical game resolution.
 * The canvas scales cleanly to fit its container and crisp device pixel ratios.
 */
const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;
const MAX_DELTA_SECONDS = 0.05;

const GameState = Object.freeze({
  TITLE: 'title',
  PLAYING: 'playing',
  PAUSED: 'paused',
});

const game = {
  canvas: null,
  ctx: null,
  state: GameState.TITLE,
  time: 0,
  lastFrameTime: 0,
  rafId: null,
  keys: new Set(),
  player: {
    x: GAME_WIDTH / 2,
    y: GAME_HEIGHT / 2,
    radius: 18,
    speed: 260,
    hue: 160,
  },
};

/**
 * Resize the backing canvas buffer for crisp rendering on high-DPI screens
 * while keeping drawing coordinates in the fixed 960x540 logical space.
 */
function resizeCanvas() {
  const { canvas, ctx } = game;
  if (!canvas || !ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(GAME_WIDTH * dpr);
  canvas.height = Math.round(GAME_HEIGHT * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/**
 * Reset entity positions and start (or restart) active gameplay.
 */
function startGame() {
  game.state = GameState.PLAYING;
  game.player.x = GAME_WIDTH / 2;
  game.player.y = GAME_HEIGHT / 2;
  game.player.hue = 160;
}

/**
 * Toggle pause state during active gameplay.
 */
function togglePause() {
  if (game.state === GameState.PLAYING) {
    game.state = GameState.PAUSED;
  } else if (game.state === GameState.PAUSED) {
    game.state = GameState.PLAYING;
  }
}

/**
 * Register keyboard, pointer, and window resize listeners.
 */
function bindEvents() {
  window.addEventListener('resize', resizeCanvas);

  window.addEventListener('keydown', (event) => {
    const code = event.code;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      event.preventDefault();
    }

    if (code === 'Space' || code === 'Enter') {
      if (game.state === GameState.TITLE) {
        startGame();
      } else if (game.state === GameState.PAUSED) {
        togglePause();
      }
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      togglePause();
      return;
    }

    game.keys.add(code);
  });

  window.addEventListener('keyup', (event) => {
    game.keys.delete(event.code);
  });

  window.addEventListener('blur', () => {
    game.keys.clear();
  });

  game.canvas.addEventListener('pointerdown', () => {
    if (game.state === GameState.TITLE) {
      startGame();
    } else if (game.state === GameState.PAUSED) {
      togglePause();
    }
  });
}

/**
 * Advance game state using delta time in seconds.
 */
function update(dt) {
  game.time += dt;

  if (game.state !== GameState.PLAYING) {
    return;
  }

  let moveX = 0;
  let moveY = 0;

  if (game.keys.has('ArrowLeft') || game.keys.has('KeyA')) moveX -= 1;
  if (game.keys.has('ArrowRight') || game.keys.has('KeyD')) moveX += 1;
  if (game.keys.has('ArrowUp') || game.keys.has('KeyW')) moveY -= 1;
  if (game.keys.has('ArrowDown') || game.keys.has('KeyS')) moveY += 1;

  if (moveX !== 0 || moveY !== 0) {
    const length = Math.hypot(moveX, moveY);
    game.player.x += (moveX / length) * game.player.speed * dt;
    game.player.y += (moveY / length) * game.player.speed * dt;
  }

  // Keep player within canvas bounds
  const r = game.player.radius;
  game.player.x = Math.max(r, Math.min(GAME_WIDTH - r, game.player.x));
  game.player.y = Math.max(r, Math.min(GAME_HEIGHT - r, game.player.y));

  // Shift hue gently based on horizontal position (monochord motif)
  game.player.hue = 120 + (game.player.x / GAME_WIDTH) * 180;
}

/**
 * Draw the shared backdrop and subtle coordinate grid.
 */
function drawBackground(ctx) {
  const gradient = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
  gradient.addColorStop(0, '#0f172a');
  gradient.addColorStop(1, '#090d16');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  const gridSize = 48;

  ctx.beginPath();
  for (let x = gridSize; x < GAME_WIDTH; x += gridSize) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, GAME_HEIGHT);
  }
  for (let y = gridSize; y < GAME_HEIGHT; y += gridSize) {
    ctx.moveTo(0, y);
    ctx.lineTo(GAME_WIDTH, y);
  }
  ctx.stroke();
}

/**
 * Draw a subtle animated center string / wave referencing the monochord theme.
 */
function drawCenterString(ctx) {
  const midY = GAME_HEIGHT / 2;
  const hue = (150 + game.time * 24) % 360;

  ctx.save();
  ctx.strokeStyle = `hsla(${hue}, 70%, 62%, 0.45)`;
  ctx.lineWidth = 2;
  ctx.beginPath();

  for (let x = 0; x <= GAME_WIDTH; x += 8) {
    const envelope = Math.sin((x / GAME_WIDTH) * Math.PI);
    const wave = Math.sin(x * 0.02 + game.time * 3) * 14 * envelope;
    const y = midY + wave;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }

  ctx.stroke();
  ctx.restore();
}

/**
 * Draw the initial title screen on the canvas.
 */
function drawTitleScreen(ctx) {
  drawCenterString(ctx);

  const pulse = 0.72 + Math.sin(game.time * 2.5) * 0.28;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 44px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('CHAMELEON MONOCHORD', GAME_WIDTH / 2, GAME_HEIGHT / 2 - 42);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 17px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('2D HTML5 Canvas Starter Initialized', GAME_WIDTH / 2, GAME_HEIGHT / 2 + 4);

  ctx.fillStyle = `rgba(52, 211, 153, ${pulse.toFixed(3)})`;
  ctx.font = '600 18px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Press Space or Click to Start', GAME_WIDTH / 2, GAME_HEIGHT / 2 + 64);
}

/**
 * Draw the active gameplay screen and minimal HUD.
 */
function drawPlayingScreen(ctx) {
  drawCenterString(ctx);

  const { x, y, radius, hue } = game.player;

  // Soft outer glow
  const glow = ctx.createRadialGradient(x, y, radius * 0.3, x, y, radius * 2.4);
  glow.addColorStop(0, `hsla(${hue}, 80%, 62%, 0.45)`);
  glow.addColorStop(1, `hsla(${hue}, 80%, 62%, 0)`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius * 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Player node
  ctx.fillStyle = `hsl(${hue}, 78%, 58%)`;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#f8fafc';
  ctx.stroke();

  // Minimal HUD
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 14px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('STATUS: RUNNING', 20, 18);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 13px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`POS: ${Math.round(x)}, ${Math.round(y)}`, 20, 38);
}

/**
 * Draw a semi-transparent pause overlay on top of the active scene.
 */
function drawPauseOverlay(ctx) {
  ctx.fillStyle = 'rgba(9, 13, 22, 0.58)';
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 32px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('PAUSED', GAME_WIDTH / 2, GAME_HEIGHT / 2 - 12);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '400 16px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Press P, Space, or Click to Resume', GAME_WIDTH / 2, GAME_HEIGHT / 2 + 26);
}

/**
 * Render the current frame based on game state.
 */
function render() {
  const { ctx } = game;
  if (!ctx) return;

  drawBackground(ctx);

  if (game.state === GameState.TITLE) {
    drawTitleScreen(ctx);
  } else {
    drawPlayingScreen(ctx);
    if (game.state === GameState.PAUSED) {
      drawPauseOverlay(ctx);
    }
  }
}

/**
 * Main requestAnimationFrame game loop.
 */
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

/**
 * Initialize canvas, context, events, and start the game loop.
 */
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

  resizeCanvas();
  bindEvents();
  render();

  game.rafId = window.requestAnimationFrame(gameLoop);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
