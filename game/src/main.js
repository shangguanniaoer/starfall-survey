// Starfall Survey — a small canvas space-exploration game.
// Plain ES module, no imports, no network, no external assets.
// Everything (star map, planets, flavour text) is generated in this file.

// ---------------------------------------------------------------------------
// Canvas + URL parameters
// ---------------------------------------------------------------------------
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const VIEW_W = canvas.width;   // 1280
const VIEW_H = canvas.height;  // 800

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get("seed") ?? "7", 10);
const SEED = Number.isFinite(seedParam) ? seedParam : 7;
const SHOT = params.get("shot"); // null | "title" | "map" | "survey"

// ---------------------------------------------------------------------------
// Deterministic RNG (mulberry32) so a seed always builds the same galaxy.
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(SEED * 100003 + 17);
const rand = (lo, hi) => lo + rng() * (hi - lo);
const randInt = (lo, hi) => Math.floor(rand(lo, hi + 1));
const pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

// ---------------------------------------------------------------------------
// World layout
// ---------------------------------------------------------------------------
const WORLD_W = 6400;
const WORLD_H = 4200;
const SYSTEM_COUNT = 14;
const WIN_DISCOVERIES = 10;

const SYSTEM_NAMES = [
  "Vesper Gate", "Kestrel Deep", "Aurora Verge", "Talon Reach",
  "Mistral Hollow", "Cinder Drift", "Opal Expanse", "Rook's Landing",
  "Sable Current", "Threnody Belt", "Gossamer Shoal", "Emberline",
  "Quiet Meridian", "Starfall Prime",
];

const SUN_COLORS = [
  ["#fff6d8", "#ffd76e", "#ff9d3c"],
  ["#e8f4ff", "#a8ccff", "#5f8dff"],
  ["#ffe9e0", "#ffb08a", "#ff6b4a"],
  ["#f4ffe8", "#c8f79a", "#7ed957"],
  ["#fdf0ff", "#e3a8ff", "#a45cff"],
];

const PLANET_PALETTES = [
  ["#7ec8e3", "#3d7ea6", "#26506e"],   // ocean
  ["#e8b06a", "#b06f35", "#6e3f1d"],   // desert
  ["#9fe08a", "#4f9e4d", "#2c5e2e"],   // jungle
  ["#d8d8e8", "#9090b8", "#565678"],   // ice
  ["#e88a7a", "#b04a3a", "#66241c"],   // ember
  ["#c9a8e8", "#7d55b8", "#452a70"],   // violet
  ["#8ae0c8", "#3d9e86", "#1f5e50"],   // teal
  ["#e8d88a", "#b8a03d", "#6e5c1d"],   // savanna
];

const DISCOVERY_KINDS = [
  { kind: "ruin",     label: "Sunken Ruin",    credits: 140, text: "Flooded arches of a drowned city; the survey drone maps three intact vaults." },
  { kind: "life",     label: "Life Signs",     credits: 180, text: "Chlorophyll shimmer in the clouds — something down there is photosynthetic and curious." },
  { kind: "minerals", label: "Rich Minerals",  credits: 120, text: "Veins of starmetal ore run shallow. Claim beacon planted and registered." },
  { kind: "derelict", label: "Derelict Ship",  credits: 160, text: "A silent freighter, holds still sealed. Salvage rights logged to the Survey." },
  { kind: "signal",   label: "Strange Signal", credits: 200, text: "A repeating prime-number pulse from beneath the ice. It paused when we answered." },
  { kind: "ice",      label: "Ice Crystals",   credits: 90,  text: "Cathedral-sized cryo-crystals, pure enough to refine into coolant and coin." },
  { kind: "probe",    label: "Ancient Probe",  credits: 170, text: "A pre-Fall probe still patiently photographing the same mountain. Data core recovered." },
  { kind: "garden",   label: "Garden World",   credits: 220, text: "Breathable air, sweet rain, orchards no one planted. Flagged as a protected reserve." },
];

// Build the star systems. Each system: a sun, 1-3 planets on fixed offsets,
// an optional hazard, and (for two of them) a supply station.
function buildGalaxy() {
  const systems = [];
  const margin = 420;
  let guard = 0;
  while (systems.length < SYSTEM_COUNT && guard < 4000) {
    guard++;
    const x = rand(margin, WORLD_W - margin);
    const y = rand(margin, WORLD_H - margin);
    if (systems.some((s) => dist(x, y, s.x, s.y) < 780)) continue;
    const idx = systems.length;
    const sun = pick(SUN_COLORS);
    const planetCount = randInt(1, 3);
    const planets = [];
    for (let i = 0; i < planetCount; i++) {
      const angle = rand(0, Math.PI * 2);
      const orbit = rand(120, 300);
      const palette = pick(PLANET_PALETTES);
      const craters = [];
      const craterCount = randInt(2, 6);
      for (let c = 0; c < craterCount; c++) {
        craters.push({
          a: rand(0, Math.PI * 2),
          d: rand(0.15, 0.72),
          r: rand(0.08, 0.2),
        });
      }
      planets.push({
        x: x + Math.cos(angle) * orbit,
        y: y + Math.sin(angle) * orbit,
        radius: rand(20, 44),
        palette,
        bands: randInt(3, 6),
        hasRing: rng() < 0.34,
        ringTilt: rand(-0.5, 0.5),
        craters,
        phase: rand(0, Math.PI * 2),
        scanned: false,
        discovery: null,
        name: SYSTEM_NAMES[idx] + " " + ["I", "II", "III"][i],
      });
    }
    // Roughly a third of the outer systems are hazardous.
    let hazard = null;
    const roll = rng();
    if (idx > 1 && roll < 0.22) hazard = "radiation";
    else if (idx > 1 && roll < 0.4) hazard = "asteroids";
    systems.push({
      index: idx,
      name: SYSTEM_NAMES[idx],
      x, y,
      sun,
      sunRadius: rand(26, 40),
      planets,
      hazard,
      station: false,
    });
  }
  // Stations: the home system plus whichever system lies farthest from it.
  systems[0].station = true;
  let farIdx = 0;
  let farD = -1;
  systems.forEach((s, i) => {
    const d = dist(systems[0].x, systems[0].y, s.x, s.y);
    if (d > farD) { farD = d; farIdx = i; }
  });
  systems[farIdx].station = true;
  systems[farIdx].hazard = null;
  return systems;
}

