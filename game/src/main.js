// Dawn Courier: Ring Run — game loop and state.
// Title -> fly the rings -> land -> debrief. Deterministic ?shot= scenes
// pose the game for screenshots (flight / title / cockpit / landing).

import { MISSIONS } from './config.js';
import { makeRings, makeClouds } from './world.js';
import { newPlane, stepFlight } from './flight.js';
import {
  Camera, drawSky, drawSea, drawTerrain, drawWorldObjects,
  drawRings, drawClouds, drawPlane, paletteFor,
} from './render.js';
import {
  drawCompass, drawTapes, drawGauges, drawMissionPanel, drawMinimap,
  drawTargetArrow, drawWarnings, drawReticle, drawCockpit,
  drawTitle, drawDebrief, drawPaused,
} from './hud.js';
import { Input } from './input.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let W = 1280, H = 800;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const audio = new FlightAudio();
const game = {
  screen: 'title',           // title | flying | debrief
  missionIndex: 0,
  camera: 'chase',           // chase | cockpit
  paused: false,
  cards: [],
  particles: [],
};

function freshState(mission) {
  return {
    time: 0, score: 0, ringPoints: 0, fuelBonus: 0,
    nextRing: 0, landing: null, outcome: null,
    flash: '', flashUntil: 0,
  };
}

let mission = MISSIONS[0];
let plane = newPlane(mission);
let rings = makeRings(mission);
let state = freshState(mission);
const clouds = makeClouds(7);

function startMission(index) {
  game.missionIndex = index;
  mission = MISSIONS[index];
  plane = newPlane(mission);
  rings = makeRings(mission);
  state = freshState(mission);
  game.screen = 'flying';
  game.paused = false;
  game.particles = [];
  statusEl.textContent = `${mission.name}. ${mission.goal}`;
}

function finishSortie(outcome) {
  state.outcome = outcome;
  if (outcome === 'landed') {
    state.fuelBonus = Math.round(plane.fuel * 2);
    const timeBonus = Math.max(0, Math.round(240 - state.time));
    state.score += state.landing.score + state.fuelBonus + timeBonus;
    audio.landed();
  } else {
    audio.crashed();
  }
  game.screen = 'debrief';
  statusEl.textContent = outcome === 'landed'
    ? `Mail delivered. Score ${state.score}.` : `Sortie lost. Score ${state.score}.`;
}

const input = new Input(canvas, (key, event) => {
  audio.ensure();
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  if (shot) return;
  if (key === 'pointerdown') {
    if (game.screen === 'title') {
      const { clientX: mx, clientY: my } = event;
      const card = game.cards.find((c) => mx >= c.x && mx <= c.x + c.w && my >= c.y && my <= c.y + c.h);
      if (card) startMission(card.index);
    } else if (game.screen === 'debrief') {
      startMission(game.missionIndex);
    }
    return;
  }
  if (key === 'm') { audio.toggleMute(); return; }
  if (key === 'v' && game.screen === 'flying') {
    game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
    return;
  }
  if (key === 'p' && game.screen === 'flying') { game.paused = !game.paused; return; }
  if (['1', '2', '3'].includes(key) && game.screen !== 'flying') {
    game.missionIndex = Number(key) - 1;
    mission = MISSIONS[game.missionIndex];
    plane = newPlane(mission);
    rings = makeRings(mission);
    state = freshState(mission);
    return;
  }
  if (key === 'enter') {
    if (game.screen === 'title' || game.screen === 'debrief') startMission(game.missionIndex);
    return;
  }
  if (key === 'escape' && game.screen === 'flying') {
    game.screen = 'title';
    plane = newPlane(mission); rings = makeRings(mission); state = freshState(mission);
  }
});

// --- deterministic screenshot poses -------------------------------------
function poseShot(name) {
  if (name === 'title' || name === 'flight' || name === 'cockpit') {
    mission = MISSIONS[0];
    plane = newPlane(mission);
    rings = makeRings(mission);
    state = freshState(mission);
    // One ring in the bag, banking toward the second over the coast,
    // with the home runway falling away below.
    rings[0].taken = true;
    state.nextRing = 1; state.score = 142; state.ringPoints = 142; state.time = 31;
    plane.x = 18; plane.y = 252; plane.z = 628;
    plane.heading = -0.33; plane.pitch = 0.02; plane.roll = -0.3;
    plane.speed = 76; plane.throttle = 0.68; plane.fuel = 86;
    game.screen = name === 'title' ? 'title' : 'flying';
    game.camera = name === 'cockpit' ? 'cockpit' : 'chase';
    if (name === 'title') { state.nextRing = 0; rings.forEach((r) => { r.taken = false; }); }
  } else if (name === 'landing') {
    mission = MISSIONS[2];
    plane = newPlane(mission);
    rings = makeRings(mission);
    state = freshState(mission);
    rings.forEach((r) => { r.taken = true; });
    state.nextRing = rings.length; state.score = 1240; state.ringPoints = 1240; state.time = 168;
    plane.x = 118; plane.y = 172; plane.z = 1330;
    plane.heading = -0.13; plane.pitch = -0.07; plane.roll = 0.05;
    plane.speed = 49; plane.throttle = 0.3; plane.fuel = 41;
    plane.verticalSpeed = -6;
    game.screen = 'flying';
    game.camera = 'chase';
  }
  state.time = Math.max(state.time, 12.3);
}
if (shot) poseShot(shot);

