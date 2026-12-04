// Starfall Survey — an original space exploration game.
// Pilot the survey ship Wayfarer across the Kepler Verge: chart 14 star systems,
// watch your fuel, scan planets to log discoveries, sell survey data for credits,
// and restock at drift stations. Catalogue 10 discoveries to complete the survey.
//
// Controls: WASD / arrow keys thrust · Shift boost · E scan the nearest planet ·
// click a system to set a waypoint, F to fly to it · P pause · Enter start/restart.
// Screenshot scenes: ?shot=title | ?shot=map | ?shot=survey, with ?seed=n.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const WORLD_W = 2600, WORLD_H = 1700;
const GOAL = 10;

// ---------- deterministic rng ----------
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const params = new URLSearchParams(location.search);
const SEED = parseInt(params.get('seed') || '7', 10);
const SHOT = params.get('shot') || '';

// ---------- names & discoveries ----------
const SYS_A = ['Al', 'Bel', 'Cor', 'Dra', 'Eri', 'Fen', 'Gal', 'Hel', 'Ilo', 'Jor', 'Kel', 'Lyr', 'Mor', 'Nix'];
const SYS_B = ['a', 'ia', 'os', 'un', 'eth', 'ara', 'is', 'or', 'yne', 'ara Prime'];
const FIND_KINDS = [
  { kind: 'Crystal Reef', blurb: 'Quartz reefs hum a low chord whenever the solar wind rises.', value: 90, color: '#7fe7ff' },
  { kind: 'Drowned Ruin', blurb: 'Glass domes of a drowned city glint beneath a jade-green sea.', value: 140, color: '#8dffb0' },
  { kind: 'Biosignature Bloom', blurb: 'Amber spores ride the wind over fern plains — unmistakably alive.', value: 170, color: '#ffd76a' },
  { kind: 'Ancient Beacon', blurb: 'A beacon still taps out prime numbers after forty thousand years.', value: 210, color: '#ff9df5' },
  { kind: 'Glass Desert', blurb: 'Old lightning fused the dunes into a plain of black mirrors.', value: 70, color: '#c9d4ff' },
  { kind: 'Ring Shepherd Moon', blurb: 'A small moon braids the ring plane into slow golden ropes.', value: 110, color: '#ffe9a8' },
  { kind: 'Whale Song Reef', blurb: 'Something enormous answers our ping from the methane deeps.', value: 190, color: '#9db4ff' },
  { kind: 'Ember Caldera', blurb: 'A caldera of blue fire that has never once gone out.', value: 100, color: '#ffb27f' },
];
const PALETTES = [
  ['#3f8cff', '#7fc4ff', '#dff3ff'], ['#ff9d5c', '#ffc98a', '#fff0d6'], ['#57e6a9', '#a9ffd9', '#eafff5'],
  ['#c792ff', '#e3c8ff', '#f7efff'], ['#ff6b81', '#ffa4b3', '#ffe3e8'], ['#ffd76a', '#ffe9a8', '#fffbe8'],
  ['#6ee7e0', '#b8fffa', '#eefeff'], ['#9db4ff', '#cdd9ff', '#eef2ff'],
];