const systems = buildGalaxy();
const stationSystems = systems.filter((s) => s.station);

// Decorative background: three parallax star layers + soft nebula blobs.
function buildBackdrop() {
  const layers = [];
  const counts = [260, 180, 110];
  const depths = [0.25, 0.5, 0.8];
  for (let l = 0; l < 3; l++) {
    const stars = [];
    for (let i = 0; i < counts[l]; i++) {
      stars.push({
        x: rng() * WORLD_W,
        y: rng() * WORLD_H,
        r: rand(0.6, l === 2 ? 2.2 : 1.5),
        tw: rand(0, Math.PI * 2),
        depth: depths[l],
      });
    }
    layers.push(stars);
  }
  const nebulaColors = [
    "rgba(88, 60, 180,", "rgba(30, 110, 160,", "rgba(170, 60, 120,",
    "rgba(40, 150, 130,", "rgba(200, 120, 50,",
  ];
  const nebulas = [];
  for (let i = 0; i < 16; i++) {
    nebulas.push({
      x: rng() * WORLD_W,
      y: rng() * WORLD_H,
      r: rand(260, 620),
      color: pick(nebulaColors),
      alpha: rand(0.05, 0.13),
    });
  }
  return { layers, nebulas };
}
const backdrop = buildBackdrop();

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
const SCAN_RANGE = 120;
const SCAN_TIME = 1.6;
const DOCK_RANGE = 110;
const HAZARD_RADIUS = 330;

const state = {
  mode: "title", // title | play | won | lost
  time: 0,
  ship: null,
  camera: { x: 0, y: 0 },
  fuel: 100, fuelMax: 100,
  hull: 100, hullMax: 100,
  credits: 60,
  discoveries: 0,
  waypoint: null,       // a system object or null
  autopilot: false,
  scan: null,           // { planet, t } while a scan is running
  scanPulse: 0,         // expanding ring animation timer after a scan
  docked: null,         // station system while in dock range
  hazardWarn: false,
  thrusting: false,
  boosting: false,
  endReason: "",
  log: [],
  particles: [],
};

function logLine(text) {
  state.log.unshift(text);
  if (state.log.length > 40) state.log.pop();
}

