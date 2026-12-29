const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

let viewportWidth = window.innerWidth;
let viewportHeight = window.innerHeight;

const hud = document.getElementById("hud");
const controlsHint = document.getElementById("controls-hint");
const overlay = document.getElementById("overlay");
const startBtn = document.getElementById("start-btn");
const batteryFill = document.getElementById("battery-fill");
const tempValue = document.getElementById("temp-value");

const keys = new Set();
const mouse = { x: 0, y: 0 };

const state = {
  running: false,
  lastTime: 0,
  elapsed: 0,
  battery: 100,
  temperature: 37,
  flashlightOn: true,
  player: {
    x: 0,
    y: 0,
    radius: 14,
    speed: 190,
    angle: 0,
  },
};

// Normalized cave layout data (0..1 of viewport) so it scales on one screen
const magmaPools = [
  { rx: 0.18, ry: 0.24, rw: 0.09, rh: 0.075 },
  { rx: 0.82, ry: 0.72, rw: 0.1, rh: 0.085 },
  { rx: 0.76, ry: 0.22, rw: 0.065, rh: 0.055 },
  { rx: 0.24, ry: 0.78, rw: 0.07, rh: 0.055 },
];

const basaltRocks = [
  { rx: 0.36, ry: 0.38, r: 26 },
  { rx: 0.64, ry: 0.42, r: 30 },
  { rx: 0.46, ry: 0.72, r: 22 },
  { rx: 0.56, ry: 0.22, r: 24 },
];

const embers = Array.from({ length: 28 }, () => ({
  x: Math.random(),
  y: Math.random(),
  speed: 0.018 + Math.random() * 0.032,
  size: 1.2 + Math.random() * 2.2,
  phase: Math.random() * Math.PI * 2,
}));

function resize() {
  const dpr = window.devicePixelRatio || 1;
  viewportWidth = window.innerWidth;
  viewportHeight = window.innerHeight;

  canvas.width = Math.floor(viewportWidth * dpr);
  canvas.height = Math.floor(viewportHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (!state.running) {
    state.player.x = viewportWidth / 2;
    state.player.y = viewportHeight / 2;
  }
}

window.addEventListener("resize", resize);
resize();

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  keys.add(key);

  if (key === "f" && state.running) {
    state.flashlightOn = !state.flashlightOn;
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.key.toLowerCase());
});

window.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

startBtn.addEventListener("click", () => {
  state.running = true;
  state.lastTime = performance.now();
  state.player.x = viewportWidth / 2;
  state.player.y = viewportHeight / 2;
  state.battery = 100;
  state.flashlightOn = true;

  overlay.classList.add("hidden");
  hud.classList.remove("hidden");
  controlsHint.classList.remove("hidden");
  requestAnimationFrame(loop);
});

function update(dt) {
  state.elapsed += dt;
  const p = state.player;
  const margin = 48;

  let dx = 0;
  let dy = 0;
  if (keys.has("w") || keys.has("arrowup")) dy -= 1;
  if (keys.has("s") || keys.has("arrowdown")) dy += 1;
  if (keys.has("a") || keys.has("arrowleft")) dx -= 1;
  if (keys.has("d") || keys.has("arrowright")) dx += 1;

  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    p.x += (dx / len) * p.speed * dt;
    p.y += (dy / len) * p.speed * dt;
  }

  p.x = Math.max(margin + p.radius, Math.min(viewportWidth - margin - p.radius, p.x));
  p.y = Math.max(margin + p.radius, Math.min(viewportHeight - margin - p.radius, p.y));
  p.angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);

  // Flashlight battery drain
  if (state.flashlightOn && state.battery > 0) {
    state.battery = Math.max(0, state.battery - dt * 2.2);
    if (state.battery === 0) state.flashlightOn = false;
  }

  // Ambient pyrometer reading rises near magma pools
  let nearestHeat = 37;
  for (const pool of magmaPools) {
    const px = pool.rx * viewportWidth;
    const py = pool.ry * viewportHeight;
    const dist = Math.hypot(p.x - px, p.y - py);
    const heat = Math.max(0, 1 - dist / 260) * 140;
    nearestHeat = Math.max(nearestHeat, 37 + heat);
  }
  state.temperature += (nearestHeat - state.temperature) * Math.min(1, dt * 4);

  // Rising embers
  for (const e of embers) {
    e.y -= e.speed * dt;
    e.x += Math.sin(state.elapsed * 1.4 + e.phase) * 0.008 * dt;
    if (e.y < -0.02) {
      e.y = 1.02;
      e.x = Math.random();
    }
  }

  batteryFill.style.width = `${state.battery.toFixed(1)}%`;
  tempValue.textContent = `${Math.round(state.temperature)}°C`;
}

