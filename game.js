const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

// Offscreen cache for the detailed lava tube background
const bgCanvas = document.createElement("canvas");
const bgCtx = bgCanvas.getContext("2d");

let viewportWidth = window.innerWidth;
let viewportHeight = window.innerHeight;

const hud = document.getElementById("hud");
const pyrometerPanel = document.getElementById("pyrometer-panel");
const panelToggle = document.getElementById("panel-toggle");
const calibrateBtn = document.getElementById("calibrate-btn");
const pyroStatus = document.getElementById("pyro-status");
const filamentButtons = Array.from(document.querySelectorAll(".filament"));
const controlsHint = document.getElementById("controls-hint");
const objectiveBanner = document.getElementById("objective-banner");
const levelLabel = document.getElementById("level-label");
const zoneName = document.getElementById("zone-name");
const overlay = document.getElementById("overlay");
const startBtn = document.getElementById("start-btn");
const batteryFill = document.getElementById("battery-fill");
const coreFill = document.getElementById("core-fill");
const ventBtn = document.getElementById("vent-btn");
const kilnATempEl = document.getElementById("kiln-a-temp");
const kilnBTempEl = document.getElementById("kiln-b-temp");
const ventABtn = document.getElementById("vent-a-btn");
const ventBBtn = document.getElementById("vent-b-btn");
const tempValue = document.getElementById("temp-value");

const filamentColors = [
  { name: "EMBER", hex: "#ff5722" },
  { name: "AMBER", hex: "#ffb300" },
  { name: "CRIMSON", hex: "#e53935" },
  { name: "TEAL", hex: "#26e6b8" },
];

const filamentState = [
  { colorIdx: 0, targetIdx: 1, offset: 0 },
  { colorIdx: 1, targetIdx: 3, offset: 12 },
  { colorIdx: 2, targetIdx: 0, offset: -6 },
  { colorIdx: 3, targetIdx: 2, offset: 24 },
];

function applyFilamentColors() {
  let matched = 0;
  filamentState.forEach((f, idx) => {
    const btn = filamentButtons[idx];
    const swatch = btn.querySelector(".target-swatch");
    const glow = btn.querySelector(".glow");
    const cur = filamentColors[f.colorIdx];
    const tgt = filamentColors[f.targetIdx];

    swatch.style.background = tgt.hex;
    glow.style.background = `linear-gradient(180deg, #fff6d6 0%, ${cur.hex} 50%, #240c08 100%)`;
    glow.style.boxShadow = `0 0 12px ${cur.hex}`;

    const isMatch = f.colorIdx === f.targetIdx;
    btn.classList.toggle("matched", isMatch);
    if (isMatch) matched += 1;
  });
  pyroStatus.textContent = `${matched} / ${filamentState.length} MATCHED`;
  return matched;
}

function randomizeTargets() {
  filamentState.forEach((f) => {
    f.targetIdx = Math.floor(Math.random() * filamentColors.length);
  });
  applyFilamentColors();
}

filamentButtons.forEach((btn, idx) => {
  btn.addEventListener("click", () => {
    const f = filamentState[idx];
    f.colorIdx = (f.colorIdx + 1) % filamentColors.length;
    const matched = applyFilamentColors();
    if (matched === filamentState.length) {
      state.battery = Math.min(100, state.battery + 20);
      showToast("SPECTRUM MATCHED! (+20% BATTERY)");
      if (state.level === 1 && envObjects.beacon.calibrated && !state.level1Won) {
        state.level1Won = true;
        objectiveBanner.textContent = "LEVEL 1 COMPLETE — ENTERING SPLIT LANES...";
        setTimeout(startLevel2, 1200);
      } else if (state.level === 1) {
        objectiveBanner.textContent = "OBJECTIVE: Approach the pyrometer beacon and press [E]";
      }
      setTimeout(randomizeTargets, 700);
    }
  });
});

ventBtn.addEventListener("mousedown", () => {
  state.venting = true;
});
window.addEventListener("mouseup", () => {
  state.venting = false;
  state.ventingA = false;
  state.ventingB = false;
});
ventABtn.addEventListener("mousedown", () => {
  state.ventingA = true;
});
ventBBtn.addEventListener("mousedown", () => {
  state.ventingB = true;
});
ventBtn.addEventListener("touchstart", (e) => {
  e.preventDefault();
  state.venting = true;
});
window.addEventListener("touchend", () => {
  state.venting = false;
});

panelToggle.addEventListener("click", () => {
  const collapsed = pyrometerPanel.classList.toggle("collapsed");
  panelToggle.textContent = collapsed ? "+" : "−";
});

calibrateBtn.addEventListener("click", () => {
  randomizeTargets();
  showToast("NEW TARGET SPECTRUM SET");
});

applyFilamentColors();

const keys = new Set();
const mouse = { x: 0, y: 0 };