// ---------- world generation ----------
function buildWorld(seed) {
  const rnd = mulberry(seed * 7919 + 13);
  const systems = [];
  for (let i = 0; i < 14; i++) {
    const gx = 180 + (i % 5) * 560 + rnd() * 260 - 130;
    const gy = 200 + Math.floor(i / 5) * 620 + rnd() * 240 - 120;
    const name = SYS_A[i] + SYS_B[Math.floor(rnd() * SYS_B.length)];
    const planets = [];
    const n = 1 + Math.floor(rnd() * 3);
    for (let p = 0; p < n; p++) {
      const ang = rnd() * Math.PI * 2;
      const dist = 74 + p * 58 + rnd() * 22;
      const find = FIND_KINDS[Math.floor(rnd() * FIND_KINDS.length)];
      planets.push({
        x: gx + Math.cos(ang) * dist, y: gy + Math.sin(ang) * dist * 0.82,
        r: 17 + rnd() * 15, palette: PALETTES[Math.floor(rnd() * PALETTES.length)],
        rings: rnd() < 0.34, bands: 2 + Math.floor(rnd() * 4), craters: Math.floor(rnd() * 5),
        name: name + ' ' + ['I', 'II', 'III'][p], find, scanned: false, hazard: rnd() < 0.22,
        spin: rnd() * Math.PI * 2,
      });
    }
    systems.push({ x: gx, y: gy, name, planets, starColor: PALETTES[i % PALETTES.length][0] });
  }
  const stations = [
    { x: 430, y: 880, name: 'Meridian Drift Station' },
    { x: 2170, y: 800, name: 'Farpost Lantern' },
  ];
  const stars = [];
  for (let i = 0; i < 420; i++) stars.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, z: 0.25 + rnd() * 0.75, s: rnd() * 1.8 + 0.4, tw: rnd() * 6.28 });
  const nebulae = [];
  for (let i = 0; i < 9; i++) nebulae.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, r: 260 + rnd() * 380, hue: [222, 265, 190, 320][Math.floor(rnd() * 4)], a: 0.05 + rnd() * 0.07 });
  return { systems, stations, stars, nebulae };
}

// ---------- game state ----------
function newGame(seed) {
  const world = buildWorld(seed);
  return {
    world, mode: 'title', // title | play | win | over
    ship: { x: 430, y: 780, vx: 0, vy: 0, ang: -0.6 },
    fuel: 100, maxFuel: 100, credits: 40, hull: 100,
    found: 0, log: [], particles: [], scanT: 0, scanTarget: null,
    waypoint: null, time: 0, day: 1, msg: '', msgT: 0, shake: 0,
    cam: { x: 0, y: 0 }, paused: false,
  };
}
let G = newGame(SEED);

function logLine(text, color) {
  G.log.unshift({ text, color: color || '#cfe3ff', day: G.day });
  if (G.log.length > 7) G.log.pop();
}
function say(text) { G.msg = text; G.msgT = 3.2; }

// ---------- input ----------
const keys = {};
addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (e.key === 'Enter') {
    if (G.mode === 'title') { G.mode = 'play'; say('Survey begun. Chart the Verge, captain.'); }
    else if (G.mode === 'win' || G.mode === 'over') { G = newGame(SEED + G.day); G.mode = 'play'; }
  }
  if (e.key.toLowerCase() === 'p' && G.mode === 'play') G.paused = !G.paused;
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('click', (e) => {
  if (G.mode === 'title') { G.mode = 'play'; return; }
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (W / rect.width) + G.cam.x;
  const my = (e.clientY - rect.top) * (H / rect.height) + G.cam.y;
  let best = null, bd = 1e9;
  for (const s of G.world.systems) { const d = Math.hypot(s.x - mx, s.y - my); if (d < bd) { bd = d; best = s; } }
  if (best && bd < 190) { G.waypoint = { x: best.x, y: best.y, name: best.name }; say('Waypoint set: ' + best.name + ' — press F to fly there.'); }
});

// ---------- helpers ----------
function nearestPlanet() {
  let best = null, bd = 1e9;
  for (const s of G.world.systems) for (const p of s.planets) {
    const d = Math.hypot(p.x - G.ship.x, p.y - G.ship.y);
    if (d < bd) { bd = d; best = p; }
  }
  return { p: best, d: bd };
}
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, v = 30 + Math.random() * 120;
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7 + Math.random() * 0.6, color, r: 1 + Math.random() * 2.4 });
  }
}