function drawCaveFloor() {
  const grad = ctx.createRadialGradient(
    viewportWidth / 2,
    viewportHeight / 2,
    40,
    viewportWidth / 2,
    viewportHeight / 2,
    Math.max(viewportWidth, viewportHeight) * 0.65
  );
  grad.addColorStop(0, "#1c1311");
  grad.addColorStop(0.65, "#120c0b");
  grad.addColorStop(1, "#090606");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  // Subtle volcanic floor tiles/cracks grid
  const step = 72;
  ctx.strokeStyle = "rgba(255, 110, 50, 0.045)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x < viewportWidth; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, viewportHeight);
  }
  for (let y = 0; y < viewportHeight; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(viewportWidth, y);
  }
  ctx.stroke();
}

function drawMagmaPools() {
  const pulse = 0.85 + Math.sin(state.elapsed * 2.4) * 0.15;

  for (const pool of magmaPools) {
    const x = pool.rx * viewportWidth;
    const y = pool.ry * viewportHeight;
    const rx = pool.rw * viewportWidth;
    const ry = pool.rh * viewportHeight;

    // Outer ambient heat glow
    const glow = ctx.createRadialGradient(x, y, rx * 0.2, x, y, Math.max(rx, ry) * 2.1);
    glow.addColorStop(0, `rgba(255, 90, 20, ${0.38 * pulse})`);
    glow.addColorStop(0.5, `rgba(200, 40, 10, ${0.14 * pulse})`);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(rx, ry) * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Molten core
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const core = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    core.addColorStop(0, "#ffe066");
    core.addColorStop(0.45, "#ff6a1a");
    core.addColorStop(0.85, "#8a1c08");
    core.addColorStop(1, "#260906");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawCaveWalls() {
  const w = viewportWidth;
  const h = viewportHeight;
  const wallDepth = 42;

  ctx.fillStyle = "#080606";
  ctx.strokeStyle = "#241715";
  ctx.lineWidth = 3;

  // Top jagged basalt wall
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  for (let x = w; x >= 0; x -= 64) {
    const jag = wallDepth + Math.sin(x * 0.03) * 14;
    ctx.lineTo(x, jag);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bottom jagged basalt wall
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(w, h);
  for (let x = w; x >= 0; x -= 64) {
    const jag = h - (wallDepth + Math.cos(x * 0.025) * 14);
    ctx.lineTo(x, jag);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Interior basalt rock outcrops
  for (const rock of basaltRocks) {
    const x = rock.rx * w;
    const y = rock.ry * h;
    ctx.fillStyle = "#16100f";
    ctx.strokeStyle = "#2c1d19";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, rock.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawEmbers() {
  for (const e of embers) {
    const x = e.x * viewportWidth;
    const y = e.y * viewportHeight;
    const alpha = 0.35 + Math.sin(state.elapsed * 3 + e.phase) * 0.25;
    ctx.fillStyle = `rgba(255, 140, 50, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, e.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer() {
  const p = state.player;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.fillStyle = "#d8c8b8";
  ctx.beginPath();
  ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff5722";
  ctx.fillRect(4, -3, 12, 6);
  ctx.restore();
}

function drawDarkness() {
  const p = state.player;
  ctx.save();
  ctx.fillStyle = "rgba(4, 3, 4, 0.88)";
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  ctx.globalCompositeOperation = "destination-out";

  // Soft personal aura around the player
  const aura = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, 90);
  aura.addColorStop(0, "rgba(0, 0, 0, 0.95)");
  aura.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 90, 0, Math.PI * 2);
  ctx.fill();

  // Let magma pools faintly pierce the darkness
  for (const pool of magmaPools) {
    const x = pool.rx * viewportWidth;
    const y = pool.ry * viewportHeight;
    const r = Math.max(pool.rw * viewportWidth, pool.rh * viewportHeight) * 1.65;
    const magmaLight = ctx.createRadialGradient(x, y, 8, x, y, r);
    magmaLight.addColorStop(0, "rgba(0, 0, 0, 0.9)");
    magmaLight.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = magmaLight;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Flashlight cone
  if (state.flashlightOn && state.battery > 0) {
    const range = 340;
    const spread = Math.PI / 6;
    const beam = ctx.createRadialGradient(p.x, p.y, 12, p.x, p.y, range);
    beam.addColorStop(0, "rgba(0, 0, 0, 1)");
    beam.addColorStop(0.7, "rgba(0, 0, 0, 0.85)");
    beam.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.arc(p.x, p.y, range, p.angle - spread, p.angle + spread);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function render() {
  drawCaveFloor();
  drawMagmaPools();
  drawCaveWalls();
  drawPlayer();
  drawDarkness();
  drawEmbers();
}

function loop(now) {
  if (!state.running) return;
  const dt = Math.min(0.05, (now - state.lastTime) / 1000);
  state.lastTime = now;

  update(dt);
  render();

  requestAnimationFrame(loop);
}

render();