const state = {
  running: false,
  level: 1,
  level1Won: false,
  level2Won: false,
  lastTime: 0,
  elapsed: 0,
  battery: 100,
  temperature: 37,
  kilnTemp: 42,
  kilnATemp: 45,
  kilnBTemp: 48,
  ventingA: false,
  ventingB: false,
  coreIntegrity: 100,
  venting: false,
  flashlightOn: true,
  flicker: 1,
  spotlight: {
    angle: 0,
    speed: 1.05, // radians per second (controlled circular sweep)
    autoRotate: true,
  },
  promptText: "",
  toastText: "",
  toastTimer: 0,
  player: {
    x: 0,
    y: 0,
    radius: 15,
    speed: 190,
    angle: 0,
    walkPhase: 0,
    isMoving: false,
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

const basaltColumns = [
  { rx: 0.12, ry: 0.52, count: 4 },
  { rx: 0.88, ry: 0.44, count: 5 },
  { rx: 0.42, ry: 0.16, count: 3 },
];

const envObjects = {
  beacon: { rx: 0.68, ry: 0.58, calibrated: false },
  crate: { rx: 0.31, ry: 0.62, looted: false },
  kilns: [
    { id: "KILN A", rx: 0.76, ry: 0.28, stabilized: false },
    { id: "KILN B", rx: 0.76, ry: 0.72, stabilized: false },
  ],
  vents: [
    { rx: 0.52, ry: 0.31 },
    { rx: 0.78, ry: 0.84 },
  ],
};

const embers = Array.from({ length: 28 }, () => ({
  x: Math.random(),
  y: Math.random(),
  speed: 0.018 + Math.random() * 0.032,
  size: 1.2 + Math.random() * 2.2,
  phase: Math.random() * Math.PI * 2,
}));

// Deterministic pseudo-random helper so rock details don't flicker on resize
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawPolygon(targetCtx, points) {
  targetCtx.beginPath();
  targetCtx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    targetCtx.lineTo(points[i].x, points[i].y);
  }
  targetCtx.closePath();
}

function buildLavaTubeBackground() {
  const w = viewportWidth;
  const h = viewportHeight;
  bgCanvas.width = w;
  bgCanvas.height = h;
  const rand = mulberry32(4207);

  // 1. Deep lava-tube gradient floor
  const floorGrad = bgCtx.createLinearGradient(0, 0, 0, h);
  floorGrad.addColorStop(0, "#090606");
  floorGrad.addColorStop(0.22, "#150e0c");
  floorGrad.addColorStop(0.5, "#1e1310");
  floorGrad.addColorStop(0.78, "#140d0c");
  floorGrad.addColorStop(1, "#080505");
  bgCtx.fillStyle = floorGrad;
  bgCtx.fillRect(0, 0, w, h);

  // 2. Curved perspective ribbing to give a tunnel/lava-tube feel
  for (let i = 0; i < 10; i++) {
    const x = (i / 9) * w;
    bgCtx.strokeStyle = i % 2 === 0 ? "rgba(5, 3, 3, 0.55)" : "rgba(255, 92, 34, 0.035)";
    bgCtx.lineWidth = i % 2 === 0 ? 18 : 2;
    bgCtx.beginPath();
    bgCtx.moveTo(x + (rand() - 0.5) * 40, 0);
    bgCtx.quadraticCurveTo(w / 2 + (x - w / 2) * 1.15, h / 2, x + (rand() - 0.5) * 40, h);
    bgCtx.stroke();
  }

  // 3. Textured basalt pebbles and surface striations across the floor
  for (let i = 0; i < 240; i++) {
    const px = rand() * w;
    const py = 54 + rand() * (h - 108);
    const pr = 2 + rand() * 14;
    const shade = Math.floor(14 + rand() * 20);
    bgCtx.fillStyle = `rgba(${shade + 8}, ${shade + 1}, ${shade}, ${0.28 + rand() * 0.35})`;
    bgCtx.beginPath();
    bgCtx.ellipse(px, py, pr * (1 + rand() * 0.7), pr * 0.6, rand() * Math.PI, 0, Math.PI * 2);
    bgCtx.fill();
  }

  // 4. Subtle glowing hairline magma fissures in the cooled basalt floor
  bgCtx.lineCap = "round";
  bgCtx.lineJoin = "round";
  for (let i = 0; i < 14; i++) {
    let cx = rand() * w;
    let cy = 70 + rand() * (h - 140);
    const pts = [{ x: cx, y: cy }];
    const steps = 4 + Math.floor(rand() * 5);
    for (let s = 0; s < steps; s++) {
      cx += (rand() - 0.5) * 90;
      cy += (rand() - 0.5) * 45;
      pts.push({ x: cx, y: cy });
    }

    bgCtx.beginPath();
    bgCtx.moveTo(pts[0].x, pts[0].y);
    for (let p = 1; p < pts.length; p++) bgCtx.lineTo(pts[p].x, pts[p].y);
    bgCtx.strokeStyle = "rgba(255, 74, 18, 0.18)";
    bgCtx.lineWidth = 4;
    bgCtx.stroke();

    bgCtx.strokeStyle = "rgba(255, 160, 60, 0.35)";
    bgCtx.lineWidth = 1.2;
    bgCtx.stroke();
  }

  // 5. Layered dark basalt rock walls along top and bottom of the lava tube
  const drawWall = (isTop) => {
    const layers = [
      { depth: 76, color: "#140d0c", stroke: "#2b1b16", jag: 22 },
      { depth: 52, color: "#0d0908", stroke: "#221512", jag: 18 },
      { depth: 30, color: "#070505", stroke: "#180f0e", jag: 12 },
    ];
    for (const layer of layers) {
      const pts = [];
      pts.push({ x: 0, y: isTop ? 0 : h });
      pts.push({ x: w, y: isTop ? 0 : h });
      const segs = Math.max(18, Math.floor(w / 46));
      for (let i = segs; i >= 0; i--) {
        const x = (i / segs) * w;
        const offset = layer.depth + (rand() - 0.3) * layer.jag;
        pts.push({ x, y: isTop ? offset : h - offset });
      }
      drawPolygon(bgCtx, pts);
      bgCtx.fillStyle = layer.color;
      bgCtx.fill();
      bgCtx.strokeStyle = layer.stroke;
      bgCtx.lineWidth = 2;
      bgCtx.stroke();
    }
  };
  drawWall(true);
  drawWall(false);

  // 6. Faceted dark basalt rock formations (boulders)
  for (const rock of basaltRocks) {
    const cx = rock.rx * w;
    const cy = rock.ry * h;
    const r = rock.r;
    const sides = 7;
    const outer = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + rand() * 0.35;
      const dist = r * (0.78 + rand() * 0.34);
      outer.push({ x: cx + Math.cos(a) * dist, y: cy + Math.sin(a) * dist });
    }

    // Drop shadow
    bgCtx.save();
    bgCtx.translate(5, 7);
    drawPolygon(bgCtx, outer);
    bgCtx.fillStyle = "rgba(0, 0, 0, 0.55)";
    bgCtx.fill();
    bgCtx.restore();

    // Base rock body
    drawPolygon(bgCtx, outer);
    bgCtx.fillStyle = "#16100f";
    bgCtx.fill();
    bgCtx.strokeStyle = "#30201a";
    bgCtx.lineWidth = 2;
    bgCtx.stroke();

    // Inner bevel/highlight facet
    const inner = outer.map((pt) => ({
      x: cx + (pt.x - cx) * 0.55 - 2,
      y: cy + (pt.y - cy) * 0.55 - 2,
    }));
    drawPolygon(bgCtx, inner);
    bgCtx.fillStyle = "#221917";
    bgCtx.fill();
  }
}

