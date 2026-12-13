// STILLWATER — A Day at Heronmere Pond.
// A complete fishing game in vanilla canvas: aim with the mouse, hold and
// release to cast, hook on the bite, then duel the fish on a tension line.
// Fourteen species keep different hours and depths; a catch log, a tackle
// shop, rotating quests and a dawn-to-dusk day clock give the day its shape.
// All art is drawn in code, all sound is synthesized (see audio.js), and the
// game loads nothing from the network.

import { SPECIES, RARITIES, SHOP, QUESTS, DAY_SECONDS } from './data.js';
import { PondAudio } from './audio.js';

const W = 1280, H = 720;
const WATER_Y = 468;                 // the pond surface
const CAST_MIN_X = 440, CAST_MAX_X = 1215;
const SPOTS = [168, 252, 336];       // standing spots along the dock
const SPOT_NAMES = ['Reed Shallows', 'Old Dock', 'Deep Point'];

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = new PondAudio();

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');                 // staged screenshot scenes
let seed = Number(params.get('seed')) || (Math.random() * 1e9) | 0;
function rng() {                                  // mulberry32, seeded for shots
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rand = (a, b) => a + rng() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => 1 - Math.pow(1 - t, 3);

// ---------------------------------------------------------------- state ---
const G = {
  mode: 'title',            // title | idle | charging | flying | waiting | bite | fight | caught | dayend
  overlay: null,            // null | 'log' | 'shop' | 'help'
  paused: false,
  t: 0,                     // world clock (animation)
  dayT: 0.04,               // 0 dawn .. 1 dusk
  day: 1,
  coins: 30,
  spot: 1,
  aimX: 820,
  power: 0, powerDir: 1,
  bobber: null,             // {x, y, vx, vy, landed, dip}
  castDepth: 0, perfectCast: false,
  waitTimer: 0, nibbleTimer: 0, nibblesLeft: 0,
  biteTimer: 0,
  hooked: null,             // {species, kg, value, dist, tension, surge, surgeTimer, slackTimer, overTimer, x, y, leap}
  catchCard: null,          // {species, kg, value, perfect, t}
  message: '', messageT: 0,
  streak: 0, perfects: 0,
  creel: [],                // [{speciesId, kg, value}]
  log: {},                  // speciesId -> {count, bestKg}
  upgrades: { rod: 0, line: 0, lure: 0, creel: 0 },
  questIndex: 0, questDone: false,
  stats: freshStats(),
  particles: [], ripples: [], floaters: [],
  shadows: [],              // fish silhouettes cruising under the surface
  clouds: [], birds: [], fireflies: [],
  reelClickT: 0, shake: 0,
  holding: false,
  shopHover: -1,
};
function freshStats() {
  return { catches: 0, speciesToday: new Set(), bestKg: 0, bestRarity: -1, creelValue: 0, perfects: 0, earned: 0, escaped: 0 };
}
for (const s of SPECIES) G.log[s.id] = { count: 0, bestKg: 0 };
for (let i = 0; i < 9; i++) G.clouds.push({ x: rand(0, W), y: rand(88, 205), s: rand(0.6, 1.6), v: rand(2, 7) });
for (let i = 0; i < 7; i++) G.shadows.push(newShadow(true));
for (let i = 0; i < 26; i++) G.fireflies.push({ x: rand(60, W - 60), y: rand(380, 560), p: rand(0, 9) });

function newShadow(anywhere = false) {
  const sp = SPECIES[Math.floor(rng() * SPECIES.length)];
  return {
    species: sp, x: anywhere ? rand(430, 1240) : (rng() < 0.5 ? 420 : 1260),
    y: rand(WATER_Y + 34, H - 46), dir: rng() < 0.5 ? 1 : -1,
    v: rand(9, 26), size: rand(26, 54) * sp.len, p: rand(0, 9),
  };
}

const rodTier = () => G.upgrades.rod;
const castReach = () => [1, 1.18, 1.38, 1.6][rodTier()];
const reelSpeed = () => [1, 1.2, 1.45, 1.75][rodTier()];
const tensionLimit = () => 100 * [1, 1.25, 1.55, 1.9][G.upgrades.line];
const lureSpeed = () => [1, 1.3, 1.55, 1.8][G.upgrades.lure];
const lureLuck = () => [1, 1.35, 1.8, 2.6][G.upgrades.lure];
const sellBonus = () => [1, 1.2, 1.45, 1.8][G.upgrades.creel];
const creelValue = () => G.creel.reduce((s, f) => s + f.value, 0);
const anglerX = () => SPOTS[G.spot];
const rodTip = () => {
  const bend = G.mode === 'fight' && G.hooked ? clamp(G.hooked.tension / 130, 0, 0.85)
    : G.mode === 'charging' ? -G.power / 260 : 0.06;
  return { x: anglerX() + 118 - bend * 34, y: 318 + bend * 66 };
};

function say(text, seconds = 2.6) {
  G.message = text; G.messageT = seconds;
  statusEl.textContent = text;
}
function burst(x, y, n, color, speed = 130, gravity = 340, size = 3) {
  for (let i = 0; i < n; i++) {
    const a = rand(-Math.PI, 0), v = rand(speed * 0.3, speed);
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: rand(0.4, 0.9), t: 0, color, size: rand(1.4, size), gravity });
  }
}
function ripple(x, y, max = 46, color = 'rgba(255,255,255,0.55)') {
  G.ripples.push({ x, y, r: 4, max, t: 0, color });
}
function floater(x, y, text, color = '#ffe9a8', size = 22) {
  G.floaters.push({ x, y, text, color, size, t: 0 });
}

// ------------------------------------------------------------- fish pick ---
function pickSpecies(depth) {
  let total = 0;
  const weights = SPECIES.map(sp => {
    const depthFit = Math.exp(-Math.pow((depth - sp.depth) / 0.24, 2));
    const timeFit = 0.25 + 0.75 * Math.exp(-Math.pow((G.dayT - sp.time) / 0.3, 2));
    const luck = sp.rarity >= 2 ? lureLuck() : 1;
    const w = RARITIES[sp.rarity].weight * (0.12 + depthFit) * timeFit * luck;
    total += w; return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) return SPECIES[i]; }
  return SPECIES[0];
}
function rollFish(depth) {
  const species = pickSpecies(depth);
  const skew = Math.pow(rng(), 1.7);                    // big ones are rare
  const kg = species.minKg + (species.maxKg - species.minKg) * skew;
  const value = Math.max(1, Math.round(kg * species.coinsPerKg * (0.9 + rng() * 0.25)));
  return { species, kg, value };
}

