// Chase / cockpit rendering: a small software 3D projector over canvas 2D.
// Sky, sea, shaded island mesh, trees, landmarks, courier rings, clouds,
// and the courier plane itself drawn large in frame with lit instruments
// handled by hud.js.

import { PALETTES, PLANE, WORLD } from './config.js';
import { terrainHeight, treesNear, LANDMARKS, hash2 } from './world.js';
import { forwardVector } from './flight.js';

export class Camera {
  constructor(plane, mode, w, h) {
    const f = forwardVector(plane);
    const back = mode === 'cockpit' ? -2 : 34;
    const up = mode === 'cockpit' ? 4.5 : 11;
    this.pos = {
      x: plane.x - f.x * back,
      y: plane.y - f.y * back + up,
      z: plane.z - f.z * back,
    };
    // Camera basis from heading/pitch, rolled a little less than the plane
    // so the horizon tilts but never fights the pilot.
    const roll = plane.roll * (mode === 'cockpit' ? 0.92 : 0.62);
    const ch = Math.cos(plane.heading), sh = Math.sin(plane.heading);
    const cp = Math.cos(plane.pitch), sp = Math.sin(plane.pitch);
    this.fwd = { x: sh * cp, y: sp, z: -ch * cp };
    const right0 = { x: ch, y: 0, z: sh };
    const up0 = { // right x fwd points at the sky
      x: right0.y * this.fwd.z - right0.z * this.fwd.y,
      y: right0.z * this.fwd.x - right0.x * this.fwd.z,
      z: right0.x * this.fwd.y - right0.y * this.fwd.x,
    };
    const cr = Math.cos(roll), sr = Math.sin(roll);
    this.right = {
      x: right0.x * cr + up0.x * sr, y: right0.y * cr + up0.y * sr, z: right0.z * cr + up0.z * sr,
    };
    this.up = {
      x: up0.x * cr - right0.x * sr, y: up0.y * cr - right0.y * sr, z: up0.z * cr - right0.z * sr,
    };
    this.cx = w / 2; this.cy = h * 0.52;
    this.focal = h * 0.92;
  }

  // World point -> screen {x, y, depth} or null when behind the camera.
  project(x, y, z) {
    const dx = x - this.pos.x, dy = y - this.pos.y, dz = z - this.pos.z;
    const depth = dx * this.fwd.x + dy * this.fwd.y + dz * this.fwd.z;
    if (depth < 2) return null;
    const rx = dx * this.right.x + dy * this.right.y + dz * this.right.z;
    const ry = dx * this.up.x + dy * this.up.y + dz * this.up.z;
    return { x: this.cx + (rx / depth) * this.focal, y: this.cy - (ry / depth) * this.focal, depth, scale: this.focal / depth };
  }
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

const TERRAIN_STOPS = [
  [0, '#c9b183'], [14, '#74ac62'], [38, '#4c8a4e'],
  [78, '#3e7d46'], [118, '#5f7f52'], [150, '#8d9299'],
];
function terrainColour(h, slope) {
  // Smooth height gradient: sand -> meadow -> forest -> scrub -> rock.
  let i = 0;
  while (i < TERRAIN_STOPS.length - 2 && h > TERRAIN_STOPS[i + 1][0]) i++;
  const [h0, c0] = TERRAIN_STOPS[i];
  const [h1, c1] = TERRAIN_STOPS[i + 1];
  const t = Math.max(0, Math.min(1, (h - h0) / (h1 - h0)));
  const n0 = parseInt(c0.slice(1), 16), n1 = parseInt(c1.slice(1), 16);
  const mix = (shift) => Math.round(((n0 >> shift) & 255) * (1 - t) + ((n1 >> shift) & 255) * t);
  const f = 1.05 - Math.min(0.34, slope * 0.009);
  return `rgb(${Math.min(255, mix(16) * f) | 0},${Math.min(255, mix(8) * f) | 0},${Math.min(255, mix(0) * f) | 0})`;
}

export function drawSky(ctx, w, h, palette, plane, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, palette.skyTop);
  grad.addColorStop(0.52, palette.skyMid);
  grad.addColorStop(0.74, palette.horizon);
  grad.addColorStop(1, palette.sea);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun: fixed in the north-east sky, slides with heading.
  const sunBearing = 0.7; // radians east of north
  let rel = sunBearing - plane.heading;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  if (Math.abs(rel) < 1.25) {
    const sx = w / 2 + Math.tan(rel) * h * 0.92;
    const sy = h * 0.34 + plane.pitch * h * 0.7;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, h * 0.34);
    glow.addColorStop(0, palette.sun);
    glow.addColorStop(0.12, 'rgba(255,240,190,0.85)');
    glow.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - h * 0.34, sy - h * 0.34, h * 0.68, h * 0.68);
    ctx.fillStyle = '#fffbe8';
    ctx.beginPath(); ctx.arc(sx, sy, h * 0.032, 0, Math.PI * 2); ctx.fill();
  }
  void time;
}