// ---------- update ----------
function update(dt) {
  if (G.mode !== 'play' || G.paused) return;
  G.time += dt; G.day = 1 + Math.floor(G.time / 75);
  if (G.msgT > 0) G.msgT -= dt;
  const s = G.ship;
  let ax = 0, ay = 0;
  const thrust = (keys['shift'] ? 300 : 175);
  if (keys['w'] || keys['arrowup']) ay -= 1;
  if (keys['s'] || keys['arrowdown']) ay += 1;
  if (keys['a'] || keys['arrowleft']) ax -= 1;
  if (keys['d'] || keys['arrowright']) ax += 1;
  if (keys['f'] && G.waypoint) {
    ax += Math.sign(G.waypoint.x - s.x); ay += Math.sign(G.waypoint.y - s.y);
    if (Math.hypot(G.waypoint.x - s.x, G.waypoint.y - s.y) < 60) G.waypoint = null;
  }
  const mag = Math.hypot(ax, ay);
  if (mag > 0 && G.fuel > 0) {
    ax /= mag; ay /= mag;
    s.vx += ax * thrust * dt; s.vy += ay * thrust * dt;
    s.ang = Math.atan2(s.vy, s.vx);
    G.fuel = Math.max(0, G.fuel - dt * (keys['shift'] ? 2.6 : 1.35));
    if (Math.random() < 0.75) G.particles.push({ x: s.x - Math.cos(s.ang) * 16, y: s.y - Math.sin(s.ang) * 16, vx: -s.vx * 0.3 + (Math.random() - 0.5) * 22, vy: -s.vy * 0.3 + (Math.random() - 0.5) * 22, life: 0.45, color: '#ffb27f', r: 2.2 });
  }
  s.vx *= Math.pow(0.35, dt); s.vy *= Math.pow(0.35, dt);
  s.x = Math.min(WORLD_W - 30, Math.max(30, s.x + s.vx * dt));
  s.y = Math.min(WORLD_H - 30, Math.max(30, s.y + s.vy * dt));

  // scanning
  const { p, d } = nearestPlanet();
  if (keys['e'] && p && d < p.r + 88 && !p.scanned && G.fuel >= 4) {
    if (G.scanTarget !== p) { G.scanTarget = p; G.scanT = 0; }
    G.scanT += dt;
    if (G.scanT > 1.6) {
      p.scanned = true; G.fuel -= 4; G.found += 1; G.credits += p.find.value;
      logLine('✦ ' + p.name + ' — ' + p.find.kind + ' (+' + p.find.value + ' cr)', p.find.color);
      logLine('   ' + p.find.blurb, '#8fa8d8');
      say('Discovery logged: ' + p.find.kind + ' on ' + p.name);
      burst(p.x, p.y, p.find.color, 42);
      G.scanT = 0; G.scanTarget = null;
      if (p.hazard) { G.hull -= 12; say('Radiation squall off ' + p.name + ' — hull scorched!'); G.shake = 0.5; }
      if (G.found >= GOAL) { G.mode = 'win'; }
    }
  } else { G.scanT = Math.max(0, G.scanT - dt * 2); if (!keys['e']) G.scanTarget = null; }

  // stations: refuel & repair
  for (const st of G.world.stations) {
    if (Math.hypot(st.x - s.x, st.y - s.y) < 74) {
      if (G.credits >= 10 && G.fuel < G.maxFuel) {
        const buy = Math.min(G.maxFuel - G.fuel, G.credits / 10 * 25);
        G.fuel += buy; G.credits -= Math.ceil(buy / 25 * 10);
        if (buy > 2) say('Docked at ' + st.name + ': tanks topped up.');
      }
      if (G.hull < 100 && G.credits >= 15) { G.hull = Math.min(100, G.hull + 20); G.credits -= 15; }
    }
  }
  if (G.fuel <= 0 && Math.hypot(s.vx, s.vy) < 6) { G.mode = 'over'; }
  if (G.hull <= 0) { G.mode = 'over'; }

  for (const pt of G.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; }
  G.particles = G.particles.filter((pt) => pt.life > 0);
  if (G.shake > 0) G.shake -= dt;
  G.cam.x += ((s.x - W / 2) - G.cam.x) * Math.min(1, dt * 4);
  G.cam.y += ((s.y - H / 2) - G.cam.y) * Math.min(1, dt * 4);
  G.cam.x = Math.min(WORLD_W - W, Math.max(0, G.cam.x));
  G.cam.y = Math.min(WORLD_H - H, Math.max(0, G.cam.y));
}