// ----------------------------------------------------------------- flow ---
function startDay() {
  G.dayT = 0.03; G.mode = 'idle'; G.overlay = null; G.bobber = null; G.hooked = null;
  G.catchCard = null; G.streak = 0; G.stats = freshStats();
  G.questDone = false;
  say(`Day ${G.day} on Heronmere Pond. The mist is lifting — cast when ready.`, 3.4);
}
function beginCharge() {
  if (G.mode !== 'idle') return;
  G.mode = 'charging'; G.power = 0; G.powerDir = 1;
}
function releaseCast() {
  if (G.mode !== 'charging') return;
  const tip = rodTip();
  const reach = (CAST_MAX_X - CAST_MIN_X) * castReach();
  const landX = clamp(CAST_MIN_X + (G.power / 100) * reach, CAST_MIN_X, CAST_MAX_X + 30);
  G.perfectCast = Math.abs(landX - G.aimX) < 42;
  G.castDepth = clamp((landX - CAST_MIN_X) / (CAST_MAX_X - CAST_MIN_X), 0, 1);
  const flight = 0.85 + G.power / 160;
  G.bobber = {
    x: tip.x, y: tip.y, landed: false, dip: 0, t: 0, flight,
    fromX: tip.x, fromY: tip.y, landX, peak: Math.min(tip.y, WATER_Y) - 120 - G.power * 1.1,
  };
  G.mode = 'flying';
  audio.cast();
}
function bobberLands() {
  const b = G.bobber;
  b.landed = true; b.x = b.landX; b.y = WATER_Y;
  ripple(b.x, WATER_Y + 3, 58); ripple(b.x, WATER_Y + 3, 30);
  burst(b.x, WATER_Y, 14, '#dff4ff', 110);
  audio.plop();
  if (G.perfectCast) { floater(b.x, WATER_Y - 46, 'Perfect cast!', '#ffe9a8', 24); G.streak += 0; }
  G.mode = 'waiting';
  const base = rand(2.6, 6.2) / lureSpeed() * (G.perfectCast ? 0.55 : 1);
  G.waitTimer = base;
  G.nibblesLeft = Math.floor(rand(0, 3));
  G.nibbleTimer = base * rand(0.35, 0.6);
}
function startBite() {
  G.mode = 'bite'; G.biteTimer = 0.95;
  ripple(G.bobber.x, WATER_Y + 3, 66, 'rgba(255,233,168,0.8)');
  burst(G.bobber.x, WATER_Y, 18, '#ffffff', 150);
  audio.bite();
  say('A bite! Click or press SPACE!', 1.2);
}
function hookFish() {
  const fish = rollFish(G.castDepth);
  const perfect = G.biteTimer > 0.6;
  G.hooked = {
    ...fish, perfect,
    dist: clamp(0.45 + G.castDepth * 0.5, 0.45, 0.95),
    tension: 34, surge: 0, surgeTimer: rand(1.6, 3.2),
    slackTimer: 0, overTimer: 0,
    x: G.bobber.x, y: WATER_Y + 16, leap: 0, leapTimer: rand(1.2, 2.6),
  };
  G.mode = 'fight';
  audio.hook();
  if (perfect) { G.perfects++; G.stats.perfects++; floater(G.bobber.x, WATER_Y - 70, 'PERFECT HOOK!', '#ffc857', 28); }
  say(`Hooked something ${fish.kg > 4 ? 'heavy' : fish.kg > 1.5 ? 'strong' : 'lively'}! Hold to reel, ease off on surges.`, 2.4);
}
function landFish() {
  const h = G.hooked;
  const streakBonus = G.streak >= 2 ? Math.round(h.value * 0.1 * G.streak) : 0;
  const totalValue = h.value + streakBonus;
  G.creel.push({ speciesId: h.species.id, kg: h.kg, value: totalValue });
  const entry = G.log[h.species.id];
  const isNew = entry.count === 0;
  entry.count++; entry.bestKg = Math.max(entry.bestKg, h.kg);
  G.streak++;
  G.stats.catches++; G.stats.speciesToday.add(h.species.id);
  G.stats.bestKg = Math.max(G.stats.bestKg, h.kg);
  G.stats.bestRarity = Math.max(G.stats.bestRarity, h.species.rarity);
  G.stats.creelValue = creelValue();
  G.catchCard = { species: h.species, kg: h.kg, value: totalValue, perfect: h.perfect, isNew, streakBonus, t: 0 };
  G.hooked = null; G.bobber = null; G.mode = 'caught';
  burst(anglerX() + 90, 400, 26, RARITIES[h.species.rarity].color, 170, 260, 4);
  audio.catchChime(h.species.rarity);
  checkQuest();
  say(`Caught a ${h.species.name} — ${h.kg.toFixed(2)} kg!`, 3);
}
function loseFish(reason) {
  G.hooked = null; G.bobber = null; G.mode = 'idle'; G.streak = 0;
  G.stats.escaped++;
  if (reason === 'snap') { audio.snap(); say('The line snapped! Ease off when it surges.', 2.8); }
  else { audio.escape(); say('It slipped the hook and melted into the green…', 2.8); }
}
function checkQuest() {
  if (G.questDone) return;
  const q = QUESTS[G.questIndex % QUESTS.length];
  G.stats.creelValue = creelValue();
  if (q.goal(G.stats)) {
    G.questDone = true;
    G.coins += q.reward; G.stats.earned += q.reward;
    floater(W / 2, 128, `Quest complete  +${q.reward} coins`, '#ffc857', 27);
    audio.questDone();
  }
}
function endDay() {
  G.mode = 'dayend'; G.bobber = null; G.hooked = null; G.overlay = null;
  audio.dayEnd();
  say('Dusk settles on Heronmere. Time to weigh the day.', 3);
}
function sellCreel() {
  if (!G.creel.length) { say('The creel is empty — catch something first.', 2); return; }
  const gain = Math.round(creelValue() * sellBonus());
  G.coins += gain; G.stats.earned += gain;
  floater(W / 2, 210, `Sold the catch  +${gain} coins`, '#ffe9a8', 30);
  G.creel = []; G.stats.creelValue = 0;
  audio.coin();
}
function buyUpgrade(index) {
  const track = SHOP[index];
  const tier = G.upgrades[track.id];
  if (tier >= 3) { say(`${track.name} is already the finest there is.`, 2); return; }
  const next = track.tiers[tier + 1];
  if (G.coins < next.price) { say(`Not enough coins for the ${next.name} (${next.price}). Sell fish first!`, 2.4); return; }
  G.coins -= next.price;
  G.upgrades[track.id]++;
  audio.buy();
  say(`Bought the ${next.name}. ${next.desc}`, 3);
}

// --------------------------------------------------------------- update ---
function update(dt) {
  G.t += dt;
  if (G.messageT > 0) G.messageT -= dt;
  G.shake = Math.max(0, G.shake - dt * 3);
  for (const c of G.clouds) { c.x += c.v * dt; if (c.x > W + 220) c.x = -220; }
  for (const s of G.shadows) {
    s.x += s.dir * s.v * dt; s.p += dt * 3;
    if (s.x < 405 || s.x > 1270) { Object.assign(s, newShadow()); s.x = s.dir > 0 ? 415 : 1265; }
  }
  if (rng() < dt * 0.12 && G.birds.length < 5) G.birds.push({ x: -30, y: rand(70, 200), v: rand(38, 62), p: rand(0, 9) });
  for (const b of G.birds) { b.x += b.v * dt; b.p += dt * 9; }
  G.birds = G.birds.filter(b => b.x < W + 40);
  for (const p of G.particles) { p.t += dt; p.vy += p.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const r of G.ripples) { r.t += dt; r.r = 4 + (r.max - 4) * ease(Math.min(1, r.t / 1.15)); }
  G.ripples = G.ripples.filter(r => r.t < 1.2);
  for (const f of G.floaters) f.t += dt;
  G.floaters = G.floaters.filter(f => f.t < 2.2);
  if (rng() < dt * 0.7) ripple(rand(460, 1240), WATER_Y + rand(6, 90), rand(18, 40), 'rgba(255,255,255,0.28)');
  if (SHOT) return;   // staged screenshot scenes hold their pose; only ambience moves

  if (G.paused || G.overlay || G.mode === 'title' || G.mode === 'dayend') return;

  if (!SHOT) {
    G.dayT += dt / DAY_SECONDS;
    if (G.dayT >= 1) { G.dayT = 1; endDay(); return; }
  }

  if (G.mode === 'charging') {
    G.power += G.powerDir * dt * 105;
    if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
  } else if (G.mode === 'flying') {
    const b = G.bobber; b.t += dt;
    const k = Math.min(1, b.t / b.flight);
    b.x = lerp(b.fromX, b.landX, k);
    b.y = lerp(b.fromY, WATER_Y, k) - Math.sin(k * Math.PI) * (WATER_Y - b.peak) * 0.62;
    if (k >= 1) bobberLands();
  } else if (G.mode === 'waiting') {
    const b = G.bobber;
    b.dip = Math.max(0, b.dip - dt * 2.2);
    G.waitTimer -= dt; G.nibbleTimer -= dt;
    if (G.nibbleTimer <= 0 && G.nibblesLeft > 0 && G.waitTimer > 0.5) {
      G.nibblesLeft--; b.dip = 1; ripple(b.x, WATER_Y + 3, 30); audio.nibble();
      G.nibbleTimer = rand(0.7, 1.5);
      say('…a nibble. Wait for the real bite.', 1.4);
    }
    if (G.waitTimer <= 0) startBite();
  } else if (G.mode === 'bite') {
    G.bobber.dip = 1.6;
    G.biteTimer -= dt;
    if (G.biteTimer <= 0) {
      G.bobber = null; G.mode = 'idle'; G.streak = 0;
      audio.escape(); say('Too slow — it took the bait and left a ripple.', 2.6);
    }
  } else if (G.mode === 'fight') {
    updateFight(dt);
  } else if (G.mode === 'caught') {
    G.catchCard.t += dt;
    if (G.catchCard.t > 3.6) { G.catchCard = null; G.mode = 'idle'; }
  }
}

function updateFight(dt) {
  const h = G.hooked;
  const strength = h.species.fight * (0.75 + Math.min(1, h.kg / 8) * 0.55);
  h.surgeTimer -= dt;
  if (h.surgeTimer <= 0 && h.surge <= 0) {
    h.surge = rand(0.9, 1.5);
    h.surgeTimer = rand(2.0, 3.8) / Math.sqrt(strength);
    audio.surge();
    burst(h.x, WATER_Y, 16, '#dff4ff', 150);
    say('It surges — ease off the reel!', 1.3);
  }
  h.surge = Math.max(0, h.surge - dt);
  const surging = h.surge > 0;
  if (G.holding) {
    const gain = (26 + strength * 17) * (surging ? 2.15 : 1);
    h.tension += gain * dt;
    h.dist -= dt * 0.115 * reelSpeed() * (surging ? 0.25 : 1) / Math.sqrt(strength);
    G.reelClickT -= dt;
    if (G.reelClickT <= 0) { audio.reelClick(); G.reelClickT = 0.09; }
    h.slackTimer = 0;
  } else {
    h.tension -= 46 * dt;
    h.dist += dt * 0.028 * strength * (surging ? 2.4 : 1);
    if (h.tension < 12) h.slackTimer += dt; else h.slackTimer = 0;
  }
  if (surging) h.tension += 13 * strength * dt;
  h.tension = clamp(h.tension, 0, tensionLimit() * 1.25);
  h.dist = clamp(h.dist, 0, 1.05);

  // The fish swims toward the dock as dist falls; it leaps when close.
  const targetX = lerp(anglerX() + 150, G.bobber ? G.bobber.x : 900, h.dist);
  h.x = lerp(h.x, targetX, Math.min(1, dt * 2.4));
  h.leapTimer -= dt;
  if (h.leapTimer <= 0 && h.dist < 0.55) { h.leap = 1; h.leapTimer = rand(1.6, 3.2); burst(h.x, WATER_Y, 20, '#ffffff', 180); }
  h.leap = Math.max(0, h.leap - dt * 1.7);
  h.y = WATER_Y + 14 - Math.sin(Math.min(1, 1 - h.leap) * Math.PI) * 74 * (h.leap > 0 ? 1 : 0);
  if (rng() < dt * 6) ripple(h.x, WATER_Y + 4, rand(24, 52));
  if (h.tension > tensionLimit() * 0.86) G.shake = Math.min(1, G.shake + dt * 2);

  if (h.tension >= tensionLimit()) {
    h.overTimer += dt;
    if (h.overTimer > 0.45) { burst(h.x, WATER_Y, 22, '#ffffff', 190); loseFish('snap'); return; }
  } else h.overTimer = Math.max(0, h.overTimer - dt * 2);
  if (h.slackTimer > 2.6 || h.dist >= 1.04) { loseFish('escape'); return; }
  if (h.dist <= 0.02) landFish();
}