function resize() {
  const dpr = window.devicePixelRatio || 1;
  viewportWidth = window.innerWidth;
  viewportHeight = window.innerHeight;

  canvas.width = Math.floor(viewportWidth * dpr);
  canvas.height = Math.floor(viewportHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  buildLavaTubeBackground();

  if (!state.running) {
    state.player.x = viewportWidth / 2;
    state.player.y = viewportHeight / 2;
  }
}

window.addEventListener("resize", resize);
resize();

function showToast(text) {
  state.toastText = text;
  state.toastTimer = 2.6;
}

function tryInteract() {
  const p = state.player;
  const w = viewportWidth;
  const h = viewportHeight;

  const crateX = envObjects.crate.rx * w;
  const crateY = envObjects.crate.ry * h;
  if (!envObjects.crate.looted && Math.hypot(p.x - crateX, p.y - crateY) < 58) {
    envObjects.crate.looted = true;
    state.battery = Math.min(100, state.battery + 60);
    state.flashlightOn = true;
    showToast("BATTERY CELL RECOVERED (+60%)");
    return;
  }

  const beaconX = envObjects.beacon.rx * w;
  const beaconY = envObjects.beacon.ry * h;
  if (!envObjects.beacon.calibrated && Math.hypot(p.x - beaconX, p.y - beaconY) < 56) {
    envObjects.beacon.calibrated = true;
    showToast("PYROMETER BEACON CALIBRATED");
    objectiveBanner.textContent = "OBJECTIVE: Match all 4 filament colors on the pyrometer panel";
    return;
  }

  if (state.level === 2) {
    for (const kiln of envObjects.kilns) {
      const kx = kiln.rx * w;
      const ky = kiln.ry * h;
      if (!kiln.stabilized && Math.hypot(p.x - kx, p.y - ky) < 62) {
        kiln.stabilized = true;
        showToast(`${kiln.id} STABILIZED`);
        if (envObjects.kilns.every((k) => k.stabilized)) {
          state.level2Won = true;
          objectiveBanner.textContent = "LEVEL 2 COMPLETE — BOTH KILNS STABILIZED";
          showToast("ALL KILNS STABILIZED! VICTORY");
        }
        return;
      }
    }
  }
}

function resolveCircleCollision(px, py, pr, ox, oy, or) {
  const dx = px - ox;
  const dy = py - oy;
  const dist = Math.hypot(dx, dy);
  const minDist = pr + or;
  if (dist > 0 && dist < minDist) {
    const push = minDist - dist;
    return {
      x: px + (dx / dist) * push,
      y: py + (dy / dist) * push,
    };
  }
  return { x: px, y: py };
}

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
    e.preventDefault();
  }
  keys.add(key);

  if (key === "f" && state.running) {
    state.flashlightOn = !state.flashlightOn;
  }
  if (key === "e" && state.running) {
    tryInteract();
  }
  if (key === "p" && state.running) {
    const collapsed = pyrometerPanel.classList.toggle("collapsed");
    panelToggle.textContent = collapsed ? "+" : "−";
  }
  if (key === "r" && state.running) {
    state.spotlight.autoRotate = !state.spotlight.autoRotate;
    showToast(state.spotlight.autoRotate ? "SPOTLIGHT: AUTO ROTATE" : "SPOTLIGHT: MANUAL AIM");
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.key.toLowerCase());
});

