const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

let viewportWidth = window.innerWidth;
let viewportHeight = window.innerHeight;

const hud = document.getElementById("hud");
const overlay = document.getElementById("overlay");
const startBtn = document.getElementById("start-btn");
const batteryFill = document.getElementById("battery-fill");
const tempValue = document.getElementById("temp-value");

const keys = new Set();
const mouse = { x: 0, y: 0 };

const state = {
  running: false,
  lastTime: 0,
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
  requestAnimationFrame(loop);
});

function update(dt) {
  const p = state.player;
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

  p.x = Math.max(p.radius, Math.min(viewportWidth - p.radius, p.x));
  p.y = Math.max(p.radius, Math.min(viewportHeight - p.radius, p.y));
  p.angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);

  if (state.flashlightOn && state.battery > 0) {
    state.battery = Math.max(0, state.battery - dt * 2.2);
    if (state.battery === 0) state.flashlightOn = false;
  }

  batteryFill.style.width = `${state.battery.toFixed(1)}%`;
  tempValue.textContent = `${Math.round(state.temperature)}°C`;
}

function drawGrid() {
  const step = 64;
  ctx.strokeStyle = "#181212";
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

function drawDarkness() {
  const p = state.player;
  ctx.save();
  ctx.fillStyle = "rgba(4, 3, 4, 0.94)";
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  ctx.globalCompositeOperation = "destination-out";

  // Soft personal aura around the player
  const aura = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, 85);
  aura.addColorStop(0, "rgba(0, 0, 0, 0.95)");
  aura.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 85, 0, Math.PI * 2);
  ctx.fill();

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
  ctx.fillStyle = "#0e0b0b";
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  drawGrid();

  // Player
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

  drawDarkness();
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