// ---------- drawing ----------
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function drawPlanet(p, t) {
  const [dark, mid, light] = p.palette;
  ctx.save(); ctx.translate(p.x, p.y);
  if (p.rings) {
    ctx.save(); ctx.rotate(-0.42); ctx.scale(1, 0.34);
    ctx.beginPath(); ctx.arc(0, 0, p.r * 1.75, 0, 6.29); ctx.strokeStyle = 'rgba(255,233,168,0.55)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, p.r * 1.5, 0, 6.29); ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }
  const g = ctx.createRadialGradient(-p.r * 0.35, -p.r * 0.35, p.r * 0.15, 0, 0, p.r * 1.05);
  g.addColorStop(0, light); g.addColorStop(0.45, mid); g.addColorStop(1, dark);
  ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 6.29); ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 6.29); ctx.clip();
  ctx.globalAlpha = 0.16; ctx.fillStyle = '#ffffff';
  for (let b = 0; b < p.bands; b++) { const by = -p.r + (b + 0.6) * (2 * p.r / (p.bands + 0.4)); ctx.fillRect(-p.r, by + Math.sin(t * 0.3 + b) * 1.5, 2 * p.r, p.r * 0.16); }
  ctx.globalAlpha = 0.22; ctx.fillStyle = '#10203c';
  for (let c = 0; c < p.craters; c++) { const ca = p.spin + c * 2.3, cr = p.r * (0.16 + (c % 3) * 0.07); ctx.beginPath(); ctx.arc(Math.cos(ca) * p.r * 0.5, Math.sin(ca) * p.r * 0.42, cr, 0, 6.29); ctx.fill(); }
  ctx.globalAlpha = 1;
  const sh = ctx.createRadialGradient(p.r * 0.55, p.r * 0.4, p.r * 0.2, 0, 0, p.r * 1.25);
  sh.addColorStop(0, 'rgba(2,6,20,0)'); sh.addColorStop(1, 'rgba(2,6,20,0.5)');
  ctx.fillStyle = sh; ctx.fillRect(-p.r, -p.r, 2 * p.r, 2 * p.r);
  ctx.restore();
  if (p.scanned) { ctx.beginPath(); ctx.arc(0, 0, p.r + 6, 0, 6.29); ctx.strokeStyle = p.find.color; ctx.lineWidth = 1.6; ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]); }
  ctx.restore();
}
function drawShip(t) {
  const s = G.ship;
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.ang);
  const flame = 12 + Math.sin(t * 31) * 4 + Math.hypot(s.vx, s.vy) * 0.05;
  ctx.beginPath(); ctx.moveTo(-13, 5); ctx.lineTo(-13 - flame, 0); ctx.lineTo(-13, -5); ctx.closePath();
  ctx.fillStyle = 'rgba(255,160,60,0.9)'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-8, 11); ctx.lineTo(-13, 5); ctx.lineTo(-13, -5); ctx.lineTo(-8, -11); ctx.closePath();
  const g = ctx.createLinearGradient(0, -11, 0, 11); g.addColorStop(0, '#eaf6ff'); g.addColorStop(0.5, '#9fc6ee'); g.addColorStop(1, '#4a7fb8');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#dff2ff'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(4, 0, 4.4, 0, 6.29); ctx.fillStyle = '#7fe7ff'; ctx.fill();
  ctx.fillStyle = '#ff6b81'; ctx.fillRect(-11, -13, 7, 3); ctx.fillRect(-11, 10, 7, 3);
  ctx.restore();
}
function drawWorld(t) {
  ctx.fillStyle = '#04060f'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  const shx = G.shake > 0 ? (Math.random() - 0.5) * 10 * G.shake : 0;
  ctx.translate(-G.cam.x + shx, -G.cam.y);
  for (const nb of G.world.nebulae) {
    const g = ctx.createRadialGradient(nb.x, nb.y, 0, nb.x, nb.y, nb.r);
    g.addColorStop(0, 'hsla(' + nb.hue + ',85%,60%,' + nb.a + ')'); g.addColorStop(1, 'hsla(' + nb.hue + ',85%,50%,0)');
    ctx.fillStyle = g; ctx.fillRect(nb.x - nb.r, nb.y - nb.r, nb.r * 2, nb.r * 2);
  }
  for (const st of G.world.stars) {
    ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + st.tw));
    ctx.fillStyle = '#eaf2ff'; ctx.fillRect(st.x, st.y, st.s, st.s);
  }
  ctx.globalAlpha = 1;
  // sector boundary
  ctx.strokeStyle = 'rgba(110,160,255,0.16)'; ctx.lineWidth = 2; ctx.strokeRect(14, 14, WORLD_W - 28, WORLD_H - 28);
  for (const sys of G.world.systems) {
    // star glow
    const g = ctx.createRadialGradient(sys.x, sys.y, 0, sys.x, sys.y, 60);
    g.addColorStop(0, 'rgba(255,244,200,0.95)'); g.addColorStop(0.18, sys.starColor); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sys.x, sys.y, 60, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.arc(sys.x, sys.y, 9, 0, 6.29); ctx.fill();
    ctx.font = '600 15px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(210,230,255,0.92)'; ctx.fillText(sys.name, sys.x, sys.y - 26);
    for (const p of sys.planets) drawPlanet(p, t);
    ctx.font = '11px "Segoe UI", sans-serif'; ctx.fillStyle = 'rgba(160,190,235,0.8)';
    for (const p of sys.planets) ctx.fillText(p.scanned ? p.name + ' ✓' : p.name, p.x, p.y + p.r + 15);
  }
  for (const stn of G.world.stations) {
    ctx.save(); ctx.translate(stn.x, stn.y); ctx.rotate(t * 0.25);
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3; ctx.strokeRect(-17, -17, 34, 34);
    ctx.rotate(-t * 0.5); ctx.strokeStyle = 'rgba(255,215,106,0.5)'; ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    ctx.font = '600 12px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd76a';
    ctx.fillText('⚓ ' + stn.name, stn.x, stn.y - 30);
  }
  if (G.waypoint) {
    ctx.strokeStyle = 'rgba(127,231,255,0.85)'; ctx.lineWidth = 1.6; ctx.setLineDash([7, 7]);
    ctx.beginPath(); ctx.moveTo(G.ship.x, G.ship.y); ctx.lineTo(G.waypoint.x, G.waypoint.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(G.waypoint.x, G.waypoint.y, 15 + Math.sin(t * 4) * 3, 0, 6.29); ctx.stroke();
  }
  for (const pt of G.particles) { ctx.globalAlpha = Math.max(0, pt.life); ctx.fillStyle = pt.color; ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.29); ctx.fill(); }
  ctx.globalAlpha = 1;
  // scan ring
  if (G.scanTarget) {
    const p = G.scanTarget;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 12 + (G.scanT / 1.6) * 26, 0, 6.29);
    ctx.strokeStyle = 'rgba(127,231,255,0.9)'; ctx.lineWidth = 2.5; ctx.stroke();
  }
  drawShip(t);
  ctx.restore();
}