window.addEventListener("blur", () => {
  keys.clear();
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
  objectiveBanner.classList.remove("hidden");
  pyrometerPanel.classList.remove("hidden");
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
    p.isMoving = true;
    p.walkPhase += dt * 11;
  } else {
    p.isMoving = false;
  }

  p.x = Math.max(margin + p.radius, Math.min(viewportWidth - margin - p.radius, p.x));
  p.y = Math.max(margin + p.radius, Math.min(viewportHeight - margin - p.radius, p.y));

  // Solid collisions with basalt boulders
  for (const rock of basaltRocks) {
    const resolved = resolveCircleCollision(
      p.x,
      p.y,
      p.radius,
      rock.rx * viewportWidth,
      rock.ry * viewportHeight,
      rock.r * 0.92
    );
    p.x = resolved.x;
    p.y = resolved.y;
  }

  // Solid collisions with basalt column clusters
  for (const cluster of basaltColumns) {
    const resolved = resolveCircleCollision(
      p.x,
      p.y,
      p.radius,
      cluster.rx * viewportWidth,
      cluster.ry * viewportHeight,
      26
    );
    p.x = resolved.x;
    p.y = resolved.y;
  }

  // Solid collision with supply crate
  const crateX = envObjects.crate.rx * viewportWidth;
  const crateY = envObjects.crate.ry * viewportHeight;
  const crateResolved = resolveCircleCollision(p.x, p.y, p.radius, crateX, crateY, 18);
  p.x = crateResolved.x;
  p.y = crateResolved.y;

  // Solid collision with beacon
  const beaconX = envObjects.beacon.rx * viewportWidth;
  const beaconY = envObjects.beacon.ry * viewportHeight;
  const beaconResolved = resolveCircleCollision(p.x, p.y, p.radius, beaconX, beaconY, 12);
  p.x = beaconResolved.x;
  p.y = beaconResolved.y;

  // Interaction prompt detection
  state.promptText = "";
  if (!envObjects.beacon.calibrated && Math.hypot(p.x - beaconX, p.y - beaconY) < 56) {
    envObjects.beacon.calibrated = true;
    showToast("PYROMETER BEACON CALIBRATED");
    objectiveBanner.textContent = "OBJECTIVE: Match all 4 filament colors on the pyrometer panel";
    return;
  }

  if (state.level === 2) {
    for (const kiln of envObjects.kilns) {
      const kx = kiln.rx * viewportWidth;
      const ky = kiln.ry * viewportHeight;
      if (!kiln.stabilized && Math.hypot(p.x - kx, p.y - ky) < 62) {
        state.promptText = `[E] STABILIZE ${kiln.id}`;
        break;
      }
    }
  }
  if (!state.promptText && !envObjects.crate.looted && Math.hypot(p.x - crateX, p.y - crateY) < 58) {
    state.promptText = "[E] OPEN CRATE";
  } else if (!state.promptText && !envObjects.beacon.calibrated && Math.hypot(p.x - beaconX, p.y - beaconY) < 56) {
    state.promptText = "[E] CALIBRATE BEACON";
  }

  if (state.toastTimer > 0) {
    state.toastTimer = Math.max(0, state.toastTimer - dt);
  }

  if (state.spotlight.autoRotate) {
    state.spotlight.angle = (state.spotlight.angle + state.spotlight.speed * dt) % (Math.PI * 2);
    p.angle = state.spotlight.angle;
  } else {
    p.angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    state.spotlight.angle = p.angle;
  }

  // Flashlight battery drain & horror-style flicker
  if (state.flashlightOn && state.battery > 0) {
    state.battery = Math.max(0, state.battery - dt * 2.2);
    if (state.battery === 0) state.flashlightOn = false;

    const flickerChance = state.battery < 30 ? 0.14 : 0.025;
    if (Math.random() < flickerChance) {
      state.flicker = 0.25 + Math.random() * 0.55;
    } else {
      state.flicker += (1 - state.flicker) * Math.min(1, dt * 12);
    }
  } else {
    state.flicker = 0;
  }

  // Ambient pyrometer reading rises near magma pools & from misaligned filaments
  let nearestHeat = 37;
  for (const pool of magmaPools) {
    const px = pool.rx * viewportWidth;
    const py = pool.ry * viewportHeight;
    const dist = Math.hypot(p.x - px, p.y - py);
    const heat = Math.max(0, 1 - dist / 260) * 140;
    nearestHeat = Math.max(nearestHeat, 37 + heat);
  }
  const unmatchedCount = filamentState.filter((f) => f.colorIdx !== f.targetIdx).length;
  const ventingActive = state.venting || keys.has("q");
  ventBtn.classList.toggle("active", ventingActive);

  state.temperature += (nearestHeat - state.temperature) * Math.min(1, dt * 4);
  state.temperature += unmatchedCount * 1.4 * dt;
  if (ventingActive) {
    state.temperature = Math.max(30, state.temperature - 36 * dt);
  }

  // Fragile core integrity regulation (safe below 95°C)
  if (state.temperature > 95) {
    state.coreIntegrity = Math.max(0, state.coreIntegrity - ((state.temperature - 95) * 0.45 + 6) * dt);
    if (state.coreIntegrity === 0) {
      state.coreIntegrity = 100;
      state.temperature = 42;
      randomizeTargets();
      showToast("CORE OVERHEATED! RESETTING PUZZLE");
    }
  } else {
    state.coreIntegrity = Math.min(100, state.coreIntegrity + 5 * dt);
  }

  // Rising embers
  for (const e of embers) {
    e.y -= e.speed * dt;
    e.x += Math.sin(state.elapsed * 1.4 + e.phase) * 0.008 * dt;
    if (e.y < -0.02) {
      e.y = 1.02;
      e.x = Math.random();
    }
  }

  const ventingA = state.ventingA || keys.has("1");
  const ventingB = state.ventingB || keys.has("2");
  ventABtn.classList.toggle("active", ventingA);
  ventBBtn.classList.toggle("active", ventingB);

  if (state.level === 2) {
    state.kilnATemp += (ventingA ? -34 : 3.2) * dt;
    state.kilnBTemp += (ventingB ? -34 : 4.1) * dt;
    state.kilnATemp = Math.max(30, Math.min(160, state.kilnATemp));
    state.kilnBTemp = Math.max(30, Math.min(160, state.kilnBTemp));
    if (state.kilnATemp > 95 || state.kilnBTemp > 95) {
      state.coreIntegrity = Math.max(0, state.coreIntegrity - 7 * dt);
    }
  } else {
    state.kilnATemp += (state.temperature - state.kilnATemp) * Math.min(1, dt * 2);
    state.kilnBTemp += (state.temperature + 4 - state.kilnBTemp) * Math.min(1, dt * 2);
  }
  kilnATempEl.textContent = `${Math.round(state.kilnATemp)}°C`;
  kilnBTempEl.textContent = `${Math.round(state.kilnBTemp)}°C`;

  batteryFill.style.width = `${state.battery.toFixed(1)}%`;
  coreFill.style.width = `${state.coreIntegrity.toFixed(1)}%`;
  coreFill.style.background =
    state.coreIntegrity < 35
      ? "linear-gradient(90deg, #e53935 0%, #ff7043 100%)"
      : state.temperature > 85
        ? "linear-gradient(90deg, #ff9800 0%, #ffd54f 100%)"
        : "linear-gradient(90deg, #26e6b8 0%, #6ff7d6 100%)";
  tempValue.textContent = `${Math.round(state.temperature)}°C`;

  // Update individual filament indicator tubes & readouts
  filamentState.forEach((f, idx) => {
    const btn = filamentButtons[idx];
    const glow = btn.querySelector(".glow");
    const tempEl = btn.querySelector(".f-temp");
    const wave = Math.sin(state.elapsed * 2.2 + idx * 1.3) * 4;
    const t = Math.max(20, state.temperature + f.offset + wave);
    const pct = Math.min(100, Math.max(18, ((t - 20) / 160) * 100));
    glow.style.height = `${pct.toFixed(1)}%`;
    tempEl.textContent = `${Math.round(t)}°C`;
  });
}