function resetGame() {
  const home = systems[0];
  state.ship = {
    x: home.x + 150,
    y: home.y + 90,
    vx: 0, vy: 0,
    angle: -0.6,
  };
  state.fuel = state.fuelMax;
  state.hull = state.hullMax;
  state.credits = 60;
  state.discoveries = 0;
  state.waypoint = null;
  state.autopilot = false;
  state.scan = null;
  state.scanPulse = 0;
  state.docked = null;
  state.hazardWarn = false;
  state.endReason = "";
  state.log = [];
  state.particles = [];
  systems.forEach((s) => s.planets.forEach((p) => {
    p.scanned = false;
    p.discovery = null;
  }));
  logLine("Survey charter granted. Chart " + WIN_DISCOVERIES + " discoveries to complete the Starfall Survey.");
  logLine("Departed " + home.name + " station with a full tank and a hopeful crew.");
  state.camera.x = clamp(state.ship.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  state.camera.y = clamp(state.ship.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
}

// ---------------------------------------------------------------------------
// Screenshot scenes (?shot=map / ?shot=survey): stage a believable mid-game
// moment — some planets already scanned, resources partly spent, a waypoint
// set, and a log with several entries — then hold it without needing input.
// ---------------------------------------------------------------------------
function stageShotScene(kind) {
  resetGame();
  state.mode = "play";
  // Mark a spread of planets as already surveyed, in a fixed order.
  const flat = [];
  systems.forEach((s) => s.planets.forEach((p) => flat.push({ s, p })));
  const foundCount = kind === "survey" ? 7 : 6;
  const chosen = [];
  for (let i = 0; i < foundCount; i++) {
    const entry = flat[(i * 3 + 1) % flat.length];
    if (entry.p.scanned) continue;
    entry.p.scanned = true;
    entry.p.discovery = DISCOVERY_KINDS[i % DISCOVERY_KINDS.length];
    chosen.push(entry);
  }
  state.discoveries = chosen.length;
  state.credits = 60 + chosen.reduce((sum, e) => sum + e.p.discovery.credits, 0) - 145;
  state.fuel = kind === "survey" ? 57 : 64;
  state.hull = kind === "survey" ? 82 : 74;
  state.log = [];
  logLine("Departed " + systems[0].name + " station with a full tank and a hopeful crew.");
  chosen.forEach(({ s, p }) => {
    logLine(p.name + " (" + s.name + "): " + p.discovery.label + " — +" + p.discovery.credits + " cr.");
  });
  logLine("Docked for patchwork and topped the tanks before pushing rimward.");
  // Park the ship somewhere photogenic: beside an unscanned planet.
  const target = flat.find((e) => !e.p.scanned && e.s.index > 2) || flat[flat.length - 1];
  state.ship.x = target.p.x - target.p.radius - 55;
  state.ship.y = target.p.y + 26;
  state.ship.angle = Math.atan2(target.p.y - state.ship.y, target.p.x - state.ship.x);
  state.camera.x = clamp(state.ship.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  state.camera.y = clamp(state.ship.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  // A waypoint on a distant, unvisited system.
  const wp = systems.reduce((best, s) => {
    const d = dist(state.ship.x, state.ship.y, s.x, s.y);
    const bd = best ? dist(state.ship.x, state.ship.y, best.x, best.y) : -1;
    return d > bd && d < 2600 ? s : best;
  }, null) || systems[systems.length - 1];
  state.waypoint = wp;
  if (kind === "survey") {
    // Freeze mid-scan: ring half-swept around the neighbouring planet.
    state.scan = { planet: target.p, t: SCAN_TIME * 0.55 };
    logLine("Scanning " + target.p.name + " — holding pattern, sensors hot.");
  } else {
    state.autopilot = true;
    logLine("Waypoint set: " + wp.name + ". Autopilot engaged.");
  }
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const keys = new Set();
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (state.mode === "title" && (e.code === "Enter" || e.code === "Space")) {
    state.mode = "play";
  }
  if ((state.mode === "won" || state.mode === "lost") && e.code === "KeyR") {
    resetGame();
    state.mode = "play";
  }
  if (state.mode === "play" && e.code === "KeyF") {
    if (state.waypoint) {
      state.autopilot = !state.autopilot;
      logLine(state.autopilot ? "Autopilot engaged — course locked to waypoint." : "Autopilot disengaged. Manual control.");
    }
  }
  if (state.mode === "play" && e.code === "KeyE") tryStartScan();
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());

canvas.addEventListener("click", (e) => {
  if (state.mode === "title") { state.mode = "play"; return; }
  if (state.mode !== "play") return;
  const rect = canvas.getBoundingClientRect();
  const sx = (e.clientX - rect.left) * (VIEW_W / rect.width);
  const sy = (e.clientY - rect.top) * (VIEW_H / rect.height);
  const wx = sx + state.camera.x;
  const wy = sy + state.camera.y;
  let best = null;
  let bestD = 190;
  systems.forEach((s) => {
    const d = dist(wx, wy, s.x, s.y);
    if (d < bestD) { bestD = d; best = s; }
  });
  if (best) {
    state.waypoint = best;
    logLine("Waypoint set: " + best.name + ". Press F to engage autopilot.");
  }
});

function nearestPlanet(maxRange) {
  let best = null;
  let bestD = maxRange;
  systems.forEach((s) => s.planets.forEach((p) => {
    const d = dist(state.ship.x, state.ship.y, p.x, p.y) - p.radius;
    if (d < bestD) { bestD = d; best = p; }
  }));
  return best;
}

function tryStartScan() {
  if (state.scan) return;
  const p = nearestPlanet(SCAN_RANGE);
  if (!p) { logLine("No planet within scan range."); return; }
  if (p.scanned) { logLine(p.name + " is already charted."); return; }
  state.scan = { planet: p, t: 0 };
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------
function completeScan(planet) {
  const kind = DISCOVERY_KINDS[Math.floor(rng() * DISCOVERY_KINDS.length) % DISCOVERY_KINDS.length];
  planet.scanned = true;
  planet.discovery = kind;
  state.discoveries++;
  state.credits += kind.credits;
  state.scanPulse = 1;
  logLine(planet.name + ": " + kind.label + " — " + kind.text + " (+" + kind.credits + " cr)");
  for (let i = 0; i < 22; i++) {
    const a = rng() * Math.PI * 2;
    const sp = rand(30, 130);
    state.particles.push({
      x: planet.x, y: planet.y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: rand(0.4, 0.9), maxLife: 0.9,
      color: "#ffe9a3",
    });
  }
  if (state.discoveries >= WIN_DISCOVERIES) {
    state.mode = "won";
    logLine("Survey complete. The Admiralty sends its regards — and a bonus.");
  }
}

function nearestStationDistance() {
  let d = Infinity;
  stationSystems.forEach((s) => { d = Math.min(d, dist(state.ship.x, state.ship.y, s.x, s.y)); });
  return d;
}

function update(dt) {
  state.time += dt;
  const ship = state.ship;
  if (!ship) return;

  // --- flight -------------------------------------------------------------
  let ax = 0;
  let ay = 0;
  state.thrusting = false;
  if (state.mode === "play" && SHOT === null) {
    let ix = 0;
    let iy = 0;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) ix -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) ix += 1;
    if (keys.has("KeyW") || keys.has("ArrowUp")) iy -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) iy += 1;
    const boosting = keys.has("ShiftLeft") || keys.has("ShiftRight");
    if ((ix !== 0 || iy !== 0) && state.fuel > 0) {
      const len = Math.hypot(ix, iy);
      const power = boosting ? 340 : 190;
      ax = (ix / len) * power;
      ay = (iy / len) * power;
      state.thrusting = true;
      state.boosting = boosting;
      state.fuel = Math.max(0, state.fuel - dt * (boosting ? 2.6 : 1.1));
      ship.angle = Math.atan2(iy, ix);
    } else if (state.autopilot && state.waypoint && state.fuel > 0) {
      const dx = state.waypoint.x - ship.x;
      const dy = state.waypoint.y - ship.y;
      const d = Math.hypot(dx, dy);
      if (d > 130) {
        ax = (dx / d) * 210;
        ay = (dy / d) * 210;
        state.thrusting = true;
        state.boosting = d > 700;
        state.fuel = Math.max(0, state.fuel - dt * 1.3);
        ship.angle = Math.atan2(dy, dx);
      } else {
        state.autopilot = false;
        logLine("Autopilot: arrived at " + state.waypoint.name + ".");
      }
    }
    // Distance itself is thirsty work: long coasts still sip reaction mass.
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 40) state.fuel = Math.max(0, state.fuel - dt * speed * 0.0016);
  }
  ship.vx += ax * dt;
  ship.vy += ay * dt;
  ship.vx *= Math.pow(0.35, dt); // gentle drag keeps handling friendly
  ship.vy *= Math.pow(0.35, dt);
  const spd = Math.hypot(ship.vx, ship.vy);
  const MAX_SPEED = 430;
  if (spd > MAX_SPEED) {
    ship.vx = (ship.vx / spd) * MAX_SPEED;
    ship.vy = (ship.vy / spd) * MAX_SPEED;
  }
  ship.x = clamp(ship.x + ship.vx * dt, 30, WORLD_W - 30);
  ship.y = clamp(ship.y + ship.vy * dt, 30, WORLD_H - 30);

  // Engine exhaust particles.
  if (state.thrusting && state.mode === "play") {
    const back = ship.angle + Math.PI;
    state.particles.push({
      x: ship.x + Math.cos(back) * 14,
      y: ship.y + Math.sin(back) * 14,
      vx: Math.cos(back) * rand(60, 120) + rand(-16, 16),
      vy: Math.sin(back) * rand(60, 120) + rand(-16, 16),
      life: rand(0.25, 0.5), maxLife: 0.5,
      color: state.boosting ? "#7ad0ff" : "#ffb066",
    });
  }
  state.particles = state.particles.filter((pt) => {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    return pt.life > 0;
  });
  if (state.scanPulse > 0) state.scanPulse = Math.max(0, state.scanPulse - dt * 0.8);

  // --- camera ---------------------------------------------------------------
  const tx = clamp(ship.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  const ty = clamp(ship.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  const ease = SHOT ? 1 : 1 - Math.pow(0.0015, dt);
  state.camera.x += (tx - state.camera.x) * ease;
  state.camera.y += (ty - state.camera.y) * ease;

  if (state.mode !== "play" || SHOT !== null) return;

  // --- hazards --------------------------------------------------------------
  state.hazardWarn = false;
  systems.forEach((s) => {
    if (!s.hazard) return;
    if (dist(ship.x, ship.y, s.x, s.y) < HAZARD_RADIUS) {
      state.hazardWarn = true;
      const rate = s.hazard === "radiation" ? 3.4 : 2.4;
      state.hull = Math.max(0, state.hull - rate * dt);
      if (s.hazard === "asteroids" && rng() < dt * 2.2) {
        state.particles.push({
          x: ship.x + rand(-18, 18), y: ship.y + rand(-18, 18),
          vx: rand(-50, 50), vy: rand(-50, 50),
          life: 0.4, maxLife: 0.4, color: "#ffd2a3",
        });
      }
    }
  });

  // --- scanning ---------------------------------------------------------------
  if (state.scan) {
    const p = state.scan.planet;
    if (dist(ship.x, ship.y, p.x, p.y) - p.radius > SCAN_RANGE + 30) {
      logLine("Scan of " + p.name + " lost — drifted out of range.");
      state.scan = null;
    } else {
      state.scan.t += dt;
      if (state.scan.t >= SCAN_TIME) {
        completeScan(p);
        state.scan = null;
      }
    }
  }

  // --- stations: docking trades credits for fuel and hull ---------------------
  state.docked = null;
  stationSystems.forEach((s) => {
    if (dist(ship.x, ship.y, s.x, s.y) < DOCK_RANGE) state.docked = s;
  });
  if (state.docked) {
    const fuelRate = 26 * dt;   // units per second
    const hullRate = 15 * dt;
    if (state.fuel < state.fuelMax && state.credits >= 1) {
      const buy = Math.min(fuelRate, state.fuelMax - state.fuel, state.credits / 0.5);
      state.fuel += buy;
      state.credits -= buy * 0.5;
    }
    if (state.hull < state.hullMax && state.credits >= 1) {
      const fix = Math.min(hullRate, state.hullMax - state.hull, state.credits / 1.2);
      state.hull += fix;
      state.credits -= fix * 1.2;
    }
    state.credits = Math.max(0, Math.round(state.credits * 10) / 10);
  }

  // --- endings ------------------------------------------------------------------
  if (state.hull <= 0) {
    state.mode = "lost";
    state.endReason = "The hull gave way under the strain. The Survey logs your course with honours.";
  } else if (state.fuel <= 0 && spd < 12 && nearestStationDistance() > DOCK_RANGE + 60) {
    state.mode = "lost";
    state.endReason = "Tanks dry and no station in reach, the ship drifts silent between the stars.";
  }
}

// ---------------------------------------------------------------------------
// Drawing helpers
// ---------------------------------------------------------------------------
function roundRectPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
function panel(x, y, w, h, alpha) {
  roundRectPath(x, y, w, h, 12);
  ctx.fillStyle = "rgba(8, 14, 30, " + alpha + ")";
  ctx.fill();
  ctx.strokeStyle = "rgba(130, 180, 255, 0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
}
function onScreen(x, y, pad) {
  return x > state.camera.x - pad && x < state.camera.x + VIEW_W + pad &&
         y > state.camera.y - pad && y < state.camera.y + VIEW_H + pad;
}

// ---------------------------------------------------------------------------
// World rendering
// ---------------------------------------------------------------------------
function drawBackground() {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#060a1c");
  grad.addColorStop(0.55, "#0a1030");
  grad.addColorStop(1, "#05060f");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Nebula glows drift with the world so they anchor the map.
  backdrop.nebulas.forEach((n) => {
    const sx = n.x - state.camera.x * 0.85;
    const sy = n.y - state.camera.y * 0.85;
    if (sx < -n.r || sx > VIEW_W + n.r || sy < -n.r || sy > VIEW_H + n.r) return;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    g.addColorStop(0, n.color + n.alpha + ")");
    g.addColorStop(1, n.color + "0)");
    ctx.fillStyle = g;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  });

  // Parallax star layers: deeper layers lag the camera and twinkle.
  backdrop.layers.forEach((layer) => {
    layer.forEach((st) => {
      const sx = ((st.x - state.camera.x * st.depth) % VIEW_W + VIEW_W) % VIEW_W;
      const sy = ((st.y - state.camera.y * st.depth) % VIEW_H + VIEW_H) % VIEW_H;
      const tw = 0.55 + 0.45 * Math.sin(state.time * 1.7 + st.tw);
      ctx.globalAlpha = tw;
      ctx.fillStyle = "#dfe9ff";
      ctx.beginPath();
      ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  ctx.globalAlpha = 1;
}

function drawPlanet(p) {
  const sx = p.x - state.camera.x;
  const sy = p.y - state.camera.y;
  const r = p.radius;
  const [light, mid, dark] = p.palette;

  // Ring behind the planet (back half).
  if (p.hasRing) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(p.ringTilt);
    ctx.strokeStyle = "rgba(230, 225, 255, 0.4)";
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.65, r * 0.46, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Body with a soft day/night gradient.
  const g = ctx.createRadialGradient(sx - r * 0.45, sy - r * 0.45, r * 0.15, sx, sy, r * 1.05);
  g.addColorStop(0, light);
  g.addColorStop(0.55, mid);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();

  // Latitude bands, clipped to the disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = dark;
  for (let i = 0; i < p.bands; i++) {
    const by = sy - r + ((i + 0.5) / p.bands) * r * 2;
    ctx.fillRect(sx - r, by, r * 2, r * 0.16);
  }
  ctx.globalAlpha = 1;
  // Craters.
  p.craters.forEach((c) => {
    const cx = sx + Math.cos(c.a) * c.d * r;
    const cy = sy + Math.sin(c.a) * c.d * r * 0.92;
    ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
    ctx.beginPath();
    ctx.arc(cx, cy, c.r * r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, c.r * r, Math.PI * 1.05, Math.PI * 1.7);
    ctx.stroke();
  });
  // Terminator shadow for depth.
  const shade = ctx.createRadialGradient(sx - r * 0.5, sy - r * 0.5, r * 0.3, sx + r * 0.35, sy + r * 0.3, r * 1.5);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(2,4,16,0.5)");
  ctx.fillStyle = shade;
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  ctx.restore();

  // Ring front half.
  if (p.hasRing) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(p.ringTilt);
    ctx.strokeStyle = "rgba(240, 236, 255, 0.65)";
    ctx.lineWidth = r * 0.14;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.65, r * 0.46, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  // Scanned marker.
  if (p.scanned) {
    ctx.strokeStyle = "rgba(126, 255, 178, 0.8)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 6 + Math.sin(state.time * 2 + p.phase) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Name label.
  ctx.font = "12px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = p.scanned ? "rgba(170, 255, 205, 0.9)" : "rgba(205, 220, 255, 0.75)";
  ctx.fillText(p.name, sx, sy + r + 18);
}

function drawSystem(s) {
  const sx = s.x - state.camera.x;
  const sy = s.y - state.camera.y;

  // Hazard aura.
  if (s.hazard && onScreen(s.x, s.y, HAZARD_RADIUS)) {
    const pulse = 0.05 + 0.02 * Math.sin(state.time * 2.2);
    const g = ctx.createRadialGradient(sx, sy, s.sunRadius, sx, sy, HAZARD_RADIUS);
    g.addColorStop(0, s.hazard === "radiation" ? "rgba(255,80,80," + (pulse + 0.05) + ")" : "rgba(255,170,60," + (pulse + 0.04) + ")");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(sx - HAZARD_RADIUS, sy - HAZARD_RADIUS, HAZARD_RADIUS * 2, HAZARD_RADIUS * 2);
    ctx.strokeStyle = s.hazard === "radiation" ? "rgba(255,110,110,0.35)" : "rgba(255,180,80,0.35)";
    ctx.setLineDash([6, 9]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, HAZARD_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (!onScreen(s.x, s.y, 420)) return;

  // Sun: layered glow + bright core.
  const [core, mid, outer] = s.sun;
  const glowR = s.sunRadius * 4.2;
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
  g.addColorStop(0, core);
  g.addColorStop(0.25, mid);
  g.addColorStop(0.55, outer.replace(")", ",0.35)").replace("rgb", "rgba").startsWith("#") ? outer : outer);
  g.addColorStop(1, "rgba(0,0,0,0)");
  // (hex colours can't take alpha in a gradient stop string reliably, so the
  // outer falloff above is only a tint; the transparent stop ends the glow.)
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
  ctx.fill();
  const coreG = ctx.createRadialGradient(sx - s.sunRadius * 0.3, sy - s.sunRadius * 0.3, 2, sx, sy, s.sunRadius);
  coreG.addColorStop(0, "#ffffff");
  coreG.addColorStop(0.5, core);
  coreG.addColorStop(1, mid);
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.arc(sx, sy, s.sunRadius, 0, Math.PI * 2);
  ctx.fill();

  // Orbit guides.
  ctx.strokeStyle = "rgba(150, 180, 255, 0.10)";
  ctx.lineWidth = 1;
  s.planets.forEach((p) => {
    const orbit = dist(s.x, s.y, p.x, p.y);
    ctx.beginPath();
    ctx.arc(sx, sy, orbit, 0, Math.PI * 2);
    ctx.stroke();
  });

  s.planets.forEach((p) => { if (onScreen(p.x, p.y, 140)) drawPlanet(p); });

  // Station: a ring habitat with docking lights, drawn above the sun.
  if (s.station) {
    ctx.save();
    ctx.translate(sx, sy - s.sunRadius - 34);
    ctx.rotate(state.time * 0.25);
    ctx.strokeStyle = "#9fd8ff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffe9a3";
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 15, Math.sin(a) * 15, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.font = "bold 11px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#9fd8ff";
    ctx.fillText("STATION", sx, sy - s.sunRadius - 60);
  }

  // System name.
  ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(225, 235, 255, 0.92)";
  ctx.fillText(s.name, sx, sy + s.sunRadius + 24);
  if (s.hazard) {
    ctx.font = "11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = s.hazard === "radiation" ? "#ff9a9a" : "#ffcf8a";
    ctx.fillText(s.hazard === "radiation" ? "⚠ RADIATION" : "⚠ ASTEROID FIELD", sx, sy + s.sunRadius + 41);
  }
}

function drawShip() {
  const ship = state.ship;
  const sx = ship.x - state.camera.x;
  const sy = ship.y - state.camera.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);

  // Engine flame.
  if (state.thrusting) {
    const flick = 0.75 + rng() * 0.5;
    const len = (state.boosting ? 30 : 20) * flick;
    const fg = ctx.createLinearGradient(-12, 0, -12 - len, 0);
    fg.addColorStop(0, "rgba(255, 240, 190, 0.95)");
    fg.addColorStop(0.4, state.boosting ? "rgba(110, 200, 255, 0.8)" : "rgba(255, 150, 60, 0.8)");
    fg.addColorStop(1, "rgba(255, 80, 40, 0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-11, -5);
    ctx.lineTo(-12 - len, 0);
    ctx.lineTo(-11, 5);
    ctx.closePath();
    ctx.fill();
  }

  // Hull: sleek dart with a lit canopy.
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-6, -8);
  ctx.lineTo(-13, -13);
  ctx.lineTo(-10, 0);
  ctx.lineTo(-13, 13);
  ctx.lineTo(-6, 8);
  ctx.closePath();
  const hg = ctx.createLinearGradient(0, -13, 0, 13);
  hg.addColorStop(0, "#f2f6ff");
  hg.addColorStop(0.5, "#9db6d9");
  hg.addColorStop(1, "#4d6488");
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.strokeStyle = "rgba(10, 18, 38, 0.8)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#7ad0ff";
  ctx.beginPath();
  ctx.ellipse(6, 0, 5.5, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff5f6e";
  ctx.beginPath();
  ctx.arc(-11, -11, 1.8, 0, Math.PI * 2);
  ctx.arc(-11, 11, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWaypointAndScan() {
  const ship = state.ship;
  if (state.waypoint) {
    const sx = state.waypoint.x - state.camera.x;
    const sy = state.waypoint.y - state.camera.y;
    ctx.strokeStyle = "rgba(255, 233, 163, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -state.time * 26;
    ctx.beginPath();
    ctx.moveTo(ship.x - state.camera.x, ship.y - state.camera.y);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.setLineDash([]);
    // Diamond marker.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    const m = 10 + Math.sin(state.time * 3) * 1.6;
    ctx.strokeStyle = "#ffe9a3";
    ctx.lineWidth = 2;
    ctx.strokeRect(-m / 1.4, -m / 1.4, m * 1.43, m * 1.43);
    ctx.restore();
  }
  // Active scan: sweeping ring + progress arc around the target planet.
  if (state.scan) {
    const p = state.scan.planet;
    const sx = p.x - state.camera.x;
    const sy = p.y - state.camera.y;
    const prog = clamp(state.scan.t / SCAN_TIME, 0, 1);
    const rr = p.radius + 14 + Math.sin(state.time * 6) * 3;
    ctx.strokeStyle = "rgba(126, 255, 214, 0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#7effd6";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sx, sy, rr, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
    ctx.stroke();
  }
  // Lingering pulse after a completed scan.
  if (state.scanPulse > 0) {
    const near = nearestPlanet(400);
    if (near) {
      const sx = near.x - state.camera.x;
      const sy = near.y - state.camera.y;
      ctx.strokeStyle = "rgba(255, 233, 163, " + state.scanPulse * 0.7 + ")";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, near.radius + (1 - state.scanPulse) * 90, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawParticles() {
  state.particles.forEach((pt) => {
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x - state.camera.x, pt.y - state.camera.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// HUD + panels
// ---------------------------------------------------------------------------
function bar(x, y, w, frac, color, label, valueText) {
  ctx.font = "bold 11px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(200, 218, 255, 0.85)";
  ctx.fillText(label, x, y - 4);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(valueText, x + w, y - 4);
  roundRectPath(x, y, w, 10, 5);
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.fill();
  roundRectPath(x, y, Math.max(10, w * clamp(frac, 0, 1)), 10, 5);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawHUD() {
  // Resource panel, top-left.
  panel(16, 16, 252, 128, 0.72);
  ctx.font = "bold 15px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffe9a3";
  ctx.fillText("SSV STARFALL — SURVEY", 30, 40);
  const fuelColor = state.fuel < 25 ? "#ff6b6b" : "#ffb066";
  bar(30, 62, 224, state.fuel / state.fuelMax, fuelColor, "FUEL", Math.round(state.fuel) + " / " + state.fuelMax);
  const hullColor = state.hull < 30 ? "#ff6b6b" : "#7ec8e3";
  bar(30, 98, 224, state.hull / state.hullMax, hullColor, "HULL", Math.round(state.hull) + " / " + state.hullMax);
  ctx.font = "13px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = "#cfe0ff";
  ctx.fillText("Credits: " + Math.floor(state.credits) + " cr", 30, 132);
  ctx.textAlign = "right";
  ctx.fillStyle = "#aef2c5";
  ctx.fillText("Discoveries: " + state.discoveries + " / " + WIN_DISCOVERIES, 254, 132);
  ctx.textAlign = "left";

  // Context hints under the resource panel.
  let hint = "";
  if (state.docked) hint = "Docked at " + state.docked.name + " — refuelling & repairing…";
  else if (state.scan) hint = "Scanning " + state.scan.planet.name + "… hold position.";
  else if (state.hazardWarn) hint = "⚠ Hazard zone — hull taking damage!";
  else {
    const near = state.mode === "play" ? nearestPlanet(SCAN_RANGE) : null;
    if (near && !near.scanned) hint = "Press E to scan " + near.name;
    else if (near && near.scanned) hint = near.name + " already charted.";
    else if (state.waypoint) hint = "Waypoint: " + state.waypoint.name + (state.autopilot ? " (autopilot on)" : " — press F for autopilot");
  }
  if (hint) {
    ctx.font = "13px 'Segoe UI', system-ui, sans-serif";
    const w = ctx.measureText(hint).width + 28;
    panel(16, 156, w, 30, 0.6);
    ctx.fillStyle = state.hazardWarn ? "#ffb0b0" : "#dfe9ff";
    ctx.fillText(hint, 30, 176);
  }

  // Captain's log, bottom-left.
  const logW = 470;
  const logH = 158;
  const logX = 16;
  const logY = VIEW_H - logH - 16;
  panel(logX, logY, logW, logH, 0.66);
  ctx.font = "bold 12px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#ffe9a3";
  ctx.fillText("CAPTAIN'S LOG", logX + 14, logY + 22);
  ctx.font = "12px 'Segoe UI', system-ui, sans-serif";
  const lines = [];
  state.log.forEach((entry) => {
    // Cheap word-wrap at ~64 characters.
    let rest = entry;
    let first = true;
    while (rest.length > 64) {
      let cut = rest.lastIndexOf(" ", 64);
      if (cut < 20) cut = 64;
      lines.push((first ? "• " : "  ") + rest.slice(0, cut));
      rest = rest.slice(cut + 1);
      first = false;
    }
    lines.push((first ? "• " : "  ") + rest);
  });
  lines.slice(0, 7).forEach((ln, i) => {
    ctx.fillStyle = i === 0 ? "rgba(240, 246, 255, 0.98)" : "rgba(200, 214, 240, " + (0.82 - i * 0.09) + ")";
    ctx.fillText(ln, logX + 14, logY + 44 + i * 16);
  });

  // Controls card, bottom-right.
  const ctlW = 252;
  const ctlX = VIEW_W - ctlW - 16;
  const ctlY = VIEW_H - 136;
  panel(ctlX, ctlY, ctlW, 120, 0.55);
  ctx.font = "12px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "rgba(205, 220, 255, 0.9)";
  const ctl = [
    "WASD / Arrows — thrust",
    "Shift — boost · E — scan planet",
    "Click a system — set waypoint",
    "F — autopilot · R — restart",
    "Dock at stations to refuel & repair.",
  ];
  ctl.forEach((ln, i) => ctx.fillText(ln, ctlX + 14, ctlY + 24 + i * 19));

  drawMinimap();
}

function drawMinimap() {
  const mw = 196;
  const mh = 128;
  const mx = VIEW_W - mw - 16;
  const my = 16;
  panel(mx, my, mw, mh, 0.66);
  ctx.font = "bold 10px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "rgba(200, 218, 255, 0.8)";
  ctx.fillText("STAR CHART — SEED " + SEED, mx + 10, my + 15);
  const px = (x) => mx + 10 + (x / WORLD_W) * (mw - 20);
  const py = (y) => my + 22 + (y / WORLD_H) * (mh - 32);
  systems.forEach((s) => {
    ctx.fillStyle = s.station ? "#9fd8ff" : (s.hazard ? "#ff9a7a" : "#ffe9a3");
    ctx.beginPath();
    ctx.arc(px(s.x), py(s.y), s.station ? 3.4 : 2.4, 0, Math.PI * 2);
    ctx.fill();
    if (state.waypoint === s) {
      ctx.strokeStyle = "#ffe9a3";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px(s.x), py(s.y), 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  // Camera viewport + ship blip.
  ctx.strokeStyle = "rgba(160, 190, 255, 0.4)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px(state.camera.x), py(state.camera.y),
    (VIEW_W / WORLD_W) * (mw - 20), (VIEW_H / WORLD_H) * (mh - 32));
  const blink = 0.5 + 0.5 * Math.sin(state.time * 4);
  ctx.fillStyle = "rgba(126, 255, 178," + (0.5 + blink * 0.5) + ")";
  ctx.beginPath();
  ctx.arc(px(state.ship.x), py(state.ship.y), 3, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Full-screen overlays
// ---------------------------------------------------------------------------
function dimScreen(alpha) {
  ctx.fillStyle = "rgba(3, 6, 18, " + alpha + ")";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
function centerText(text, y, font, color) {
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.fillText(text, VIEW_W / 2, y);
}

function drawTitle() {
  dimScreen(0.45);
  // A decorative ringed planet behind the title.
  centerText("✦ ✦ ✦", 190, "20px sans-serif", "rgba(255, 233, 163, 0.8)");
  centerText("STARFALL SURVEY", 268, "bold 76px 'Segoe UI', system-ui, sans-serif", "#f4f8ff");
  centerText("Chart the rim. Bring back wonders.", 312, "italic 22px 'Segoe UI', system-ui, sans-serif", "#a9c4ff");
  const lines = [
    "Fourteen systems wait beyond the Vesper Gate. Fly your survey ship from",
    "star to star, scan ten worlds, and log what sleeps on them — ruins, gardens,",
    "signals that answer back. Mind your fuel, guard your hull, and dock at the",
    "two stations when the tanks run dry.",
  ];
  ctx.font = "16px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "rgba(214, 226, 250, 0.92)";
  ctx.textAlign = "center";
  lines.forEach((ln, i) => ctx.fillText(ln, VIEW_W / 2, 372 + i * 24));
  const pulse = 0.6 + 0.4 * Math.sin(state.time * 2.4);
  ctx.globalAlpha = pulse;
  roundRectPath(VIEW_W / 2 - 170, 500, 340, 54, 14);
  ctx.fillStyle = "rgba(38, 84, 160, 0.85)";
  ctx.fill();
  ctx.strokeStyle = "#ffe9a3";
  ctx.lineWidth = 2;
  ctx.stroke();
  centerText("PRESS ENTER OR CLICK TO LAUNCH", 534, "bold 17px 'Segoe UI', system-ui, sans-serif", "#ffffff");
  ctx.globalAlpha = 1;
  centerText("WASD thrust · E scan · Click a system for a waypoint · F autopilot", 600, "14px 'Segoe UI', system-ui, sans-serif", "rgba(180, 198, 235, 0.85)");
}

function drawEndScreen() {
  dimScreen(0.62);
  if (state.mode === "won") {
    centerText("SURVEY COMPLETE", 300, "bold 58px 'Segoe UI', system-ui, sans-serif", "#aef2c5");
    centerText("Ten discoveries charted and the rim is a little less unknown.", 348, "19px 'Segoe UI', system-ui, sans-serif", "#e6f2ff");
    centerText("Final purse: " + Math.floor(state.credits) + " cr · Hull: " + Math.round(state.hull) + "% · Fuel: " + Math.round(state.fuel) + "%", 388, "16px 'Segoe UI', system-ui, sans-serif", "#ffe9a3");
  } else {
    centerText("THE SURVEY ENDS", 300, "bold 58px 'Segoe UI', system-ui, sans-serif", "#ff9a9a");
    centerText(state.endReason, 348, "18px 'Segoe UI', system-ui, sans-serif", "#e6f2ff");
    centerText("Discoveries logged: " + state.discoveries + " of " + WIN_DISCOVERIES, 388, "16px 'Segoe UI', system-ui, sans-serif", "#ffe9a3");
  }
  centerText("Press R to fly again", 448, "bold 17px 'Segoe UI', system-ui, sans-serif", "#ffffff");
}

// ---------------------------------------------------------------------------
// Frame composition + main loop
// ---------------------------------------------------------------------------
function draw() {
  drawBackground();
  systems.forEach((s) => drawSystem(s));
  drawWaypointAndScan();
  drawParticles();
  drawShip();
  if (state.mode !== "title" || SHOT) drawHUD();
  if (state.mode === "title") drawTitle();
  if (state.mode === "won" || state.mode === "lost") drawEndScreen();
}

let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  update(dt);
  draw();
  window.requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
resetGame();
if (SHOT === "map" || SHOT === "survey") {
  stageShotScene(SHOT);
} else if (SHOT === "title") {
  state.mode = "title";
  // Frame a handsome neighbourhood behind the title card.
  const home = systems[0];
  state.camera.x = clamp(home.x - VIEW_W / 2 + 120, 0, WORLD_W - VIEW_W);
  state.camera.y = clamp(home.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  state.ship.x = home.x + 210;
  state.ship.y = home.y + 130;
}
window.requestAnimationFrame(frame);