function update(dt) {
  if (game.screen !== 'flying' || game.paused || shot) return;
  state.time += dt;
  const events = stepFlight(plane, input.sample(), dt, mission, rings, state);
  for (const ev of events) {
    if (ev === 'ring') {
      const ring = rings[state.nextRing - 1];
      const points = (100 + ring.centreBonus) * (mission.id === 'dusk-landing' ? 2 : 1);
      state.ringPoints += points;
      state.score += points;
      state.flash = ring.centreBonus >= 42 ? `DEAD CENTRE  +${points}` : `RING THREADED  +${points}`;
      state.flashUntil = state.time + 1.7;
      audio.ring();
      statusEl.textContent = `Ring ${state.nextRing} of ${mission.rings.length} threaded.`;
    } else if (ev === 'stall') audio.stall();
    else if (ev === 'scrape') {
      state.flash = 'SCRAPED THE HILLSIDE — airframe bent';
      state.flashUntil = state.time + 2;
      audio.scrape();
    } else if (ev === 'dry') {
      state.flash = 'TANK DRY — glide her home';
      state.flashUntil = state.time + 2.4;
    } else if (ev === 'landed') finishSortie('landed');
    else if (ev === 'crashed') finishSortie('crashed');
  }
  // Exhaust puffs drift down-screen in plane space.
  if (Math.random() < dt * 22) {
    game.particles.push({
      x: (Math.random() - 0.5) * 26, y: 66 + Math.random() * 14,
      r: 4 + Math.random() * 6, alpha: 0.32,
    });
  }
  for (const pt of game.particles) { pt.y += dt * 66; pt.r += dt * 17; pt.alpha -= dt * 0.5; }
  game.particles = game.particles.filter((pt) => pt.alpha > 0);
  audio.update(plane, true);
}

function draw() {
  const palette = paletteFor(mission);
  const cam = new Camera(plane, game.camera, W, H);
  const landingPhase = state.nextRing >= mission.rings.length;
  drawSky(ctx, W, H, palette, plane, state.time);
  drawSea(ctx, cam, plane, palette, state.time);
  drawTerrain(ctx, cam, plane);
  drawWorldObjects(ctx, cam, plane, state.time, landingPhase);
  drawRings(ctx, cam, rings, state.nextRing, state.time, plane);
  drawClouds(ctx, cam, clouds, state.time, mission.wind);
  // Fog wash toward the horizon, feathered so no hard band shows.
  const fog = ctx.createLinearGradient(0, H * 0.34, 0, H * 0.72);
  fog.addColorStop(0, 'rgba(255,255,255,0)');
  fog.addColorStop(0.55, palette.fog);
  fog.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fog;
  ctx.fillRect(0, H * 0.34, W, H * 0.38);

  if (game.camera === 'chase') {
    drawPlane(ctx, W, H, plane, state.time, game.particles);
  }

  if (game.screen === 'title') {
    game.cards = drawTitle(ctx, W, H, game.missionIndex, state.time);
    return;
  }
  if (game.camera === 'cockpit') drawCockpit(ctx, W, H, plane, state, mission);
  // Flight instruments.
  drawCompass(ctx, W, plane);
  drawMissionPanel(ctx, state, mission);
  drawMinimap(ctx, W, plane, rings, state.nextRing);
  drawTapes(ctx, W, H, plane);
  drawReticle(ctx, W, H, plane);
  const target = landingPhase
    ? { x: 0, y: 6, z: 455 }
    : rings[state.nextRing];
  if (target && game.screen === 'flying') {
    drawTargetArrow(ctx, W, H, plane, target, landingPhase ? 'RUNWAY' : 'NEXT RING');
  }
  drawWarnings(ctx, W, H, plane, state, state.time);
  if (game.camera !== 'cockpit') drawGauges(ctx, W, H, plane, mission);

  if (game.paused) drawPaused(ctx, W, H);
  if (game.screen === 'debrief') drawDebrief(ctx, W, H, state, mission, plane);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.screen === 'title' && !shot) {
    // Gentle attract mode: the plane cruises a slow circle behind the title.
    state.time += dt;
    plane.heading += dt * 0.07;
    plane.roll = -0.22;
    plane.x += Math.sin(plane.heading) * 34 * dt;
    plane.z += -Math.cos(plane.heading) * 34 * dt;
    plane.propAngle += dt * 30;
  }
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