// --------------------------------------------------------------- palette ---
// Sky/water colours keyed by dayT: dawn, morning, noon, afternoon, dusk.
const SKY_KEYS = [
  { t: 0.0, top: '#2e4a6b', mid: '#e8907c', low: '#ffd9a0', water: '#3d6b7d', deep: '#1d3d4d', sun: '#ffb36b', hill: '#3c5a63', tree: '#27473f' },
  { t: 0.22, top: '#5fa8cf', mid: '#a8d4e6', low: '#fdeec9', water: '#4d93a8', deep: '#26586e', sun: '#fff3c4', hill: '#5d8577', tree: '#35604c' },
  { t: 0.5, top: '#3f8fc4', mid: '#8fcbe8', low: '#e8f6f2', water: '#3f8fae', deep: '#1f5670', sun: '#fffbe0', hill: '#6b9a7d', tree: '#3d6b50' },
  { t: 0.78, top: '#4a7fb0', mid: '#e8b07c', low: '#ffd9a0', water: '#487f96', deep: '#244c5e', sun: '#ffcf87', hill: '#55755f', tree: '#2f5240' },
  { t: 1.0, top: '#232c52', mid: '#8a5a7d', low: '#f2996b', water: '#33566b', deep: '#16283a', sun: '#ff9a5c', hill: '#33454f', tree: '#1e3833' },
];
function hexRgb(hex) { return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]; }
function mixHex(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`;
}
function palette() {
  const t = clamp(G.dayT, 0, 1);
  let i = 0;
  while (i < SKY_KEYS.length - 2 && t > SKY_KEYS[i + 1].t) i++;
  const a = SKY_KEYS[i], b = SKY_KEYS[i + 1];
  const k = clamp((t - a.t) / (b.t - a.t), 0, 1);
  const out = {};
  for (const key of Object.keys(a)) if (key !== 't') out[key] = mixHex(a[key], b[key], k);
  return out;
}
const sunPos = () => {
  const a = Math.PI * (1 - clamp(G.dayT, 0, 1));      // east to west arc
  return { x: W / 2 + Math.cos(a) * 520, y: WATER_Y - 40 - Math.sin(a) * 330 };
};

// ---------------------------------------------------------------- render ---
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size, color = '#fff', align = 'left', weight = 600, font = 'Georgia, serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function panel(x, y, w, h, alpha = 0.88) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  rr(x, y, w, h, 18);
  ctx.fillStyle = `rgba(16,34,44,${alpha})`; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,233,168,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
}

function drawWorld() {
  const pal = palette();
  const sun = sunPos();
  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, pal.top); sky.addColorStop(0.62, pal.mid); sky.addColorStop(1, pal.low);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, WATER_Y + 2);
  // Sun + glow
  const glow = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 210);
  glow.addColorStop(0, 'rgba(255,230,170,0.75)'); glow.addColorStop(1, 'rgba(255,230,170,0)');
  ctx.fillStyle = glow; ctx.fillRect(sun.x - 220, sun.y - 220, 440, 440);
  ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, 7); ctx.fillStyle = pal.sun; ctx.fill();
  // Stars creep in at dusk
  if (G.dayT > 0.82) {
    ctx.fillStyle = `rgba(255,255,255,${(G.dayT - 0.82) * 3.4})`;
    for (let i = 0; i < 70; i++) {
      const sx = (i * 173.3) % W, sy = (i * 97.7) % 240;
      ctx.fillRect(sx, sy, 2, 2);
    }
  }
  // Clouds
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const c of G.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 62 * c.s, 17 * c.s, 0, 0, 7);
    ctx.ellipse(c.x - 38 * c.s, c.y + 6 * c.s, 40 * c.s, 13 * c.s, 0, 0, 7);
    ctx.ellipse(c.x + 42 * c.s, c.y + 5 * c.s, 44 * c.s, 14 * c.s, 0, 0, 7);
    ctx.fill();
  }
  // Birds
  ctx.strokeStyle = 'rgba(30,45,55,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const b of G.birds) {
    const flap = Math.sin(b.p) * 6;
    ctx.beginPath();
    ctx.moveTo(b.x - 13, b.y + flap); ctx.quadraticCurveTo(b.x - 4, b.y - 4, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 4, b.y - 4, b.x + 13, b.y + flap);
    ctx.stroke();
  }
  // Far hills, then the pine shore
  ctx.fillStyle = pal.hill;
  ctx.beginPath(); ctx.moveTo(0, WATER_Y);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, WATER_Y - 92 - Math.sin(x * 0.0042 + 1.3) * 52 - Math.sin(x * 0.011) * 18);
  ctx.lineTo(W, WATER_Y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = pal.tree;
  ctx.beginPath(); ctx.moveTo(0, WATER_Y);
  for (let x = 0; x <= W; x += 26) ctx.lineTo(x, WATER_Y - 34 - Math.abs(Math.sin(x * 0.021 + 0.7)) * 46 - Math.sin(x * 0.003) * 14);
  ctx.lineTo(W, WATER_Y); ctx.closePath(); ctx.fill();
  // Individual pines along the shore
  for (let i = 0; i < 46; i++) {
    const x = (i * 137.5 + 30) % W;
    const hgt = 44 + ((i * 53) % 40);
    if (x < 400 && i % 3) continue;                    // keep the dock clearing open
    drawPine(x, WATER_Y - 6, hgt, pal.tree);
  }
  // A heron standing in the shallows, far right — the pond's landlord
  drawHeron(1172, WATER_Y + 8);

  // Water
  const water = ctx.createLinearGradient(0, WATER_Y, 0, H);
  water.addColorStop(0, pal.water); water.addColorStop(1, pal.deep);
  ctx.fillStyle = water; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // Sun glitter path
  for (let i = 0; i < 90; i++) {
    const row = i / 90, y = WATER_Y + 8 + row * (H - WATER_Y - 22);
    const spread = 26 + row * 190;
    const x = sun.x + Math.sin(i * 12.9898) * spread + Math.sin(G.t * 1.6 + i) * 7;
    ctx.fillStyle = `rgba(255,236,190,${0.34 - row * 0.2})`;
    ctx.fillRect(x, y, 16 + row * 46, 2.4);
  }
  // Drifting light lines
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 26; i++) {
    const y = WATER_Y + 14 + ((i * 67) % (H - WATER_Y - 30));
    const x = ((i * 211 + G.t * (6 + (i % 5) * 3)) % (W + 160)) - 80;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 34 + (i % 4) * 16, y); ctx.stroke();
  }
  // Fish shadows under the surface
  for (const s of G.shadows) drawFishShape(s.x, s.y, s.size, s.dir, s.species, { shadow: true, wiggle: Math.sin(s.p) });
  // Lily pads + a lotus or two
  for (let i = 0; i < 9; i++) {
    const x = 500 + ((i * 173) % 720), y = WATER_Y + 40 + ((i * 89) % 150);
    ctx.fillStyle = 'rgba(64,120,74,0.85)';
    ctx.beginPath(); ctx.ellipse(x, y, 26, 8, 0, 0.35, Math.PI * 2 - 0.35); ctx.lineTo(x, y); ctx.fill();
    if (i % 3 === 0) {
      ctx.fillStyle = '#f2a7c3';
      for (let p = -1; p <= 1; p++) { ctx.beginPath(); ctx.ellipse(x + p * 7, y - 6, 5.5, 9, p * 0.5, 0, 7); ctx.fill(); }
    }
  }
  // Ripples
  for (const r of G.ripples) {
    ctx.strokeStyle = r.color; ctx.lineWidth = 2;
    ctx.globalAlpha = 1 - r.t / 1.2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.3, 0, 0, 7); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  drawDockAndAngler(pal);
  // Reeds in the near corners
  drawReeds(26, H - 6, 15); drawReeds(W - 40, H - 4, 17); drawReeds(408, H - 2, 8);
  // Fireflies at dusk
  if (G.dayT > 0.8) {
    for (const f of G.fireflies) {
      const a = (0.35 + 0.65 * Math.abs(Math.sin(G.t * 1.4 + f.p))) * (G.dayT - 0.8) * 5;
      ctx.fillStyle = `rgba(255,240,160,${clamp(a, 0, 0.95)})`;
      ctx.beginPath(); ctx.arc(f.x + Math.sin(G.t + f.p) * 16, f.y + Math.cos(G.t * 0.8 + f.p) * 10, 2.6, 0, 7); ctx.fill();
    }
  }
  // Particles
  for (const p of G.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPine(x, baseY, hgt, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const wdt = hgt * (0.52 - i * 0.13), y = baseY - hgt * (0.32 + i * 0.3);
    ctx.beginPath();
    ctx.moveTo(x - wdt / 2, y); ctx.lineTo(x, y - hgt * 0.42); ctx.lineTo(x + wdt / 2, y);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillRect(x - 2.5, baseY - hgt * 0.34, 5, hgt * 0.34);
}
function drawHeron(x, y) {
  ctx.strokeStyle = '#42586b'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3, y - 44); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 12, y); ctx.lineTo(x + 8, y - 42); ctx.stroke();
  ctx.fillStyle = '#7d99ad';
  ctx.beginPath(); ctx.ellipse(x + 2, y - 54, 30, 15, -0.18, 0, 7); ctx.fill();
  ctx.strokeStyle = '#7d99ad'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(x + 24, y - 60); ctx.quadraticCurveTo(x + 40, y - 84, x + 34, y - 100); ctx.stroke();
  ctx.fillStyle = '#8faabd';
  ctx.beginPath(); ctx.arc(x + 34, y - 102, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8a33d';
  ctx.beginPath(); ctx.moveTo(x + 40, y - 104); ctx.lineTo(x + 66, y - 98); ctx.lineTo(x + 40, y - 97); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1d2b36'; ctx.beginPath(); ctx.arc(x + 36, y - 104, 1.8, 0, 7); ctx.fill();
}
function drawReeds(x, baseY, count) {
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const rx = x + ((i * 37) % 90) - 30;
    const hgt = 90 + ((i * 61) % 110);
    const sway = Math.sin(G.t * 1.1 + i * 1.7) * 7;
    ctx.strokeStyle = i % 3 ? '#3d6b4a' : '#54855a'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(rx, baseY);
    ctx.quadraticCurveTo(rx + sway * 0.4, baseY - hgt * 0.6, rx + sway, baseY - hgt); ctx.stroke();
    if (i % 4 === 0) { ctx.fillStyle = '#6b4a2f'; rr(rx + sway - 3.4, baseY - hgt - 22, 7, 30, 3.5); ctx.fill(); }
  }
}

function drawDockAndAngler(pal) {
  const deckY = WATER_Y - 16;
  // Posts + deck
  ctx.fillStyle = '#5a4030';
  for (const px of [46, 170, 294, 392]) ctx.fillRect(px, deckY, 13, 92);
  ctx.fillStyle = '#7a5a40';
  ctx.fillRect(0, deckY, 428, 15);
  ctx.fillStyle = '#8a6a4c';
  for (let x = 4; x < 428; x += 44) ctx.fillRect(x, deckY + 2, 38, 11);
  ctx.strokeStyle = 'rgba(60,40,24,0.55)'; ctx.lineWidth = 1.4;
  for (let x = 4; x < 428; x += 44) { ctx.beginPath(); ctx.moveTo(x, deckY + 2); ctx.lineTo(x, deckY + 13); ctx.stroke(); }
  // Tackle box, bucket and the creel waiting for fish
  ctx.fillStyle = '#b3543e'; rr(84, deckY - 30, 52, 30, 5); ctx.fill();
  ctx.fillStyle = '#8f4030'; rr(84, deckY - 36, 52, 11, 5); ctx.fill();
  ctx.fillStyle = '#d9d3c3'; ctx.fillRect(104, deckY - 30, 12, 8);
  ctx.fillStyle = '#5d7d8a';
  ctx.beginPath(); ctx.moveTo(368, deckY - 34); ctx.lineTo(402, deckY - 34); ctx.lineTo(397, deckY); ctx.lineTo(373, deckY); ctx.closePath(); ctx.fill();
  if (G.creel.length) {
    const tail = SPECIES.find(s => s.id === G.creel[G.creel.length - 1].speciesId);
    drawFishShape(386, deckY - 38, 30, -1, tail, { wiggle: Math.sin(G.t * 7) * 0.7 });
  }
  // Lantern on a post, lit as the light fades
  ctx.fillStyle = '#4a3527'; ctx.fillRect(414, deckY - 108, 8, 108);
  const lit = clamp((G.dayT - 0.62) * 2.6, 0, 1) + clamp((0.16 - G.dayT) * 5, 0, 0.8);
  if (lit > 0.03) {
    const lg = ctx.createRadialGradient(418, deckY - 122, 4, 418, deckY - 122, 96);
    lg.addColorStop(0, `rgba(255,205,110,${0.55 * lit})`); lg.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = lg; ctx.fillRect(322, deckY - 218, 192, 192);
  }
  ctx.fillStyle = '#2e2a26'; rr(406, deckY - 140, 24, 34, 4); ctx.fill();
  ctx.fillStyle = lit > 0.03 ? '#ffd98a' : '#8a94a0'; rr(411, deckY - 134, 14, 22, 3); ctx.fill();

  // ---- the angler ----
  const ax = anglerX(), feetY = deckY;
  const bob = Math.sin(G.t * 1.7) * 1.6;
  const lean = G.mode === 'fight' ? -0.13 - (G.hooked ? G.hooked.tension / 900 : 0)
    : G.mode === 'charging' ? -0.1 - G.power / 700 : 0.03;
  ctx.save();
  ctx.translate(ax, feetY); ctx.rotate(lean);
  // boots + legs (waders)
  ctx.fillStyle = '#3f5a4a';
  ctx.fillRect(-13, -58 + bob * 0.3, 11, 58); ctx.fillRect(4, -58 + bob * 0.3, 11, 58);
  ctx.fillStyle = '#2c2c2c';
  ctx.fillRect(-16, -9, 17, 9); ctx.fillRect(3, -9, 17, 9);
  // coat
  ctx.fillStyle = '#c96f3f';
  rr(-19, -122 + bob, 40, 70, 13); ctx.fill();
  ctx.fillStyle = '#b55f33'; rr(-19, -76 + bob, 40, 10, 4); ctx.fill();
  ctx.fillStyle = '#e8dcc3'; rr(-6, -118 + bob, 14, 30, 5); ctx.fill();   // shirt front
  // head + hat
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(3, -140 + bob, 15, 0, 7); ctx.fill();
  ctx.fillStyle = '#7a5a35';
  ctx.beginPath(); ctx.ellipse(3, -150 + bob, 26, 7, 0, 0, 7); ctx.fill();
  rr(-13, -170 + bob, 32, 22, 8); ctx.fill();
  ctx.fillStyle = '#b3543e'; ctx.fillRect(-13, -154 + bob, 32, 6);
  ctx.fillStyle = '#2c2c2c'; ctx.beginPath(); ctx.arc(11, -140 + bob, 2.1, 0, 7); ctx.fill();
  ctx.strokeStyle = '#a86a48'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(9, -133 + bob, 5, 0.15, 1.5); ctx.stroke();
  // scarf tail in the breeze
  ctx.strokeStyle = '#4a7d8a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-8, -124 + bob);
  ctx.quadraticCurveTo(-30, -118 + bob + Math.sin(G.t * 2.6) * 5, -42, -100 + bob + Math.sin(G.t * 2.6 + 1) * 8);
  ctx.stroke();
  ctx.restore();

  // Arms + rod (drawn unrotated so the tip math stays honest)
  const tip = rodTip();
  const handX = ax + 26, handY = feetY - 104 + bob;
  const gripX = ax + 2, gripY = feetY - 92 + bob;
  ctx.strokeStyle = '#b55f33'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax + 8, feetY - 112 + bob); ctx.lineTo(handX, handY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax + 2, feetY - 108 + bob); ctx.lineTo(gripX, gripY); ctx.stroke();
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(handX, handY, 6.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(gripX, gripY, 6.5, 0, 7); ctx.fill();
  const rodColors = ['#a8875a', '#8a6a42', '#3a4148', '#5d4a7d'];
  ctx.strokeStyle = rodColors[rodTier()]; ctx.lineWidth = 4.6;
  ctx.beginPath(); ctx.moveTo(gripX - 14, gripY + 8);
  ctx.quadraticCurveTo((gripX + tip.x) / 2, Math.min(gripY, tip.y) - 26, tip.x, tip.y);
  ctx.stroke();
  // Reel
  ctx.fillStyle = '#c9c2b2'; ctx.beginPath(); ctx.arc(handX - 4, handY + 12, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#6b6252'; ctx.beginPath(); ctx.arc(handX - 4, handY + 12, 3.6, 0, 7); ctx.fill();

  drawLineAndBobber(tip);
}

function drawLineAndBobber(tip) {
  const b = G.bobber;
  ctx.lineWidth = 1.7;
  if (!b) {
    // Idle line hangs from the tip with the lure swinging gently
    const sway = Math.sin(G.t * 1.9) * 9;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(tip.x + 16 + sway, tip.y + 74, tip.x + 8 + sway, tip.y + 128);
    ctx.stroke();
    ctx.fillStyle = '#e0654a';
    ctx.beginPath(); ctx.arc(tip.x + 8 + sway, tip.y + 132, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(tip.x + 8 + sway, tip.y + 129, 2.4, 0, 7); ctx.fill();
    return;
  }
  const target = G.mode === 'fight' && G.hooked ? { x: G.hooked.x, y: Math.min(G.hooked.y, WATER_Y + 4) } : b;
  const sag = G.mode === 'fight' ? 8 : 46;
  ctx.strokeStyle = G.mode === 'fight' && G.hooked && G.hooked.tension > tensionLimit() * 0.8
    ? 'rgba(255,120,100,0.95)' : 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + target.x) / 2, Math.max(tip.y, target.y) + sag, target.x, target.y - 4);
  ctx.stroke();
  if (G.mode !== 'fight') {
    const dipY = b.landed ? Math.sin(G.t * 2.3) * 2.4 + b.dip * 9 : 0;
    ctx.fillStyle = '#e0654a';
    ctx.beginPath(); ctx.arc(b.x, b.y - 3 + dipY, 7, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff8ec';
    ctx.beginPath(); ctx.arc(b.x, b.y - 3 + dipY, 7, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = '#8a4a35'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(b.x, b.y - 10 + dipY); ctx.lineTo(b.x, b.y - 19 + dipY); ctx.stroke();
    ctx.fillStyle = '#ffc857'; ctx.beginPath(); ctx.arc(b.x, b.y - 21 + dipY, 3, 0, 7); ctx.fill();
  }
}

// One fish painter for shadows, the fight, the catch card and the log book.
// size = body length in px; dir = 1 faces right, -1 faces left.
function drawFishShape(x, y, size, dir, sp, opts = {}) {
  const wig = opts.wiggle ?? Math.sin(G.t * 6) * 0.5;
  const L = size, Hh = size * 0.30;
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir, 1); ctx.rotate(opts.tilt || 0);
  if (opts.shadow) ctx.globalAlpha = 0.3;
  if (opts.silhouette) ctx.globalAlpha = 0.65;
  const body = opts.silhouette ? '#22333f' : opts.shadow ? '#17303e' : sp.body;
  const belly = opts.silhouette || opts.shadow ? body : sp.belly;
  const fin = opts.silhouette || opts.shadow ? body : sp.fin;
  if (!opts.shadow && !opts.silhouette && sp.pattern === 'glow') {
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, L * 0.85);
    g.addColorStop(0, 'rgba(180,240,255,0.5)'); g.addColorStop(1, 'rgba(180,240,255,0)');
    ctx.fillStyle = g; ctx.fillRect(-L, -L * 0.7, L * 2, L * 1.4);
  }
  // Tail, wagging
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0);
  ctx.quadraticCurveTo(-L * 0.6, -Hh * 0.62 + wig * 7, -L * 0.66, -Hh * 1.05 + wig * 10);
  ctx.quadraticCurveTo(-L * 0.56, wig * 6, -L * 0.66, Hh * 1.05 + wig * 10);
  ctx.quadraticCurveTo(-L * 0.6, Hh * 0.62 + wig * 7, -L * 0.42, 0);
  ctx.fill();
  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(-L * 0.18, -Hh * 0.82);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 1.32, L * 0.24, -Hh * 0.78);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 0.6, -L * 0.18, -Hh * 0.82);
  ctx.fill();
  // Body
  const grad = ctx.createLinearGradient(0, -Hh, 0, Hh);
  grad.addColorStop(0, body); grad.addColorStop(0.72, body); grad.addColorStop(1, belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-L * 0.48, 0);
  ctx.quadraticCurveTo(-L * 0.1, -Hh * 1.06, L * 0.34, -Hh * 0.52);
  ctx.quadraticCurveTo(L * 0.56, -Hh * 0.12, L * 0.56, 0);
  ctx.quadraticCurveTo(L * 0.56, Hh * 0.3, L * 0.3, Hh * 0.62);
  ctx.quadraticCurveTo(-L * 0.12, Hh * 1.02, -L * 0.48, 0);
  ctx.fill();
  if (!opts.shadow && !opts.silhouette) {
    ctx.save();
    ctx.clip();
    if (sp.pattern === 'stripes') {
      ctx.fillStyle = 'rgba(70,40,20,0.4)';
      for (let i = 0; i < 5; i++) ctx.fillRect(-L * 0.34 + i * L * 0.17, -Hh, L * 0.07, Hh * 2);
    } else if (sp.pattern === 'spots') {
      ctx.fillStyle = 'rgba(40,50,40,0.45)';
      for (let i = 0; i < 16; i++) {
        const sx = -L * 0.4 + ((i * 47) % 80) / 100 * L, sy = -Hh * 0.7 + ((i * 31) % 60) / 100 * Hh;
        ctx.beginPath(); ctx.arc(sx, sy, 2.6 + (i % 3), 0, 7); ctx.fill();
      }
    } else if (sp.pattern === 'scales') {
      ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 1.6;
      for (let rI = 0; rI < 3; rI++) for (let cI = 0; cI < 7; cI++) {
        ctx.beginPath();
        ctx.arc(-L * 0.36 + cI * L * 0.13 + (rI % 2) * 6, -Hh * 0.45 + rI * Hh * 0.45, L * 0.075, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
    } else if (sp.pattern === 'patches') {
      ctx.fillStyle = sp.fin;
      ctx.beginPath(); ctx.ellipse(-L * 0.12, -Hh * 0.35, L * 0.17, Hh * 0.5, 0.4, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(L * 0.3, Hh * 0.25, L * 0.13, Hh * 0.42, -0.3, 0, 7); ctx.fill();
    } else if (sp.pattern === 'ridges') {
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      for (let i = 0; i < 7; i++) {
        const rx = -L * 0.36 + i * L * 0.13;
        ctx.beginPath(); ctx.moveTo(rx, -Hh * 0.72); ctx.lineTo(rx + 5, -Hh * 1.02); ctx.lineTo(rx + 10, -Hh * 0.7); ctx.fill();
      }
    } else if (sp.pattern === 'glow') {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-L * 0.34 + i * L * 0.15, Math.sin(i * 2.2) * Hh * 0.3, 2.4, 0, 7); ctx.fill(); }
    }
    ctx.restore();
    // Pectoral fin, gill, eye, mouth
    ctx.fillStyle = fin;
    ctx.globalAlpha *= 0.85; ctx.beginPath(); ctx.ellipse(L * 0.12, Hh * 0.42, L * 0.07, Hh * 0.3, 0.7 + wig * 0.3, 0, 7); ctx.fill(); ctx.globalAlpha = opts.silhouette ? 0.65 : opts.shadow ? 0.3 : 1;
    ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(L * 0.3, 0, Hh * 0.62, -1.1, 1.1); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(L * 0.4, -Hh * 0.22, clamp(L * 0.045, 3, 7.5), 0, 7); ctx.fill();
    ctx.fillStyle = '#16222c'; ctx.beginPath(); ctx.arc(L * 0.42, -Hh * 0.22, clamp(L * 0.026, 1.8, 4.4), 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(L * 0.5, Hh * 0.16, L * 0.05, 0.4, 2.2); ctx.stroke();
    if (sp.whiskers) {
      ctx.strokeStyle = 'rgba(230,230,240,0.85)'; ctx.lineWidth = 2;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(L * 0.52, Hh * 0.1);
        ctx.quadraticCurveTo(L * 0.72, Hh * (0.1 + s * 0.35), L * 0.86, Hh * (0.05 + s * 0.6));
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------- HUD ---
function drawCoin(x, y, r = 10) {
  ctx.fillStyle = '#ffc857'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c98f1f'; ctx.lineWidth = 2; ctx.stroke();
  text('c', x, y + 0.5, r * 1.15, '#8a5f10', 'center', 800);
}
function drawHUD() {
  // Top bar
  ctx.fillStyle = 'rgba(13,30,40,0.72)'; ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = 'rgba(255,233,168,0.35)'; ctx.fillRect(0, 56, W, 1.6);
  text('STILLWATER', 22, 29, 24, '#ffe9a8', 'left', 800);
  text(`Day ${G.day}`, 196, 29, 19, '#cfe3dd', 'left', 600);
  // Day clock: a dawn-to-dusk bar with a travelling sun dot
  const phase = G.dayT < 0.14 ? 'Dawn' : G.dayT < 0.4 ? 'Morning' : G.dayT < 0.62 ? 'Midday' : G.dayT < 0.86 ? 'Afternoon' : 'Dusk';
  text(phase, 292, 29, 17, '#fff', 'left', 700);
  const barX = 386, barW = 216;
  const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  barGrad.addColorStop(0, '#e8907c'); barGrad.addColorStop(0.5, '#8fcbe8'); barGrad.addColorStop(1, '#8a5a7d');
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(barX, 22, barW, 13, 6); ctx.fill();
  ctx.fillStyle = barGrad; rr(barX, 22, barW * clamp(G.dayT, 0, 1), 13, 6); ctx.fill();
  ctx.fillStyle = '#ffc857';
  ctx.beginPath(); ctx.arc(barX + barW * clamp(G.dayT, 0, 1), 28.5, 8, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c98f1f'; ctx.lineWidth = 2; ctx.stroke();
  // Coins, creel, catches, streak
  drawCoin(648, 28);
  text(`${G.coins}`, 666, 29, 21, '#ffe9a8', 'left', 800);
  text(`Creel ${G.creel.length} fish · ${creelValue()}c`, 748, 29, 18, '#cfe3dd', 'left', 600);
  text(`Caught today ${G.stats.catches}`, 1002, 29, 18, '#cfe3dd', 'left', 600);
  if (G.streak >= 2) text(`Streak ×${G.streak}`, 1186, 29, 18, '#ffc857', 'left', 800);
  // Quest ribbon
  const q = QUESTS[G.questIndex % QUESTS.length];
  ctx.fillStyle = 'rgba(13,30,40,0.6)'; rr(22, 68, 470, 36, 10); ctx.fill();
  text(G.questDone ? 'Quest done — fine angling!' : `Quest: ${q.text}  (+${q.reward}c)`,
    38, 87, 16.5, G.questDone ? '#7fd08a' : '#f2e8cf', 'left', 600);
  // Context hint, bottom centre
  const hints = {
    idle: 'Move mouse to aim · HOLD click / SPACE to charge · A/D change spot · L log · B shop',
    charging: 'Release to cast — land it on the ring for a perfect cast!',
    flying: '…',
    waiting: 'Wait for the bite… (click early and you will scare it)',
    bite: 'NOW! Click or press SPACE to hook!',
    fight: 'HOLD to reel · RELEASE when it surges · watch the tension!',
    caught: 'Lovely. Click to cast again.',
  };
  if (hints[G.mode] && !G.overlay) {
    ctx.fillStyle = 'rgba(13,30,40,0.62)';
    const label = hints[G.mode];
    ctx.font = '600 17px Georgia, serif';
    const wdt = ctx.measureText(label).width + 44;
    rr(W / 2 - wdt / 2, H - 46, wdt, 34, 10); ctx.fill();
    text(label, W / 2, H - 28, 17, '#f2e8cf', 'center', 600);
  }
  // Message toast
  if (G.messageT > 0 && G.mode !== 'title') {
    ctx.globalAlpha = clamp(G.messageT, 0, 1);
    ctx.font = '700 21px Georgia, serif';
    const wdt = ctx.measureText(G.message).width + 52;
    ctx.fillStyle = 'rgba(13,30,40,0.78)';
    rr(W / 2 - wdt / 2, 116, wdt, 42, 12); ctx.fill();
    text(G.message, W / 2, 138, 21, '#fff4d6', 'center', 700);
    ctx.globalAlpha = 1;
  }
  // Floaters
  for (const f of G.floaters) {
    ctx.globalAlpha = 1 - f.t / 2.2;
    text(f.text, f.x, f.y - f.t * 44, f.size, f.color, 'center', 800);
    ctx.globalAlpha = 1;
  }
  if (G.paused) {
    ctx.fillStyle = 'rgba(8,18,26,0.55)'; ctx.fillRect(0, 0, W, H);
    text('Paused — the pond waits.', W / 2, H / 2 - 16, 40, '#ffe9a8', 'center', 800);
    text('Press P to resume', W / 2, H / 2 + 30, 20, '#cfe3dd', 'center', 600);
  }
}

function drawAimAndPower() {
  if (G.mode === 'idle' || G.mode === 'charging') {
    // Aim ring on the water + depth label
    const depth = clamp((G.aimX - CAST_MIN_X) / (CAST_MAX_X - CAST_MIN_X), 0, 1);
    const zone = depth < 0.3 ? 'Shallows' : depth < 0.62 ? 'Weed beds' : depth < 0.85 ? 'Deep water' : 'The drop-off';
    ctx.strokeStyle = 'rgba(255,233,168,0.9)'; ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.ellipse(G.aimX, WATER_Y + 8, 44, 13, 0, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    text(zone, G.aimX, WATER_Y - 20, 16, '#ffe9a8', 'center', 700);
    text(SPOT_NAMES[G.spot], anglerX(), WATER_Y + 34, 15, 'rgba(255,255,255,0.85)', 'center', 600);
  }
  if (G.mode === 'charging') {
    const x = W / 2 - 190, y = H - 108, w = 380, h = 26;
    panel(x - 16, y - 40, w + 32, 92, 0.8);
    text('CAST POWER', W / 2, y - 20, 16, '#ffe9a8', 'center', 800);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(x, y, w, h, 8); ctx.fill();
    // Sweet spot: the power that lands on the aim ring
    const reach = (CAST_MAX_X - CAST_MIN_X) * castReach();
    const sweet = clamp((G.aimX - CAST_MIN_X) / reach, 0, 1);
    ctx.fillStyle = 'rgba(127,208,138,0.85)';
    ctx.fillRect(x + (sweet - 0.055) * w, y, 0.11 * w, h);
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#7fd08a'); grad.addColorStop(0.65, '#ffc857'); grad.addColorStop(1, '#e0654a');
    ctx.fillStyle = grad; rr(x, y, w * G.power / 100, h, 8); ctx.fill();
    text(`${Math.round(G.power)}%`, W / 2, y + h + 20, 17, '#fff', 'center', 800);
  }
  if (G.mode === 'bite') {
    const b = G.bobber;
    const bounce = Math.abs(Math.sin(G.t * 10)) * 10;
    ctx.fillStyle = '#ffc857';
    ctx.beginPath(); ctx.arc(b.x, WATER_Y - 74 - bounce, 24, 0, 7); ctx.fill();
    ctx.strokeStyle = '#8a5f10'; ctx.lineWidth = 3; ctx.stroke();
    text('!', b.x, WATER_Y - 72 - bounce, 34, '#5c3d08', 'center', 900);
  }
}

function drawFightUI() {
  const h = G.hooked;
  if (!h) return;
  // The fish itself, thrashing at the surface
  const size = clamp(56 + h.kg * 6.5, 60, 132) * Math.min(h.species.len, 1.28);
  const inWater = h.y >= WATER_Y - 6;
  drawFishShape(h.x, h.y, size, -1, h.species, { wiggle: Math.sin(G.t * 11) * 0.9, tilt: h.leap > 0 ? -0.34 : Math.sin(G.t * 7) * 0.12 });
  if (inWater && rng() < 0.5) burst(h.x + rand(-30, 30), WATER_Y, 2, '#eaf7ff', 120);
  // Panel: mystery fish, distance + tension
  const x = W / 2 - 300, y = H - 150, w = 600, hgt = 96;
  panel(x, y, w, hgt, 0.82);
  const known = G.log[h.species.id].count > 0;
  text(known ? h.species.name : 'Something is on the line…', x + 26, y + 26, 21, RARITIES[h.species.rarity].color, 'left', 800);
  text(h.surge > 0 ? 'SURGE! Ease off!' : G.holding ? 'Reeling…' : 'Hold to reel',
    x + w - 26, y + 26, 18, h.surge > 0 ? '#ff9a7c' : '#cfe3dd', 'right', 800);
  // Distance bar
  text('Distance', x + 26, y + 54, 14, '#9db8ad', 'left', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(x + 110, y + 46, w - 150, 15, 7); ctx.fill();
  ctx.fillStyle = '#5fb6e8'; rr(x + 110, y + 46, (w - 150) * (1 - clamp(h.dist, 0, 1)), 15, 7); ctx.fill();
  text('dock', x + w - 40, y + 54, 13, '#9db8ad', 'right', 600);
  // Tension bar with green zone and snap limit
  text('Tension', x + 26, y + 82, 14, '#9db8ad', 'left', 700);
  const tx = x + 110, tw = w - 150;
  ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(tx, y + 74, tw, 15, 7); ctx.fill();
  ctx.fillStyle = 'rgba(127,208,138,0.5)'; ctx.fillRect(tx + tw * 0.18, y + 74, tw * 0.5, 15);
  const frac = clamp(h.tension / (tensionLimit() * 1.18), 0, 1);
  ctx.fillStyle = frac > 0.78 ? '#e0654a' : frac > 0.6 ? '#ffc857' : '#7fd08a';
  rr(tx, y + 74, tw * frac, 15, 7); ctx.fill();
  const limitX = tx + tw * (tensionLimit() / (tensionLimit() * 1.18));
  ctx.strokeStyle = '#ff6b57'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(limitX, y + 70); ctx.lineTo(limitX, y + 93); ctx.stroke();
  text('snap!', limitX, y + 62, 12.5, '#ff9a7c', 'center', 800);
}

// -------------------------------------------------------------- overlays ---
function drawTitle() {
  ctx.fillStyle = 'rgba(10,24,34,0.34)'; ctx.fillRect(0, 0, W, H);
  const y0 = 118;
  text('S T I L L W A T E R', W / 2, y0, 84, '#fff4d6', 'center', 900);
  text('A day at Heronmere Pond', W / 2, y0 + 58, 30, '#ffe9a8', 'center', 600);
  panel(W / 2 - 360, y0 + 96, 720, 252, 0.82);
  const lines = [
    ['Aim', 'move the mouse over the water — shallows, weed beds, the drop-off'],
    ['Cast', 'HOLD click or SPACE to charge, release to land on the ring'],
    ['Hook', 'wait through the nibbles, then click the instant it bites'],
    ['Reel', 'HOLD to wind in, RELEASE through surges or the line snaps'],
    ['Day', 'fill the creel, mind the quest, sell up and upgrade your tackle'],
  ];
  lines.forEach(([k, v], i) => {
    text(k, W / 2 - 318, y0 + 136 + i * 40, 20, '#ffc857', 'left', 800);
    text(v, W / 2 - 238, y0 + 136 + i * 40, 19.5, '#eef4ee', 'left', 500);
  });
  const pulse = 0.72 + Math.sin(G.t * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  text('Click or press ENTER to start fishing', W / 2, y0 + 398, 27, '#ffffff', 'center', 800);
  ctx.globalAlpha = 1;
  text('14 species · catch log (L) · tackle shop (B) · help (H) · mute (M) · pause (P)',
    W / 2, H - 30, 16.5, 'rgba(255,255,255,0.85)', 'center', 600);
}

function drawCatchCard() {
  const c = G.catchCard;
  if (!c) return;
  const k = ease(Math.min(1, c.t / 0.45));
  const w = 560, h = 330, x = W / 2 - w / 2, y = 150 + (1 - k) * 46;
  ctx.save(); ctx.globalAlpha = k;
  panel(x, y, w, h, 0.92);
  const rarity = RARITIES[c.species.rarity];
  text(c.isNew ? 'NEW SPECIES!' : 'CAUGHT!', W / 2, y + 42, 21, rarity.color, 'center', 900);
  text(c.species.name, W / 2, y + 84, 42, '#fff4d6', 'center', 900);
  text(`${rarity.name} · ${c.kg.toFixed(2)} kg · worth ${c.value} coins${c.perfect ? ' · perfect hook' : ''}${c.streakBonus ? ` · streak +${c.streakBonus}` : ''}`,
    W / 2, y + 122, 19, '#cfe3dd', 'center', 600);
  const flop = Math.sin(G.t * 9) * 0.14;
  drawFishShape(W / 2, y + 196, clamp(120 + c.kg * 13, 130, 300) * c.species.len * 0.82, 1, c.species,
    { wiggle: Math.sin(G.t * 10), tilt: flop });
  text(`“${c.species.blurb}”`, W / 2, y + 272, 17.5, '#a8c4bb', 'center', 500);
  text(`In the creel: ${G.creel.length} fish worth ${creelValue()} coins · caught today: ${G.stats.catches}`,
    W / 2, y + 302, 16.5, '#ffe9a8', 'center', 700);
  ctx.restore();
}

function drawLog() {
  ctx.fillStyle = 'rgba(8,18,26,0.62)'; ctx.fillRect(0, 0, W, H);
  const x = 90, y = 64, w = W - 180, h = H - 128;
  panel(x, y, w, h, 0.94);
  const found = SPECIES.filter(s => G.log[s.id].count > 0).length;
  text('The Heronmere Log Book', x + 36, y + 40, 34, '#fff4d6', 'left', 900);
  text(`${found} of ${SPECIES.length} species · creel ${G.creel.length} fish worth ${creelValue()} coins · purse ${G.coins} coins`,
    x + w - 36, y + 42, 18, '#ffe9a8', 'right', 700);
  text('Fish keep hours and depths: dawn trout rise in the mist, catfish wait for dusk, legends live deep.',
    x + 36, y + 72, 16.5, '#a8c4bb', 'left', 500);
  const cols = 4, cw = (w - 72) / cols, ch = 112;
  SPECIES.forEach((sp, i) => {
    const cx = x + 36 + (i % cols) * cw, cy = y + 90 + Math.floor(i / cols) * ch;
    const entry = G.log[sp.id];
    ctx.fillStyle = entry.count ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)';
    rr(cx + 5, cy + 5, cw - 10, ch - 10, 12); ctx.fill();
    ctx.strokeStyle = RARITIES[sp.rarity].color + '88'; ctx.lineWidth = 1.4; ctx.stroke();
    drawFishShape(cx + cw / 2, cy + 38, 104 * Math.min(sp.len, 1.18), 1, sp,
      entry.count ? { wiggle: Math.sin(G.t * 5 + i) * 0.5 } : { silhouette: true, wiggle: 0 });
    text(entry.count ? sp.name : '???', cx + cw / 2, cy + 76, 17.5,
      entry.count ? '#fff4d6' : '#7d94a0', 'center', 800);
    text(entry.count ? `${RARITIES[sp.rarity].name} · caught ${entry.count} · best ${entry.bestKg.toFixed(2)} kg`
      : `${RARITIES[sp.rarity].name} · not yet caught`,
      cx + cw / 2, cy + 96, 13.5, RARITIES[sp.rarity].color, 'center', 600);
  });
  text('Press L or ESC to close · B for the tackle shop', W / 2, y + h - 24, 16, '#9db8ad', 'center', 600);
}

function drawShopIcon(kind, x, y, tier) {
  ctx.save(); ctx.translate(x, y); ctx.lineCap = 'round';
  if (kind === 'rod') {
    ctx.strokeStyle = ['#a8875a', '#8a6a42', '#aeb8c2', '#c792ea'][tier]; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(-26, 24); ctx.quadraticCurveTo(2, -8, 30, -28); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(30, -28); ctx.lineTo(26, 8); ctx.stroke();
    ctx.fillStyle = '#e0654a'; ctx.beginPath(); ctx.arc(26, 12, 4.4, 0, 7); ctx.fill();
  } else if (kind === 'line') {
    ctx.strokeStyle = '#d9d3c3'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#8a94a0'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, 8 + i * 4.4, i, i + 4.4); ctx.stroke(); }
  } else if (kind === 'lure') {
    ctx.fillStyle = ['#e8dcc3', '#d98a4b', '#a8e063', '#ffe9a8'][tier];
    ctx.beginPath(); ctx.ellipse(0, 0, 24, 10, 0.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#16222c'; ctx.beginPath(); ctx.arc(13, -6, 3, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c9c2b2'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(-14, 12, 8, 0.4, 3.6); ctx.stroke();
  } else {
    ctx.fillStyle = '#a8875a';
    ctx.beginPath(); ctx.moveTo(-26, -14); ctx.lineTo(26, -14); ctx.lineTo(19, 26); ctx.lineTo(-19, 26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a5f3d'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-25 + i * 2, -4 + i * 9); ctx.lineTo(25 - i * 2, -4 + i * 9); ctx.stroke(); }
    ctx.strokeStyle = '#7a5f3d'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, -14, 22, Math.PI, 0); ctx.stroke();
  }
  ctx.restore();
}

function drawShop() {
  ctx.fillStyle = 'rgba(8,18,26,0.62)'; ctx.fillRect(0, 0, W, H);
  const x = 110, y = 78, w = W - 220, h = H - 156;
  panel(x, y, w, h, 0.94);
  text('Mabel\u2019s Tackle Stall', x + 36, y + 44, 34, '#fff4d6', 'left', 900);
  drawCoin(x + w - 210, y + 44, 13);
  text(`${G.coins} coins`, x + w - 188, y + 45, 23, '#ffe9a8', 'left', 800);
  text(`“Sell me the creel, love, then we talk upgrades.”  Creel: ${G.creel.length} fish, sells for ${Math.round(creelValue() * sellBonus())} coins (S)`,
    x + 36, y + 82, 17, '#a8c4bb', 'left', 500);
  SHOP.forEach((track, i) => {
    const tier = G.upgrades[track.id];
    const cy = y + 112 + i * 96;
    const hover = G.shopHover === i;
    ctx.fillStyle = hover ? 'rgba(255,233,168,0.13)' : 'rgba(255,255,255,0.06)';
    rr(x + 30, cy, w - 60, 84, 14); ctx.fill();
    ctx.strokeStyle = hover ? 'rgba(255,233,168,0.8)' : 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.6; ctx.stroke();
    drawShopIcon(track.icon, x + 84, cy + 42, tier);
    text(`${track.name} — ${track.tiers[tier].name}`, x + 140, cy + 26, 21, '#fff4d6', 'left', 800);
    // Tier pips
    for (let p = 0; p < 3; p++) {
      ctx.fillStyle = p < tier ? '#ffc857' : 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(x + 146 + p * 22, cy + 56, 6.5, 0, 7); ctx.fill();
    }
    if (tier >= 3) {
      text(track.tiers[tier].desc, x + 226, cy + 56, 16.5, '#a8c4bb', 'left', 500);
      text('FINEST', x + w - 66, cy + 42, 19, '#7fd08a', 'right', 900);
    } else {
      const next = track.tiers[tier + 1];
      text(`Next: ${next.name} — ${next.desc}`, x + 226, cy + 56, 16.5, '#cfe3dd', 'left', 500);
      const afford = G.coins >= next.price;
      ctx.fillStyle = afford ? '#c96f3f' : 'rgba(255,255,255,0.14)';
      rr(x + w - 196, cy + 18, 136, 48, 12); ctx.fill();
      text(`Buy ${i + 1}`, x + w - 128, cy + 34, 17, afford ? '#fff' : '#8aa0a8', 'center', 800);
      drawCoin(x + w - 158, cy + 54, 8);
      text(`${next.price}`, x + w - 144, cy + 55, 17, afford ? '#ffe9a8' : '#8aa0a8', 'left', 800);
    }
  });
  text('Click a row or press 1–4 to buy · S sell the creel · B or ESC to close', W / 2, y + h - 24, 16, '#9db8ad', 'center', 600);
}

function drawHelp() {
  ctx.fillStyle = 'rgba(8,18,26,0.62)'; ctx.fillRect(0, 0, W, H);
  const w = 760, h = 500, x = W / 2 - w / 2, y = 104;
  panel(x, y, w, h, 0.95);
  text('How to fish Heronmere', W / 2, y + 48, 34, '#fff4d6', 'center', 900);
  const rows = [
    ['Mouse aim', 'The ring marks your target. Shallows, weed beds, deep water and the drop-off hold different fish.'],
    ['Hold + release', 'Charge the cast. Land in the ring for a perfect cast — fish find it fast.'],
    ['The bite', 'Nibbles dip the bobber. The real bite throws a splash and a “!”. Click or SPACE at once; a fast hook is a perfect hook.'],
    ['The duel', 'Hold to reel, release through surges. Red tension snaps the line; too much slack and it shakes free.'],
    ['Hours & depths', 'Trout at dawn, koi at noon, catfish and moonfish at dusk. Legends keep to the deep.'],
    ['Keys', 'A/D or ←/→ spot · L log · B shop · S sell (in shop) · 1–4 buy · M mute · P pause · R new day'],
  ];
  rows.forEach(([k, v], i) => {
    text(k, x + 40, y + 104 + i * 60, 19, '#ffc857', 'left', 800);
    // simple two-line wrap
    const words = v.split(' '); let line = '', ly = y + 104 + i * 60;
    ctx.font = '500 16.5px Georgia, serif';
    for (const word of words) {
      if (ctx.measureText(line + word).width > 500) { text(line, x + 220, ly, 16.5, '#eef4ee', 'left', 500); line = ''; ly += 22; }
      line += word + ' ';
    }
    text(line, x + 220, ly, 16.5, '#eef4ee', 'left', 500);
  });
  text('Press H or ESC to close', W / 2, y + h - 28, 16, '#9db8ad', 'center', 600);
}

function drawDayEnd() {
  ctx.fillStyle = 'rgba(10,20,34,0.55)'; ctx.fillRect(0, 0, W, H);
  const w = 640, h = 504, x = W / 2 - w / 2, y = 102;
  panel(x, y, w, h, 0.94);
  text(`Day ${G.day} at Heronmere`, W / 2, y + 52, 38, '#fff4d6', 'center', 900);
  text('What the day was worth', W / 2, y + 92, 20, '#ffe9a8', 'center', 600);
  const best = G.creel.length ? G.creel.reduce((a, b) => (b.kg > a.kg ? b : a)) : null;
  const bestName = best ? SPECIES.find(s => s.id === best.speciesId).name : '—';
  const rows = [
    ['Fish landed', `${G.stats.catches}`],
    ['Species today', `${G.stats.speciesToday.size}`],
    ['Heaviest fish', best ? `${bestName}, ${best.kg.toFixed(2)} kg` : 'the one that got away'],
    ['Perfect hooks', `${G.stats.perfects}`],
    ['Fish that escaped', `${G.stats.escaped}`],
    ['Creel value', `${creelValue()} coins (${G.creel.length} fish)`],
    ['Coins earned today', `${G.stats.earned}`],
    ['Purse', `${G.coins} coins`],
  ];
  rows.forEach(([k, v], i) => {
    text(k, x + 70, y + 140 + i * 34, 19, '#a8c4bb', 'left', 600);
    text(v, x + w - 70, y + 140 + i * 34, 19, '#fff4d6', 'right', 800);
  });
  text('Mabel will buy the creel at the stall (B) — or keep it for tomorrow.',
    W / 2, y + h - 66, 16.5, '#9db8ad', 'center', 500);
  const pulse = 0.72 + Math.sin(G.t * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  text('Click or press ENTER for the next dawn', W / 2, y + h - 30, 22, '#ffffff', 'center', 800);
  ctx.globalAlpha = 1;
}

// ----------------------------------------------------------------- input ---
function pointerPos(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: (event.clientX - rect.left) / rect.width * W, y: (event.clientY - rect.top) / rect.height * H };
}
function pressAction() {
  audio.ensure();
  if (G.overlay) return;
  if (G.mode === 'title') { startDay(); return; }
  if (G.mode === 'dayend') { G.day++; G.questIndex++; startDay(); return; }
  if (G.mode === 'caught') { G.catchCard = null; G.mode = 'idle'; return; }
  if (G.mode === 'idle') beginCharge();
  else if (G.mode === 'bite') hookFish();
  else if (G.mode === 'waiting') {
    // Striking at a nibble scares the fish off.
    G.bobber = null; G.mode = 'idle'; G.streak = 0;
    audio.escape(); say('You struck at a nibble — the fish is gone. Patience!', 2.6);
  }
  G.holding = true;
}
function releaseAction() {
  G.holding = false;
  if (G.mode === 'charging') releaseCast();
}
canvas.addEventListener('pointermove', event => {
  const p = pointerPos(event);
  G.aimX = clamp(p.x, CAST_MIN_X, CAST_MAX_X);
  if (G.overlay === 'shop') {
    G.shopHover = -1;
    for (let i = 0; i < 4; i++) {
      const cy = 78 + 112 + i * 96;
      if (p.x > 140 && p.x < W - 140 && p.y > cy && p.y < cy + 84) G.shopHover = i;
    }
  }
});
canvas.addEventListener('pointerdown', event => {
  const p = pointerPos(event);
  audio.ensure();
  if (G.overlay === 'shop') {
    for (let i = 0; i < 4; i++) {
      const cy = 78 + 112 + i * 96;
      if (p.x > 140 && p.x < W - 140 && p.y > cy && p.y < cy + 84) { buyUpgrade(i); return; }
    }
    if (p.y > 78 && p.y < 178) { sellCreel(); return; }   // click the stall header to sell
    return;
  }
  if (G.overlay) { G.overlay = null; return; }
  pressAction();
});
window.addEventListener('pointerup', releaseAction);
canvas.addEventListener('contextmenu', e => e.preventDefault());

window.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) event.preventDefault();
  if (event.repeat) return;
  audio.ensure();
  if (key === 'm') { say(audio.toggleMute() ? 'Sound off.' : 'Sound on.', 1.6); return; }
  if (key === 'p') { G.paused = !G.paused; return; }
  if (key === 'escape') { G.overlay = null; return; }
  if (key === 'l') { G.overlay = G.overlay === 'log' ? null : 'log'; return; }
  if (key === 'b') { G.overlay = G.overlay === 'shop' ? null : 'shop'; return; }
  if (key === 'h') { G.overlay = G.overlay === 'help' ? null : 'help'; return; }
  if (G.overlay === 'shop') {
    if (key === 's') sellCreel();
    const n = Number(key);
    if (n >= 1 && n <= 4) buyUpgrade(n - 1);
    return;
  }
  if (G.overlay) return;
  if (key === 'a' || key === 'arrowleft') { if (G.mode === 'idle') { G.spot = clamp(G.spot - 1, 0, 2); say(SPOT_NAMES[G.spot], 1.4); } return; }
  if (key === 'd' || key === 'arrowright') { if (G.mode === 'idle') { G.spot = clamp(G.spot + 1, 0, 2); say(SPOT_NAMES[G.spot], 1.4); } return; }
  if (key === 'r') { G.day++; G.questIndex++; startDay(); return; }
  if (key === 'enter' && (G.mode === 'title' || G.mode === 'dayend')) { pressAction(); return; }
  if (key === ' ') pressAction();
});
window.addEventListener('keyup', event => {
  if (event.key === ' ') releaseAction();
});

// ------------------------------------------------------- screenshot shots ---
// ?shot=cover|title|fight|log&seed=N stages a deterministic scene so the
// entry screenshots are real renders of exactly these states.
function stageShot() {
  const give = (id, count, bestKg) => { G.log[id] = { count, bestKg }; };
  const stockCreel = list => {
    G.creel = list.map(([id, kg]) => {
      const sp = SPECIES.find(s => s.id === id);
      return { speciesId: id, kg, value: Math.round(kg * sp.coinsPerKg) };
    });
    G.stats.creelValue = creelValue();
  };
  if (SHOT === 'title') {
    G.mode = 'title'; G.dayT = 0.05; G.t = 4;
  } else if (SHOT === 'cover') {
    G.dayT = 0.88; G.t = 12; G.mode = 'fight'; G.spot = 2; G.coins = 268; G.streak = 4;
    G.stats.catches = 7; G.stats.speciesToday = new Set(['perch', 'bream', 'trout', 'carp', 'koi']);
    give('perch', 4, 0.81); give('carp', 2, 4.9); give('koi', 1, 2.7);
    stockCreel([['perch', 0.7], ['bream', 1.8], ['trout', 1.2], ['carp', 3.4], ['koi', 2.1]]);
    const sp = SPECIES.find(s => s.id === 'heronking');
    G.bobber = { x: 930, y: WATER_Y, landed: true, dip: 0 };
    G.hooked = { species: sp, kg: 11.4, value: 2166, perfect: true, dist: 0.42, tension: 64,
      surge: 1, surgeTimer: 9, slackTimer: 0, overTimer: 0, x: 856, y: WATER_Y - 58, leap: 0.5, leapTimer: 9 };
    G.holding = true;
    for (let i = 0; i < 26; i++) burst(856 + rand(-50, 50), WATER_Y, 1, '#ffffff', 190);
    ripple(856, WATER_Y + 4, 84, 'rgba(255,233,168,0.8)'); ripple(856, WATER_Y + 4, 52);
    say('It surges — ease off the reel!', 30);
  } else if (SHOT === 'fight') {
    G.dayT = 0.46; G.t = 8; G.mode = 'fight'; G.spot = 1; G.coins = 142; G.streak = 2;
    G.stats.catches = 3; G.stats.speciesToday = new Set(['dace', 'perch', 'bream']);
    give('dace', 3, 0.4); give('perch', 2, 0.72); give('bream', 1, 1.9);
    stockCreel([['dace', 0.32], ['perch', 0.64], ['bream', 1.55]]);
    const sp = SPECIES.find(s => s.id === 'carp');
    G.bobber = { x: 884, y: WATER_Y, landed: true, dip: 0 };
    G.hooked = { species: sp, kg: 4.6, value: 175, perfect: false, dist: 0.52, tension: 76,
      surge: 1, surgeTimer: 9, slackTimer: 0, overTimer: 0, x: 826, y: WATER_Y - 26, leap: 0.72, leapTimer: 9 };
    G.holding = true;
    for (let i = 0; i < 20; i++) burst(826 + rand(-44, 44), WATER_Y, 1, '#ffffff', 170);
    ripple(826, WATER_Y + 4, 70); ripple(826, WATER_Y + 4, 42);
    say('Hooked something strong! Hold to reel, ease off on surges.', 30);
  } else if (SHOT === 'shop') {
    G.dayT = 0.55; G.t = 6; G.mode = 'idle'; G.overlay = 'shop'; G.coins = 391;
    G.upgrades = { rod: 1, line: 1, lure: 0, creel: 2 };
    stockCreel([['perch', 0.8], ['bream', 2.0], ['carp', 4.2]]);
  } else if (SHOT === 'caught') {
    G.dayT = 0.3; G.t = 6; G.mode = 'caught'; G.coins = 142; G.stats.catches = 4;
    stockCreel([['dace', 0.32], ['perch', 0.64], ['bream', 1.55], ['koi', 2.7]]);
    G.catchCard = { species: SPECIES.find(s => s.id === 'koi'), kg: 2.7, value: 188, perfect: true, isNew: true, streakBonus: 19, t: 1 };
  } else if (SHOT === 'dayend') {
    G.dayT = 0.97; G.t = 6; G.mode = 'dayend'; G.coins = 391;
    G.stats.catches = 9; G.stats.speciesToday = new Set(['dace','perch','bream','trout','carp']);
    G.stats.perfects = 3; G.stats.escaped = 2; G.stats.earned = 240;
    stockCreel([['perch', 0.8], ['bream', 2.0], ['carp', 5.8]]);
  } else if (SHOT === 'log') {
    G.dayT = 0.68; G.t = 6; G.mode = 'idle'; G.overlay = 'log'; G.coins = 391; G.streak = 3;
    G.stats.catches = 9;
    give('dace', 6, 0.43); give('perch', 5, 0.88); give('roach', 3, 0.61); give('gudgeon', 2, 0.52);
    give('bream', 3, 2.2); give('pikelet', 2, 2.4); give('trout', 2, 1.7); give('carp', 2, 5.8);
    give('koi', 1, 3.1); give('eel', 1, 2.6);
    stockCreel([['perch', 0.8], ['bream', 2.0], ['trout', 1.4], ['carp', 4.2], ['koi', 2.6], ['eel', 1.9]]);
  }
}

// ------------------------------------------------------------------- loop ---
function resize() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.width = Math.round(W * scale * (window.devicePixelRatio || 1));
  canvas.height = Math.round(H * scale * (window.devicePixelRatio || 1));
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
  canvas.style.left = `${(window.innerWidth - W * scale) / 2}px`;
  canvas.style.top = `${(window.innerHeight - H * scale) / 2}px`;
  canvas.style.position = 'fixed';
}
window.addEventListener('resize', resize);
resize();
if (SHOT) stageShot();
window.__stillwater = G;   // state handle for automated play-testing

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  if (G.shake > 0.02) ctx.translate(rand(-4, 4) * G.shake, rand(-3, 3) * G.shake);
  drawWorld();
  if (G.mode === 'fight') drawFightUI();
  drawAimAndPower();
  if (G.mode !== 'title') drawHUD();
  if (G.mode === 'caught') drawCatchCard();
  if (G.mode === 'title') drawTitle();
  if (G.mode === 'dayend') drawDayEnd();
  if (G.overlay === 'log') drawLog();
  if (G.overlay === 'shop') drawShop();
  if (G.overlay === 'help') drawHelp();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