function drawCaveFloor() {
  ctx.drawImage(bgCanvas, 0, 0, viewportWidth, viewportHeight);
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
  const stride = p.isMoving ? Math.sin(p.walkPhase) * 4.5 : 0;
  const bob = p.isMoving ? Math.abs(Math.sin(p.walkPhase)) * 1.2 : 0;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);

  // Ground contact shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
  ctx.beginPath();
  ctx.ellipse(-2, 2, 16, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated boots / feet
  ctx.fillStyle = "#1d1714";
  ctx.beginPath();
  ctx.ellipse(stride, -7, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.ellipse(-stride, 7, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Explorer backpack with thermal canister
  ctx.fillStyle = "#3e3026";
  ctx.strokeStyle = "#1a130f";
  ctx.lineWidth = 1.5;
  ctx.fillRect(-15, -8, 9, 16);
  ctx.strokeRect(-15, -8, 9, 16);
  ctx.fillStyle = "#ff6e32";
  ctx.fillRect(-13, -4, 4, 8);

  // Shoulders / heat-resistant jacket
  ctx.fillStyle = "#5f5244";
  ctx.strokeStyle = "#1e1713";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(-1, 0, 9 + bob * 0.3, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Extended right arm holding the pyrometer / flashlight
  ctx.fillStyle = "#7a6856";
  ctx.fillRect(2, 5, 13, 5);
  ctx.fillStyle = "#2b2a29";
  ctx.fillRect(11, 4, 9, 6);
  ctx.fillStyle = state.flashlightOn && state.battery > 0 ? "#ffe0a3" : "#403832";
  ctx.fillRect(19, 5, 2.5, 4);

  // Left arm steadying
  ctx.fillStyle = "#6c5b4a";
  ctx.fillRect(2, -9, 9, 4.5);

  // Explorer helmet
  ctx.fillStyle = "#c8a96e";
  ctx.strokeStyle = "#3b2f1c";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Helmet ridge & glowing headlamp lens
  ctx.strokeStyle = "#e3c88d";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(5, 0);
  ctx.stroke();

  ctx.fillStyle = state.flashlightOn && state.battery > 0 ? "#fff1c2" : "#3a3530";
  ctx.beginPath();
  ctx.arc(7.5, 0, 2.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDarkness() {
  const p = state.player;
  ctx.save();
  // Near-total darkness outside the spotlight cone
  ctx.fillStyle = "rgba(3, 2, 3, 0.97)";
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  ctx.globalCompositeOperation = "destination-out";

  // Tight personal aura so the explorer remains dimly visible
  const aura = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, 48);
  aura.addColorStop(0, "rgba(0, 0, 0, 0.92)");
  aura.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 48, 0, Math.PI * 2);
  ctx.fill();

  // Faint glow from magma pools piercing the darkness
  for (const pool of magmaPools) {
    const x = pool.rx * viewportWidth;
    const y = pool.ry * viewportHeight;
    const r = Math.max(pool.rw * viewportWidth, pool.rh * viewportHeight) * 1.15;
    const magmaLight = ctx.createRadialGradient(x, y, 4, x, y, r);
    magmaLight.addColorStop(0, "rgba(0, 0, 0, 0.55)");
    magmaLight.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = magmaLight;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint glow from the bottom-right lava channel
  const channelLight = ctx.createRadialGradient(
    viewportWidth * 0.9,
    viewportHeight * 0.92,
    12,
    viewportWidth * 0.9,
    viewportHeight * 0.92,
    viewportWidth * 0.22
  );
  channelLight.addColorStop(0, "rgba(0, 0, 0, 0.6)");
  channelLight.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = channelLight;
  ctx.beginPath();
  ctx.arc(viewportWidth * 0.9, viewportHeight * 0.92, viewportWidth * 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Subtle thermal beacon pulse
  if (Math.sin(state.elapsed * 4.5) > 0.1) {
    const bx = envObjects.beacon.rx * viewportWidth;
    const by = envObjects.beacon.ry * viewportHeight;
    const beaconLight = ctx.createRadialGradient(bx, by, 2, bx, by, 44);
    beaconLight.addColorStop(0, "rgba(0, 0, 0, 0.65)");
    beaconLight.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = beaconLight;
    ctx.beginPath();
    ctx.arc(bx, by, 44, 0, Math.PI * 2);
    ctx.fill();
  }

  // Restricted visibility spotlight cone (follows controlled circular movement)
  if (state.flashlightOn && state.battery > 0 && state.flicker > 0.05) {
    const beamAngle = state.spotlight.angle;
    const range = 330 * (0.85 + state.flicker * 0.15);
    const spread = Math.PI / 7;
    const beam = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, range);
    beam.addColorStop(0, `rgba(0, 0, 0, ${state.flicker.toFixed(2)})`);
    beam.addColorStop(0.65, `rgba(0, 0, 0, ${(0.92 * state.flicker).toFixed(2)})`);
    beam.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.arc(p.x, p.y, range, beamAngle - spread, beamAngle + spread);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawHorrorAtmosphere() {
  const p = state.player;
  const w = viewportWidth;
  const h = viewportHeight;

  // Warm volumetric flashlight haze
  if (state.flashlightOn && state.battery > 0 && state.flicker > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const beamAngle = state.spotlight.angle;
    const range = 320;
    const spread = Math.PI / 6;
    const haze = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, range);
    haze.addColorStop(0, `rgba(255, 200, 130, ${(0.12 * state.flicker).toFixed(3)})`);
    haze.addColorStop(0.6, `rgba(255, 130, 60, ${(0.04 * state.flicker).toFixed(3)})`);
    haze.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = haze;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.arc(p.x, p.y, range, beamAngle - spread, beamAngle + spread);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Slow drifting cave fog/ash wisps
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const fx = ((state.elapsed * (10 + i * 4) + i * 320) % (w + 300)) - 150;
    const fy = h * (0.2 + i * 0.2) + Math.sin(state.elapsed * 0.4 + i) * 18;
    const fog = ctx.createRadialGradient(fx, fy, 10, fx, fy, 180);
    fog.addColorStop(0, "rgba(35, 20, 18, 0.22)");
    fog.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = fog;
    ctx.beginPath();
    ctx.arc(fx, fy, 180, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Crimson heat-danger pulse when temperature climbs near magma
  if (state.temperature > 70) {
    const danger = Math.min(1, (state.temperature - 70) / 100);
    const pulse = 0.7 + Math.sin(state.elapsed * 6) * 0.3;
    ctx.save();
    const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.62);
    edge.addColorStop(0, "rgba(0, 0, 0, 0)");
    edge.addColorStop(1, `rgba(180, 28, 6, ${(danger * 0.32 * pulse).toFixed(3)})`);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Subtle film grain specks
  ctx.fillStyle = "rgba(255, 230, 210, 0.035)";
  for (let i = 0; i < 45; i++) {
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}

function drawLavaChannel() {
  const w = viewportWidth;
  const h = viewportHeight;
  const pulse = 0.88 + Math.sin(state.elapsed * 2.1) * 0.12;

  ctx.save();
  // Glowing molten river curving along the bottom-right edge
  ctx.beginPath();
  ctx.moveTo(w * 0.62, h);
  ctx.quadraticCurveTo(w * 0.78, h * 0.82, w, h * 0.72);
  ctx.lineTo(w, h);
  ctx.closePath();

  const riverGrad = ctx.createLinearGradient(w * 0.65, h, w, h * 0.75);
  riverGrad.addColorStop(0, `rgba(140, 26, 6, ${0.95 * pulse})`);
  riverGrad.addColorStop(0.5, `rgba(255, 92, 20, ${0.98 * pulse})`);
  riverGrad.addColorStop(1, `rgba(255, 210, 80, ${0.95 * pulse})`);
  ctx.fillStyle = riverGrad;
  ctx.fill();

  // Animated bright lava current streaks
  ctx.strokeStyle = `rgba(255, 235, 130, ${0.45 * pulse})`;
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 32]);
  ctx.lineDashOffset = -state.elapsed * 26;
  ctx.beginPath();
  ctx.moveTo(w * 0.68, h * 0.98);
  ctx.quadraticCurveTo(w * 0.82, h * 0.86, w * 0.99, h * 0.78);
  ctx.stroke();
  ctx.restore();
}

function drawBasaltFormations() {
  const w = viewportWidth;
  const h = viewportHeight;

  for (const cluster of basaltColumns) {
    const baseX = cluster.rx * w;
    const baseY = cluster.ry * h;
    for (let i = 0; i < cluster.count; i++) {
      const ox = (i - cluster.count / 2) * 14;
      const oy = (i % 2) * 8;
      const x = baseX + ox;
      const y = baseY + oy;
      const colW = 14;
      const colH = 26 + (i % 3) * 12;

      // Column body
      ctx.fillStyle = "#140e0d";
      ctx.strokeStyle = "#33221c";
      ctx.lineWidth = 1.5;
      ctx.fillRect(x - colW / 2, y - colH, colW, colH);
      ctx.strokeRect(x - colW / 2, y - colH, colW, colH);

      // Hexagonal top cap
      ctx.fillStyle = "#261b18";
      ctx.beginPath();
      ctx.moveTo(x - colW / 2, y - colH);
      ctx.lineTo(x, y - colH - 6);
      ctx.lineTo(x + colW / 2, y - colH);
      ctx.lineTo(x, y - colH + 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

function drawEnvironmentalObjects() {
  const w = viewportWidth;
  const h = viewportHeight;

  // Abandoned supply crate
  const cx = envObjects.crate.rx * w;
  const cy = envObjects.crate.ry * h;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.18);
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fillRect(-13, -9, 32, 24);
  ctx.fillStyle = "#3a2618";
  ctx.strokeStyle = "#1c110b";
  ctx.lineWidth = 2;
  ctx.fillRect(-16, -12, 32, 24);
  ctx.strokeRect(-16, -12, 32, 24);
  ctx.strokeStyle = "#5c4028";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.lineTo(16, 0);
  ctx.moveTo(0, -12);
  ctx.lineTo(0, 12);
  ctx.stroke();
  ctx.restore();

  // Thermal pyrometer beacon
  const bx = envObjects.beacon.rx * w;
  const by = envObjects.beacon.ry * h;
  const blink = envObjects.beacon.calibrated || Math.sin(state.elapsed * 4.5) > 0.1;
  ctx.save();
  ctx.fillStyle = "#2a2624";
  ctx.strokeStyle = "#141110";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(bx, by, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = envObjects.beacon.calibrated ? "#4de8b0" : blink ? "#ffb74d" : "#5a2a12";
  ctx.beginPath();
  ctx.arc(bx, by, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Animated basalt vents with periodic crusting effects
  for (let vi = 0; vi < envObjects.vents.length; vi++) {
    const vent = envObjects.vents[vi];
    const vx = vent.rx * w;
    const vy = vent.ry * h;

    // 4.5s repeating cycle offset per vent
    const cycle = (state.elapsed + vi * 2.1) % 4.5;
    const building = cycle > 1.8 && cycle <= 2.6;
    const erupting = cycle > 2.6;
    const burstT = erupting ? (cycle - 2.6) / 1.9 : 0; // 0 -> 1 over burst & cooling phase

    // Subtle tremor during pressure build-up
    const jx = building ? Math.sin(state.elapsed * 42) * 1.4 : 0;
    const jy = building ? Math.cos(state.elapsed * 38) * 1.0 : 0;

    // Outer cooled basalt mound
    ctx.fillStyle = "#120c0b";
    ctx.strokeStyle = "#3a251d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(vx + jx, vy + jy, 19, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner vent throat (glows hot before/during eruption)
    const heatAlpha = building
      ? (cycle - 1.8) / 0.8
      : erupting
        ? Math.max(0.15, 1 - burstT * 1.1)
        : 0.15;
    const throatGrad = ctx.createRadialGradient(vx + jx, vy + jy, 1, vx + jx, vy + jy, 13);
    throatGrad.addColorStop(0, `rgba(255, 200, 90, ${heatAlpha.toFixed(2)})`);
    throatGrad.addColorStop(0.55, `rgba(255, 76, 20, ${(heatAlpha * 0.85).toFixed(2)})`);
    throatGrad.addColorStop(1, "#0b0808");
    ctx.fillStyle = throatGrad;
    ctx.beginPath();
    ctx.ellipse(vx + jx, vy + jy, 12, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Periodic expanding crusting ring & cooling basalt shards
    if (erupting) {
      const ringR = 14 + burstT * 30;
      const cool = Math.min(1, burstT * 1.4); // transitions from molten orange to dark basalt crust
      const rCol = Math.round(255 - cool * 215);
      const gCol = Math.round(115 - cool * 88);
      const bCol = Math.round(30 - cool * 10);
      const ringAlpha = Math.max(0, 1 - burstT);

      ctx.save();
      ctx.strokeStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${(ringAlpha * 0.9).toFixed(2)})`;
      ctx.lineWidth = 3 - burstT * 1.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.ellipse(vx, vy, ringR, ringR * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Flying/settling crust flakes
      ctx.setLineDash([]);
      const shards = 6;
      for (let s = 0; s < shards; s++) {
        const a = (s / shards) * Math.PI * 2 + vi * 0.7;
        const dist = 12 + burstT * (22 + (s % 2) * 10);
        const sx = vx + Math.cos(a) * dist;
        const sy = vy + Math.sin(a) * dist * 0.68 - Math.sin(burstT * Math.PI) * 10;
        ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${(ringAlpha * 0.95).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2 + (s % 2) * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Soft rising steam/ash puffs
    const puffPhase = (state.elapsed * 0.65 + vent.rx * 3) % 1;
    const puffAlpha = (1 - puffPhase) * (erupting ? 0.28 : 0.14);
    ctx.fillStyle = `rgba(185, 168, 156, ${puffAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(
      vx + Math.sin(state.elapsed + vent.ry * 8) * 6,
      vy - puffPhase * (erupting ? 46 : 30),
      8 + puffPhase * (erupting ? 20 : 14),
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

function drawInteractionUI() {
  if (state.promptText) {
    const p = state.player;
    ctx.save();
    ctx.font = '12px "Courier New", Courier, monospace';
    ctx.textAlign = "center";
    const tw = ctx.measureText(state.promptText).width + 18;
    ctx.fillStyle = "rgba(12, 8, 7, 0.85)";
    ctx.strokeStyle = "rgba(255, 110, 50, 0.7)";
    ctx.lineWidth = 1;
    ctx.fillRect(p.x - tw / 2, p.y - 46, tw, 22);
    ctx.strokeRect(p.x - tw / 2, p.y - 46, tw, 22);
    ctx.fillStyle = "#ffe5cc";
    ctx.fillText(state.promptText, p.x, p.y - 31);
    ctx.restore();
  }

  if (state.toastTimer > 0 && state.toastText) {
    const alpha = Math.min(1, state.toastTimer * 1.4);
    ctx.save();
    ctx.font = '13px "Courier New", Courier, monospace';
    ctx.textAlign = "center";
    const tw = ctx.measureText(state.toastText).width + 26;
    const tx = viewportWidth / 2;
    const ty = 74;
    ctx.fillStyle = `rgba(14, 9, 8, ${(0.88 * alpha).toFixed(2)})`;
    ctx.strokeStyle = `rgba(255, 110, 50, ${(0.65 * alpha).toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.fillRect(tx - tw / 2, ty - 18, tw, 28);
    ctx.strokeRect(tx - tw / 2, ty - 18, tw, 28);
    ctx.fillStyle = `rgba(255, 226, 190, ${alpha.toFixed(2)})`;
    ctx.fillText(state.toastText, tx, ty + 1);
    ctx.restore();
  }
}

function startLevel2() {
  if (state.level === 2) return;
  state.level = 2;
  state.player.x = viewportWidth * 0.14;
  state.player.y = viewportHeight * 0.5;
  state.temperature = 45;
  state.coreIntegrity = 100;
  levelLabel.textContent = "LEVEL 2";
  zoneName.textContent = "SPLIT LANES";
  objectiveBanner.textContent = "OBJECTIVE: Stabilize KILN A (upper) and KILN B (lower) with [E]";
  showToast("LEVEL 2: SPLIT VOLCANIC LANES");
}

function drawLevel2SplitLanes() {
  if (state.level !== 2) return;
  const w = viewportWidth;
  const h = viewportHeight;

  // Central basalt & magma divider creating upper and lower volcanic lanes
  const divX = w * 0.28;
  const divW = w * 0.62;
  const divY = h * 0.5 - 18;
  const divH = 36;

  ctx.save();
  ctx.fillStyle = "#120a09";
  ctx.strokeStyle = "#ff5722";
  ctx.lineWidth = 2;
  ctx.fillRect(divX, divY, divW, divH);
  ctx.strokeRect(divX, divY, divW, divH);

  // Glowing molten seam along the divider
  const pulse = 0.7 + Math.sin(state.elapsed * 3) * 0.3;
  ctx.strokeStyle = `rgba(255, 160, 50, ${pulse.toFixed(2)})`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(divX + 12, h * 0.5);
  ctx.lineTo(divX + divW - 12, h * 0.5);
  ctx.stroke();

  // Two separate kiln targets (upper and lower lanes)
  for (const kiln of envObjects.kilns) {
    const kx = kiln.rx * w;
    const ky = kiln.ry * h;
    const glowColor = kiln.stabilized ? "#26e6b8" : "#ff6e32";

    ctx.fillStyle = "#1c1311";
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(kx, ky, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = glowColor;
    ctx.beginPath();
    ctx.arc(kx, ky, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '11px "Courier New", Courier, monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffe5cc";
    ctx.fillText(kiln.stabilized ? `${kiln.id} OK` : kiln.id, kx, ky - 29);
  }
  ctx.restore();
}

function render() {
  drawCaveFloor();
  drawLavaChannel();
  drawMagmaPools();
  drawBasaltFormations();
  drawEnvironmentalObjects();
  drawLevel2SplitLanes();
  drawPlayer();
  drawDarkness();
  drawHorrorAtmosphere();
  drawEmbers();
  drawInteractionUI();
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