function bar(x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(10,18,40,0.85)'; roundRect(x, y, w, h, 5); ctx.fill();
  ctx.fillStyle = color; if (frac > 0) { roundRect(x, y, Math.max(6, w * Math.min(1, frac)), h, 5); ctx.fill(); }
  ctx.font = '700 11px "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#eaf2ff';
  ctx.fillText(label, x + 8, y + h - 4);
}
function drawHUD(t) {
  // top bar
  ctx.fillStyle = 'rgba(5,10,26,0.82)'; roundRect(14, 12, W - 28, 52, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(110,170,255,0.35)'; ctx.lineWidth = 1; roundRect(14, 12, W - 28, 52, 10); ctx.stroke();
  ctx.font = '800 19px "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#7fe7ff';
  ctx.fillText('STARFALL SURVEY', 28, 46);
  bar(238, 26, 170, 17, G.fuel / G.maxFuel, G.fuel < 25 ? '#ff6b81' : '#57e6a9', 'FUEL ' + Math.round(G.fuel));
  bar(424, 26, 130, 17, G.hull / 100, '#6fb7ff', 'HULL ' + Math.round(G.hull));
  ctx.font = '700 16px "Segoe UI", sans-serif'; ctx.fillStyle = '#ffd76a';
  ctx.fillText('◈ ' + G.credits + ' cr', 578, 47);
  ctx.fillStyle = '#ff9df5';
  ctx.fillText('✦ Discoveries ' + G.found + ' / ' + GOAL, 700, 47);
  ctx.fillStyle = '#cfe3ff'; ctx.textAlign = 'right';
  ctx.fillText('Sol ' + G.day + ' · Kepler Verge', W - 28, 47);
  // log panel
  const lx = W - 356, ly = 78, lw = 342;
  ctx.fillStyle = 'rgba(5,10,26,0.78)'; roundRect(lx, ly, lw, 196, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(110,170,255,0.3)'; roundRect(lx, ly, lw, 196, 10); ctx.stroke();
  ctx.font = '800 13px "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#7fe7ff';
  ctx.fillText("CAPTAIN'S LOG", lx + 14, ly + 24);
  ctx.font = '12.5px "Segoe UI", sans-serif';
  if (G.log.length === 0) { ctx.fillStyle = '#8fa8d8'; ctx.fillText('No discoveries yet. Fly to a planet and hold E to scan.', lx + 14, ly + 52); }
  G.log.slice(0, 7).forEach((e, i) => {
    ctx.fillStyle = e.color;
    const txt = e.text.length > 52 ? e.text.slice(0, 52) + '…' : e.text;
    ctx.fillText(txt, lx + 14, ly + 50 + i * 19);
  });
  // target readout
  const { p, d } = nearestPlanet();
  ctx.fillStyle = 'rgba(5,10,26,0.78)'; roundRect(14, H - 64, 560, 50, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(110,170,255,0.3)'; roundRect(14, H - 64, 560, 50, 10); ctx.stroke();
  ctx.font = '13px "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#cfe3ff';
  let line = 'WASD thrust · Shift boost · E scan · Click system = waypoint · F autopilot';
  if (p && d < p.r + 130) line = p.scanned ? p.name + ': ' + p.find.kind + ' — already catalogued.' : 'Near ' + p.name + ' — hold E to scan (' + Math.max(0, Math.round(d - p.r)) + ' km).';
  ctx.fillText(line, 28, H - 33);
  if (G.msgT > 0) {
    ctx.font = '700 17px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9a8';
    ctx.fillText(G.msg, W / 2, 96);
  }
  if (G.scanTarget) {
    ctx.fillStyle = 'rgba(127,231,255,0.9)'; roundRect(W / 2 - 90, H - 108, 180 * (G.scanT / 1.6), 8, 4); ctx.fill();
    ctx.font = '700 12px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#7fe7ff';
    ctx.fillText('SCANNING ' + G.scanTarget.name.toUpperCase(), W / 2, H - 116);
  }
  if (G.paused) banner('PAUSED', 'Press P to resume.');
}
function banner(title, sub) {
  ctx.fillStyle = 'rgba(3,6,18,0.72)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = '900 54px "Segoe UI", sans-serif'; ctx.fillStyle = '#eaf6ff';
  ctx.fillText(title, W / 2, H / 2 - 12);
  ctx.font = '600 19px "Segoe UI", sans-serif'; ctx.fillStyle = '#9fc6ee';
  ctx.fillText(sub, W / 2, H / 2 + 30);
}
function drawTitle(t) {
  drawWorld(t);
  ctx.fillStyle = 'rgba(3,6,18,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = '900 76px "Segoe UI", sans-serif';
  ctx.fillStyle = '#7fe7ff'; ctx.fillText('STARFALL', W / 2, 268);
  ctx.fillStyle = '#eaf6ff'; ctx.fillText('SURVEY', W / 2, 348);
  ctx.font = '600 20px "Segoe UI", sans-serif'; ctx.fillStyle = '#cfe3ff';
  ctx.fillText('Chart 14 star systems. Scan 10 wonders. Mind your fuel.', W / 2, 402);
  ctx.font = '500 16px "Segoe UI", sans-serif'; ctx.fillStyle = '#8fa8d8';
  ctx.fillText('WASD to fly · E to scan planets · sell data, refuel at ⚓ stations', W / 2, 436);
  const pulse = 0.65 + 0.35 * Math.sin(t * 3);
  ctx.globalAlpha = pulse; ctx.font = '800 21px "Segoe UI", sans-serif'; ctx.fillStyle = '#ffd76a';
  ctx.fillText('— PRESS ENTER OR CLICK TO LAUNCH —', W / 2, 508); ctx.globalAlpha = 1;
}

// ---------- screenshot scenes ----------
function setupShot(name) {
  G.mode = 'play';
  const sys = G.world.systems;
  if (name === 'title') { G.mode = 'title'; G.ship.x = 620; G.ship.y = 480; G.cam.x = 300; G.cam.y = 160; }
  if (name === 'map') {
    G.ship.x = sys[6].x - 150; G.ship.y = sys[6].y + 90; G.ship.ang = -0.5;
    G.fuel = 72; G.credits = 310; G.found = 3; G.day = 4; G.time = 240;
    const a = sys[1].planets[0], b = sys[4].planets[0], c = sys[6].planets[0];
    for (const p of [a, b, c]) { p.scanned = true; }
    G.found = 3;
    logLine('✦ ' + c.name + ' — ' + c.find.kind + ' (+' + c.find.value + ' cr)', c.find.color);
    logLine('   ' + c.find.blurb, '#8fa8d8');
    logLine('✦ ' + b.name + ' — ' + b.find.kind + ' (+' + b.find.value + ' cr)', b.find.color);
    logLine('✦ ' + a.name + ' — ' + a.find.kind + ' (+' + a.find.value + ' cr)', a.find.color);
    G.waypoint = { x: sys[7].x, y: sys[7].y, name: sys[7].name };
    G.cam.x = Math.min(WORLD_W - W, Math.max(0, G.ship.x - W / 2));
    G.cam.y = Math.min(WORLD_H - H, Math.max(0, G.ship.y - H / 2));
    say('Waypoint set: ' + sys[7].name);
    G.msgT = 99;
  }
  if (name === 'survey') {
    const home = sys[2]; const p = home.planets[0];
    p.r = Math.max(p.r, 30);
    G.ship.x = p.x - 120; G.ship.y = p.y + 46; G.ship.ang = 0.5;
    G.fuel = 58; G.credits = 480; G.found = 6; G.day = 7; G.time = 470; G.hull = 88;
    const picks = [sys[0].planets[0], sys[1].planets[0], sys[3].planets[0], sys[5].planets[0], sys[8].planets[0], sys[10].planets[0]];
    for (const q of picks) q.scanned = true;
    logLine('✦ ' + picks[0].name + ' — ' + picks[0].find.kind + ' (+' + picks[0].find.value + ' cr)', picks[0].find.color);
    logLine('   ' + picks[0].find.blurb, '#8fa8d8');
    logLine('✦ ' + picks[1].name + ' — ' + picks[1].find.kind + ' (+' + picks[1].find.value + ' cr)', picks[1].find.color);
    logLine('✦ ' + picks[2].name + ' — ' + picks[2].find.kind + ' (+' + picks[2].find.value + ' cr)', picks[2].find.color);
    G.scanTarget = p; G.scanT = 1.05;
    G.cam.x = Math.min(WORLD_W - W, Math.max(0, p.x - W / 2 + 60));
    G.cam.y = Math.min(WORLD_H - H, Math.max(0, p.y - H / 2));
    say('Scanning ' + p.name + '…');
    G.msgT = 99;
  }
}
if (SHOT) setupShot(SHOT);

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = now / 1000;
  if (!SHOT) update(dt);
  if (G.mode === 'title') drawTitle(t);
  else {
    drawWorld(t); drawHUD(t);
    if (G.mode === 'win') banner('SURVEY COMPLETE ✦', 'Ten wonders catalogued. The Verge is yours, captain. Press Enter to fly again.');
    if (G.mode === 'over') banner('ADRIFT IN THE VERGE', 'The Wayfarer drifts silent among the stars. Press Enter to relaunch.');
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