export function drawSea(ctx, cam, plane, palette, time) {
  // A glittering sea plane in big tiles so waves catch the light.
  const step = 260, ext = 2600;
  const cx = Math.round(plane.x / step) * step, cz = Math.round(plane.z / step) * step;
  const quads = [];
  for (let ix = -ext; ix < ext; ix += step) for (let iz = -ext; iz < ext; iz += step) {
    const x = cx + ix, z = cz + iz;
    const pts = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]]
      .map(([px, pz]) => cam.project(px, 0, pz));
    if (pts.some((p) => !p)) continue;
    const depth = pts.reduce((s, p) => s + p.depth, 0) / 4;
    quads.push({ pts, depth, ix: (x / step) | 0, iz: (z / step) | 0 });
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    const sparkle = 0.92 + hash2(q.ix, q.iz) * 0.16 + 0.05 * Math.sin(time * 1.3 + q.ix * 1.7 + q.iz);
    ctx.fillStyle = shade(palette.sea, sparkle);
    ctx.beginPath();
    q.pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
  }
}

export function drawTerrain(ctx, cam, plane) {
  const step = 72, ext = 1656;
  const cx = Math.round(plane.x / step) * step, cz = Math.round(plane.z / step) * step;
  const heights = new Map();
  const heightAt = (x, z) => {
    const key = x + ',' + z;
    if (!heights.has(key)) heights.set(key, terrainHeight(x, z));
    return heights.get(key);
  };
  const quads = [];
  for (let ix = -ext; ix < ext; ix += step) for (let iz = -ext; iz < ext; iz += step) {
    const x = cx + ix, z = cz + iz;
    const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]];
    const hs = corners.map(([px, pz]) => heightAt(px, pz));
    if (Math.max(...hs) < 0.4) continue; // open water, sea already drawn
    const pts = corners.map(([px, pz], i) => cam.project(px, Math.max(hs[i], 0), pz));
    if (pts.some((p) => !p)) continue;
    const depth = pts.reduce((s, p) => s + p.depth, 0) / 4;
    const avgH = hs.reduce((s, v) => s + v, 0) / 4;
    const slope = Math.max(...hs) - Math.min(...hs);
    quads.push({ pts, depth, colour: terrainColour(avgH, slope) });
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    ctx.fillStyle = q.colour;
    ctx.strokeStyle = 'rgba(20,40,25,0.07)';
    ctx.beginPath();
    q.pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

export function drawRunway(ctx, cam, time, landingPhase) {
  const r = WORLD.runway;
  const corners = [
    [r.x - r.halfWidth, r.zMin], [r.x + r.halfWidth, r.zMin],
    [r.x + r.halfWidth, r.zMax], [r.x - r.halfWidth, r.zMax],
  ].map(([x, z]) => cam.project(x, r.height + 0.4, z));
  if (corners.some((p) => !p)) return;
  ctx.fillStyle = '#3c4148';
  ctx.beginPath();
  corners.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fill();
  // Centreline dashes and threshold bars.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  for (let z = r.zMin + 26; z < r.zMax - 20; z += 62) {
    const a = cam.project(r.x, r.height + 0.7, z);
    const b = cam.project(r.x, r.height + 0.7, z + 30);
    if (!a || !b) continue;
    ctx.lineWidth = Math.max(1, a.scale * 2.4);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // Edge lights, pulsing when the pilot is on final.
  const pulse = landingPhase ? 0.65 + 0.35 * Math.sin(time * 6) : 0.8;
  for (let z = r.zMin; z <= r.zMax; z += 76) {
    for (const side of [-1, 1]) {
      const p = cam.project(r.x + side * (r.halfWidth + 3), r.height + 2, z);
      if (!p) continue;
      ctx.fillStyle = `rgba(255,214,110,${pulse})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, p.scale * 1.7), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Approach chevrons pointing home.
  ctx.fillStyle = 'rgba(255,214,110,0.9)';
  for (let i = 0; i < 4; i++) {
    const z = r.zMax + 60 + i * 70;
    const a = cam.project(r.x - 16, r.height + 1, z);
    const b = cam.project(r.x, r.height + 1, z - 34);
    const c = cam.project(r.x + 16, r.height + 1, z);
    if (!a || !b || !c) continue;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y);
    ctx.lineWidth = Math.max(1.5, a.scale * 3); ctx.strokeStyle = ctx.fillStyle; ctx.stroke();
  }
}

function drawTree(ctx, cam, tree) {
  const base = cam.project(tree.x, tree.y, tree.z);
  if (!base || base.depth > 1500) return;
  const hgt = (tree.pine ? 30 : 22) * tree.s * base.scale;
  const wid = hgt * (tree.pine ? 0.34 : 0.52);
  ctx.fillStyle = 'rgba(30,52,30,0.35)';
  ctx.beginPath(); ctx.ellipse(base.x + wid * 0.4, base.y, wid * 0.9, wid * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  if (tree.pine) {
    ctx.fillStyle = '#245c33';
    for (let i = 0; i < 3; i++) {
      const y0 = base.y - hgt * (0.25 + i * 0.26), w0 = wid * (1 - i * 0.26);
      ctx.beginPath();
      ctx.moveTo(base.x - w0, y0); ctx.lineTo(base.x, y0 - hgt * 0.42); ctx.lineTo(base.x + w0, y0);
      ctx.closePath(); ctx.fill();
    }
  } else {
    ctx.strokeStyle = '#5a4230'; ctx.lineWidth = Math.max(1, base.scale * 1.6);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - hgt * 0.45); ctx.stroke();
    ctx.fillStyle = '#3f8a45';
    ctx.beginPath(); ctx.arc(base.x, base.y - hgt * 0.68, wid, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#55a653';
    ctx.beginPath(); ctx.arc(base.x - wid * 0.3, base.y - hgt * 0.8, wid * 0.62, 0, Math.PI * 2); ctx.fill();
  }
}

function drawLandmark(ctx, cam, lm, time) {
  const ground = Math.max(terrainHeight(lm.x, lm.z), 0);
  const base = cam.project(lm.x, ground, lm.z);
  if (!base || base.depth > 2400) return;
  const s = base.scale;
  const box = (dx, dy, wdt, hgt, colour) => {
    ctx.fillStyle = colour;
    ctx.fillRect(base.x + dx * s, base.y - dy * s, wdt * s, hgt * s);
  };
  if (lm.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) box(-7, 58 - i * 11, 14, 11, i % 2 ? '#e8e4da' : '#c8433c');
    box(-9, 66, 18, 8, '#2c3440');
    const beam = 0.25 + 0.2 * Math.sin(time * 1.4);
    ctx.fillStyle = `rgba(255,240,170,${beam})`;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y - 62 * s);
    ctx.lineTo(base.x + 260 * s, base.y - 86 * s);
    ctx.lineTo(base.x + 260 * s, base.y - 40 * s);
    ctx.closePath(); ctx.fill();
  } else if (lm.kind === 'windmill') {
    box(-9, 44, 18, 44, '#e6ddc8');
    ctx.fillStyle = '#8a5a3a';
    ctx.beginPath();
    ctx.moveTo(base.x - 13 * s, base.y - 44 * s); ctx.lineTo(base.x, base.y - 60 * s); ctx.lineTo(base.x + 13 * s, base.y - 44 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f2ead6'; ctx.lineWidth = Math.max(1.4, 3 * s);
    for (let i = 0; i < 4; i++) {
      const a = time * 0.7 + i * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y - 50 * s);
      ctx.lineTo(base.x + Math.cos(a) * 30 * s, base.y - 50 * s + Math.sin(a) * 30 * s);
      ctx.stroke();
    }
  } else if (lm.kind === 'village') {
    for (let i = 0; i < 9; i++) {
      const dx = (hash2(i, lm.x) - 0.5) * 190, dz = (hash2(lm.z, i) - 0.5) * 120;
      const p = cam.project(lm.x + dx, Math.max(terrainHeight(lm.x + dx, lm.z + dz), 0), lm.z + dz);
      if (!p) continue;
      const ps = p.scale;
      ctx.fillStyle = ['#f0e6d2', '#e8cfa8', '#dfe8ee'][i % 3];
      ctx.fillRect(p.x - 11 * ps, p.y - 15 * ps, 22 * ps, 15 * ps);
      ctx.fillStyle = '#a34a38';
      ctx.beginPath();
      ctx.moveTo(p.x - 13 * ps, p.y - 15 * ps); ctx.lineTo(p.x, p.y - 25 * ps); ctx.lineTo(p.x + 13 * ps, p.y - 15 * ps);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,205,110,0.95)';
      ctx.fillRect(p.x - 3 * ps, p.y - 10 * ps, 6 * ps, 6 * ps);
    }
  } else if (lm.kind === 'tower') {
    box(-10, 52, 20, 52, '#cfd6da');
    box(-16, 66, 32, 15, '#31404e');
    ctx.fillStyle = 'rgba(160,225,255,0.9)';
    ctx.fillRect(base.x - 14 * s, base.y - 63 * s, 28 * s, 9 * s);
  } else if (lm.kind === 'hangar') {
    ctx.fillStyle = '#7d8a94';
    ctx.beginPath();
    ctx.arc(base.x, base.y, 34 * s, Math.PI, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#46525c';
    ctx.beginPath(); ctx.arc(base.x, base.y, 24 * s, Math.PI, 0); ctx.closePath(); ctx.fill();
  }
}

export function drawWorldObjects(ctx, cam, plane, time, landingPhase) {
  drawRunway(ctx, cam, time, landingPhase);
  const trees = treesNear(plane.x, plane.z, 1250)
    .map((t) => ({ t, d: Math.hypot(t.x - cam.pos.x, t.z - cam.pos.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { t } of trees) drawTree(ctx, cam, t);
  const marks = [...LANDMARKS].sort((a, b) =>
    Math.hypot(b.x - cam.pos.x, b.z - cam.pos.z) - Math.hypot(a.x - cam.pos.x, a.z - cam.pos.z));
  for (const lm of marks) drawLandmark(ctx, cam, lm, time);
}

export function drawRings(ctx, cam, rings, nextRing, time, plane) {
  const ordered = rings.map((ring, i) => ({ ring, i, d: Math.hypot(ring.x - cam.pos.x, ring.z - cam.pos.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { ring, i } of ordered) {
    if (ring.taken) continue;
    const centre = cam.project(ring.x, ring.y, ring.z);
    if (!centre) continue;
    const isNext = i === nextRing;
    const radius = PLANE.ringRadius * centre.scale;
    if (radius < 3) continue;
    // Beacon pillar so the next ring reads from far away.
    if (isNext) {
      const foot = cam.project(ring.x, Math.max(terrainHeight(ring.x, ring.z), 0), ring.z);
      if (foot) {
        const grad = ctx.createLinearGradient(0, centre.y, 0, foot.y);
        grad.addColorStop(0, 'rgba(255,205,80,0.5)');
        grad.addColorStop(1, 'rgba(255,205,80,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(centre.x - radius * 0.16, centre.y, radius * 0.32, foot.y - centre.y);
      }
    }
    const pulse = isNext ? 1 + 0.045 * Math.sin(time * 5) : 1;
    ctx.save();
    ctx.translate(centre.x, centre.y);
    ctx.scale(1, 0.94);
    ctx.lineWidth = Math.max(2, radius * (isNext ? 0.11 : 0.07));
    ctx.strokeStyle = isNext ? '#ffd24d' : 'rgba(110,225,255,0.75)';
    ctx.shadowColor = isNext ? '#ffb52e' : '#37b6d9';
    ctx.shadowBlur = isNext ? 26 : 12;
    ctx.beginPath(); ctx.arc(0, 0, radius * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1, radius * 0.03);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(0, 0, radius * pulse * 0.9, 0, Math.PI * 2); ctx.stroke();
    // Lanterns around the rim.
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + time * (isNext ? 0.6 : 0.15);
      ctx.fillStyle = isNext ? '#fff0b0' : '#bdefff';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * radius * pulse, Math.sin(a) * radius * pulse, Math.max(1.6, radius * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (isNext) {
      const dist = Math.round(Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z));
      ctx.font = `700 ${Math.max(13, Math.min(22, radius * 0.34))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff7dd';
      ctx.strokeStyle = 'rgba(40,26,0,0.75)'; ctx.lineWidth = 4;
      const label = `${dist} m`;
      ctx.strokeText(label, centre.x, centre.y - radius - 12);
      ctx.fillText(label, centre.x, centre.y - radius - 12);
    }
  }
}

export function drawClouds(ctx, cam, clouds, time, wind) {
  const ordered = clouds.map((c) => ({ c, d: Math.hypot(c.x - cam.pos.x, c.z - cam.pos.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { c } of ordered) {
    const drift = (time * (2 + wind * 7)) % 5200;
    let x = c.x + drift;
    if (x > 2600) x -= 5200;
    const p = cam.project(x, c.y, c.z);
    if (!p || p.depth > 4200) continue;
    const wdt = c.w * p.scale, hgt = wdt * 0.26 * c.puff;
    ctx.fillStyle = 'rgba(255,252,248,0.66)';
    for (const [ox, oy, r] of [[-0.32, 0.08, 0.3], [0, -0.1, 0.42], [0.34, 0.06, 0.3], [0.12, 0.14, 0.34]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * wdt, p.y + oy * hgt, r * wdt, r * hgt * 1.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,205,225,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + hgt * 0.3, wdt * 0.42, hgt * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The courier plane, drawn from behind and slightly above, banking with
// the roll. Big in frame: wings, tail, canopy, spinning prop, nav lights.
export function drawPlane(ctx, w, h, plane, time, particles) {
  const cx = w / 2, cy = h * 0.71;
  const s = Math.min(w, h) / 565;
  ctx.save();
  ctx.translate(cx, cy + Math.sin(time * 2.1) * 3 * s);
  ctx.rotate(plane.roll * 0.82);
  ctx.scale(s, s);
  // Exhaust puffs behind the tail.
  for (const pt of particles) {
    ctx.fillStyle = `rgba(240,244,248,${pt.alpha})`;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
  }
  // Main wing (behind fuselage from this angle, tips swept toward viewer).
  const wingGrad = ctx.createLinearGradient(-215, 0, 215, 0);
  wingGrad.addColorStop(0, '#c8433c'); wingGrad.addColorStop(0.5, '#e4574e'); wingGrad.addColorStop(1, '#c8433c');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-218, 26); ctx.lineTo(-58, -8); ctx.lineTo(58, -8); ctx.lineTo(218, 26);
  ctx.lineTo(206, 48); ctx.lineTo(52, 22); ctx.lineTo(-52, 22); ctx.lineTo(-206, 48);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6ead2';
  ctx.fillRect(-218, 24, 34, 9); ctx.fillRect(184, 24, 34, 9);
  // Aileron lines.
  ctx.strokeStyle = 'rgba(90,20,18,0.55)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-196, 38); ctx.lineTo(-70, 12); ctx.moveTo(196, 38); ctx.lineTo(70, 12); ctx.stroke();
  // Tailplane and fin.
  ctx.fillStyle = '#d94f47';
  ctx.beginPath();
  ctx.moveTo(-86, 66); ctx.lineTo(-20, 50); ctx.lineTo(20, 50); ctx.lineTo(86, 66);
  ctx.lineTo(78, 80); ctx.lineTo(-78, 80); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b73731';
  ctx.beginPath();
  ctx.moveTo(-7, 58); ctx.lineTo(0, -6); ctx.lineTo(9, 58); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6ead2';
  ctx.beginPath(); ctx.arc(1, 22, 7, 0, Math.PI * 2); ctx.fill();
  // Fuselage.
  const bodyGrad = ctx.createLinearGradient(-34, 0, 34, 0);
  bodyGrad.addColorStop(0, '#d8cdb4'); bodyGrad.addColorStop(0.45, '#fbf4e2'); bodyGrad.addColorStop(1, '#cfc2a6');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -88);
  ctx.bezierCurveTo(30, -70, 36, -18, 30, 34);
  ctx.bezierCurveTo(26, 66, 14, 84, 0, 86);
  ctx.bezierCurveTo(-14, 84, -26, 66, -30, 34);
  ctx.bezierCurveTo(-36, -18, -30, -70, 0, -88);
  ctx.closePath(); ctx.fill();
  // Mail stripe and roundel.
  ctx.fillStyle = '#c8433c';
  ctx.fillRect(-31, 30, 62, 10);
  ctx.fillStyle = '#2a6db0';
  ctx.beginPath(); ctx.arc(0, 58, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd24d';
  ctx.beginPath(); ctx.arc(0, 58, 5.5, 0, Math.PI * 2); ctx.fill();
  // Canopy with a pilot silhouette and sky glint.
  const canopy = ctx.createLinearGradient(-20, -70, 20, -10);
  canopy.addColorStop(0, '#bfe6ff'); canopy.addColorStop(0.55, '#4d84ad'); canopy.addColorStop(1, '#274b63');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.moveTo(0, -74);
  ctx.bezierCurveTo(19, -62, 22, -30, 15, -6);
  ctx.lineTo(-15, -6);
  ctx.bezierCurveTo(-22, -30, -19, -62, 0, -74);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(30,34,44,0.85)';
  ctx.beginPath(); ctx.arc(0, -34, 9, 0, Math.PI * 2); ctx.fill(); // pilot helmet
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-8, -52, 5, 14, 0.4, 0, Math.PI * 2); ctx.fill();
  // Propeller blur disc at the nose.
  ctx.save();
  ctx.translate(0, -92);
  ctx.scale(1, 0.3);
  ctx.fillStyle = 'rgba(40,44,52,0.20)';
  ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(plane.propAngle);
  ctx.fillStyle = 'rgba(40,44,52,0.35)';
  ctx.fillRect(-58, -2.5, 116, 5);
  ctx.restore();
  ctx.fillStyle = '#8a4a34';
  ctx.beginPath(); ctx.arc(0, -90, 8, 0, Math.PI * 2); ctx.fill();
  // Nav lights: red left, green right, white strobe.
  const blink = (time % 1.1) < 0.09;
  ctx.fillStyle = '#ff4d4d'; ctx.shadowColor = '#ff4d4d'; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.arc(-214, 34, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4dff88'; ctx.shadowColor = '#4dff88';
  ctx.beginPath(); ctx.arc(214, 34, 5, 0, Math.PI * 2); ctx.fill();
  if (blink) {
    ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 22;
    ctx.beginPath(); ctx.arc(0, 84, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function paletteFor(mission) {
  return PALETTES[mission.time] || PALETTES.dawn;
}
