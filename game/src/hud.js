// Instruments and screens: compass tape, speed and altitude tapes,
// attitude ball, throttle / fuel / damage gauges, minimap, mission
// panel, warnings, title screen, cockpit dashboard and the debrief.

import { HELP_LINES, MISSIONS, PLANE, WORLD } from './config.js';
import { headingDeg } from './flight.js';
import { terrainHeight } from './world.js';

const FONT = 'system-ui, "Segoe UI", sans-serif';

function panel(ctx, x, y, w, h, alpha = 0.55) {
  ctx.fillStyle = `rgba(10,22,36,${alpha})`;
  ctx.strokeStyle = 'rgba(170,220,255,0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill(); ctx.stroke();
}

function text(ctx, str, x, y, size, colour = '#eef6ff', align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

export function drawCompass(ctx, w, plane) {
  const cx = w / 2, y = 34, half = Math.min(300, w * 0.3);
  panel(ctx, cx - half, 12, half * 2, 44, 0.45);
  const hdg = headingDeg(plane);
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - half + 6, 14, half * 2 - 12, 40); ctx.clip();
  const pxPerDeg = half / 55;
  for (let d = -70; d <= 70; d += 5) {
    let deg = Math.round((hdg + d) / 5) * 5;
    const off = (deg - hdg) * pxPerDeg;
    deg = ((deg % 360) + 360) % 360;
    const x = cx + off;
    const major = deg % 30 === 0;
    ctx.strokeStyle = 'rgba(220,240,255,0.85)';
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, 44); ctx.lineTo(x, major ? 30 : 37); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] || String(deg / 10).padStart(2, '0');
      text(ctx, label, x, 28, 15, deg % 90 === 0 ? '#ffd24d' : '#dceeff', 'center', 700);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd24d';
  ctx.beginPath();
  ctx.moveTo(cx - 8, 56); ctx.lineTo(cx + 8, 56); ctx.lineTo(cx, 66); ctx.closePath(); ctx.fill();
  text(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, cx, 86, 17, '#ffffff', 'center', 800);
}

function tape(ctx, x, y, h, value, step, label, unit, colour, warnBelow = null) {
  panel(ctx, x, y, 86, h, 0.45);
  text(ctx, label, x + 43, y + 20, 12, '#9fd0f2', 'center', 700);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 3, y + 26, 80, h - 58); ctx.clip();
  const pxPer = (h - 70) / (step * 4);
  const base = Math.round(value / step) * step;
  for (let v = base - step * 3; v <= base + step * 3; v += step) {
    const yy = y + h / 2 - (v - value) * pxPer;
    ctx.strokeStyle = 'rgba(220,240,255,0.7)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 10, yy); ctx.lineTo(x + 30, yy); ctx.stroke();
    text(ctx, String(v), x + 76, yy + 5, 14, '#dceeff', 'right', 600);
  }
  ctx.restore();
  const danger = warnBelow !== null && value < warnBelow;
  ctx.fillStyle = danger ? '#c0392b' : '#123a56';
  ctx.strokeStyle = danger ? '#ff8a7a' : colour;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x + 8, y + h / 2 - 17, 70, 34, 7); ctx.fill(); ctx.stroke();
  text(ctx, `${Math.round(value)}`, x + 43, y + h / 2 + 7, 21, '#ffffff', 'center', 800);
  text(ctx, unit, x + 43, y + h - 10, 11, '#9fd0f2', 'center', 600);
}

export function drawTapes(ctx, w, h, plane) {
  const tapeH = Math.min(320, h * 0.44), y = h * 0.3;
  tape(ctx, 18, y, tapeH, plane.speed, 10, 'SPEED', 'knots', '#6ee1ff', PLANE.minSpeed + 6);
  tape(ctx, w - 104, y, tapeH, plane.y * 3.28, 100, 'ALTITUDE', 'feet', '#ffd24d');
  // Vertical speed arrow beside the altitude tape.
  const vs = plane.verticalSpeed;
  const ay = y + tapeH / 2 - Math.max(-90, Math.min(90, vs * 3));
  ctx.fillStyle = vs >= 0 ? '#7dff9a' : '#ffb27a';
  ctx.beginPath();
  ctx.moveTo(w - 118, ay); ctx.lineTo(w - 108, ay - 7); ctx.lineTo(w - 108, ay + 7);
  ctx.closePath(); ctx.fill();
}

export function drawAttitude(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.5;
  ctx.fillStyle = '#5aa7d6'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6;
  for (const d of [-0.35, 0.35]) {
    ctx.beginPath(); ctx.moveTo(-r * 0.34, pitchPx + d * r); ctx.lineTo(r * 0.34, pitchPx + d * r); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(170,220,255,0.6)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd24d'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x, y + r * 0.14);
  ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.62, y);
  ctx.stroke();
  ctx.fillStyle = '#ffd24d';
  ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
}

function gauge(ctx, x, y, w, label, frac, colour, valueText) {
  text(ctx, label, x, y + 4, 12, '#9fd0f2', 'left', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x + 74, y - 8, w, 14, 6); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x + 74, y - 8, Math.max(0, Math.min(1, frac)) * w, 14, 6); ctx.fill();
  text(ctx, valueText, x + 82 + w, y + 4, 13, '#eef6ff', 'left', 700);
}

export function drawGauges(ctx, w, h, plane, mission) {
  const pw = 330, x = 18, y = h - 118;
  panel(ctx, x, y, pw, 100, 0.5);
  gauge(ctx, x + 16, y + 26, 150, 'THROTTLE', plane.throttle, '#6ee1ff', `${Math.round(plane.throttle * 100)}%`);
  const fuelFrac = plane.fuel / mission.fuel;
  gauge(ctx, x + 16, y + 54, 150, 'FUEL', fuelFrac, fuelFrac < 0.22 ? '#ff6b57' : '#ffd24d', `${Math.round(plane.fuel)}`);
  gauge(ctx, x + 16, y + 82, 150, 'AIRFRAME', 1 - plane.damage / 100,
    plane.damage > 55 ? '#ff6b57' : '#7dff9a', `${100 - Math.round(plane.damage)}%`);
  drawAttitude(ctx, w - 92, h - 92, 62, plane);
}

export function drawMissionPanel(ctx, state, mission) {
  const x = 18, y = 16, w = 322;
  panel(ctx, x, y, w, 118, 0.5);
  text(ctx, mission.name.toUpperCase(), x + 16, y + 28, 16, '#ffd24d', 'left', 800);
  const done = state.nextRing, total = mission.rings.length;
  if (done < total) {
    text(ctx, `Ring ${done + 1} of ${total} — follow the gold beacon`, x + 16, y + 54, 15, '#eef6ff');
  } else {
    text(ctx, 'All rings threaded — climb, head home, LAND!', x + 16, y + 54, 15, '#7dff9a', 'left', 800);
  }
  // Ring pips.
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < done ? '#ffd24d' : i === done ? '#fff3c4' : 'rgba(160,200,230,0.4)';
    ctx.beginPath(); ctx.arc(x + 24 + i * 24, y + 78, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,22,36,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  const mins = Math.floor(state.time / 60), secs = Math.floor(state.time % 60);
  text(ctx, `Score ${state.score}`, x + 16, y + 106, 16, '#ffffff', 'left', 800);
  text(ctx, `${mins}:${String(secs).padStart(2, '0')}`, x + w - 16, y + 106, 16, '#9fd0f2', 'right', 700);
}

export function drawMinimap(ctx, w, plane, rings, nextRing) {
  const r = 78, cx = w - 104, cy = 112;
  ctx.fillStyle = 'rgba(16,52,74,0.72)';
  ctx.strokeStyle = 'rgba(170,220,255,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, Math.PI * 2); ctx.clip();
  const scale = r / 2600;
  // Land blobs.
  ctx.fillStyle = 'rgba(93,156,89,0.85)';
  for (const [lx, lz, lr] of [[-260, -700, 900], [520, -1500, 700], [-950, -2100, 780], [350, 500, 720], [-1250, -300, 540], [1150, -3200, 860]]) {
    ctx.beginPath();
    ctx.ellipse(cx + (lx - plane.x) * scale, cy + (lz - plane.z) * scale, lr * scale, lr * scale * 0.86, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Runway.
  ctx.strokeStyle = '#ffd24d'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx + (WORLD.runway.x - plane.x) * scale, cy + (WORLD.runway.zMin - plane.z) * scale);
  ctx.lineTo(cx + (WORLD.runway.x - plane.x) * scale, cy + (WORLD.runway.zMax - plane.z) * scale);
  ctx.stroke();
  // Rings.
  rings.forEach((ring, i) => {
    if (ring.taken) return;
    ctx.fillStyle = i === nextRing ? '#ffd24d' : 'rgba(110,225,255,0.85)';
    ctx.beginPath();
    ctx.arc(cx + (ring.x - plane.x) * scale, cy + (ring.z - plane.z) * scale, i === nextRing ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
  // Plane wedge, rotated to heading (map is north-up).
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, 'N', cx, cy - r - 6, 13, '#ffd24d', 'center', 800);
}

// Arrow at the screen edge pointing toward the next ring / runway.
export function drawTargetArrow(ctx, w, h, plane, target, label) {
  const dx = target.x - plane.x, dz = target.z - plane.z;
  const bearing = Math.atan2(dx, -dz);
  let rel = bearing - plane.heading;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  if (Math.abs(rel) < 0.55) return; // already in view
  const cx = w / 2, cy = h * 0.46, rad = Math.min(w, h) * 0.34;
  const x = cx + Math.sin(rel) * rad, y = cy - Math.cos(rel) * rad * 0.72;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rel);
  ctx.fillStyle = '#ffd24d';
  ctx.shadowColor = '#ffb52e'; ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, -20); ctx.lineTo(13, 12); ctx.lineTo(0, 5); ctx.lineTo(-13, 12);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, label, x, y + 34, 13, '#fff3c4', 'center', 700);
}

export function drawWarnings(ctx, w, h, plane, state, time) {
  const msgs = [];
  if (plane.stalled) msgs.push(['STALL — nose down, add power!', '#ff6b57']);
  if (plane.fuel <= 0) msgs.push(['TANK DRY — glide to the strip', '#ffb27a']);
  else if (plane.fuel < 16) msgs.push(['LOW FUEL', '#ffd24d']);
  const agl = plane.y - Math.max(terrainHeight(plane.x, plane.z), 0);
  if (agl < 42 && plane.verticalSpeed < -9 && !plane.grounded) msgs.push(['PULL UP', '#ff6b57']);
  if (state.flash && time < state.flashUntil) msgs.push([state.flash, '#7dff9a']);
  msgs.forEach(([msg, colour], i) => {
    const y = h * 0.2 + i * 40;
    if (msg.startsWith('STALL') || msg === 'PULL UP') {
      if (Math.floor(time * 3) % 2 === 0) return;
    }
    ctx.font = `800 26px ${FONT}`;
    const tw = ctx.measureText(msg).width;
    panel(ctx, w / 2 - tw / 2 - 18, y - 30, tw + 36, 42, 0.62);
    text(ctx, msg, w / 2, y, 26, colour, 'center', 800);
  });
}

export function drawReticle(ctx, w, h, plane) {
  const cx = w / 2, cy = h * 0.52;
  ctx.strokeStyle = 'rgba(255,240,190,0.9)';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 22, cy);
  ctx.moveTo(cx + 22, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 30); ctx.lineTo(cx, cy - 22);
  ctx.stroke();
  ctx.fillStyle = '#ffd24d';
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
  void plane;
}

export function drawCockpit(ctx, w, h, plane, state, mission) {
  // Dashboard across the bottom with lit round gauges.
  const top = h * 0.74;
  const grad = ctx.createLinearGradient(0, top, 0, h);
  grad.addColorStop(0, '#3a2f28'); grad.addColorStop(0.14, '#241d18'); grad.addColorStop(1, '#171310');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, top + 46);
  ctx.quadraticCurveTo(w / 2, top - 58, w, top + 46);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,0.5)'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, top + 46); ctx.quadraticCurveTo(w / 2, top - 58, w, top + 46); ctx.stroke();
  // Windscreen posts.
  ctx.fillStyle = 'rgba(24,19,16,0.92)';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.055, 0); ctx.lineTo(w * 0.13, top + 30); ctx.lineTo(0, top + 60); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(w * 0.945, 0); ctx.lineTo(w * 0.87, top + 30); ctx.lineTo(w, top + 60); ctx.closePath(); ctx.fill();
  const dial = (x, y, r, label, value, frac, colour) => {
    ctx.fillStyle = '#10161e';
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + i * Math.PI * 1.5 / 10;
      ctx.strokeStyle = 'rgba(230,240,250,0.8)'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
      ctx.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93);
      ctx.stroke();
    }
    const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
    ctx.strokeStyle = colour; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); ctx.stroke();
    ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.arc(x, y, 4.4, 0, Math.PI * 2); ctx.fill();
    text(ctx, label, x, y + r * 0.62, 11, '#c9b98f', 'center', 700);
    text(ctx, value, x, y - r * 0.34, 15, '#ffffff', 'center', 800);
  };
  const cy = top + (h - top) * 0.52, r = Math.min(58, (h - top) * 0.34);
  dial(w * 0.3, cy, r, 'KNOTS', String(Math.round(plane.speed)), plane.speed / 130, '#6ee1ff');
  drawAttitude(ctx, w * 0.5, cy, r * 1.06, plane);
  dial(w * 0.7, cy, r, 'FEET', String(Math.round(plane.y * 3.28)), (plane.y * 3.28) / 3000, '#ffd24d');
  dial(w * 0.155, cy + 8, r * 0.72, 'FUEL', String(Math.round(plane.fuel)), plane.fuel / mission.fuel, '#ffb27a');
  dial(w * 0.845, cy + 8, r * 0.72, 'RPM', String(Math.round(plane.throttle * 100)), plane.throttle, '#7dff9a');
  // Yoke.
  ctx.save();
  ctx.translate(w / 2, h + 6);
  ctx.rotate(plane.roll * 0.55);
  ctx.strokeStyle = '#0e0c0a'; ctx.lineWidth = 15;
  ctx.beginPath(); ctx.arc(0, 0, 92, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  ctx.restore();
  void state;
}

export function drawTitle(ctx, w, h, selected, time) {
  ctx.fillStyle = 'rgba(8,20,36,0.34)';
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  text(ctx, 'DAWN COURIER', cx, h * 0.17, Math.min(76, w * 0.062), '#ffffff', 'center', 900);
  ctx.save();
  ctx.shadowColor = '#ffb52e'; ctx.shadowBlur = 22;
  text(ctx, '· RING RUN ·', cx, h * 0.17 + 52, 30, '#ffd24d', 'center', 800);
  ctx.restore();
  text(ctx, 'Fly the island mail run: thread the courier rings, mind the fuel, land her gentle.',
    cx, h * 0.17 + 88, 17, '#e8f3ff', 'center', 600);
  // Mission cards.
  const cardW = Math.min(330, w * 0.3), cardH = 148, gap = 18;
  const totalW = cardW * 3 + gap * 2;
  const x0 = cx - totalW / 2, y0 = h * 0.44;
  const cards = [];
  MISSIONS.forEach((m, i) => {
    const x = x0 + i * (cardW + gap);
    cards.push({ x, y: y0, w: cardW, h: cardH, index: i });
    panel(ctx, x, y0, cardW, cardH, i === selected ? 0.82 : 0.58);
    if (i === selected) {
      ctx.strokeStyle = '#ffd24d'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.roundRect(x, y0, cardW, cardH, 12); ctx.stroke();
    }
    text(ctx, m.name, x + 18, y0 + 36, 20, i === selected ? '#ffd24d' : '#ffffff', 'left', 800);
    wrapText(ctx, m.brief, x + 18, y0 + 64, cardW - 36, 21, 15, '#dceeff');
    wrapText(ctx, m.goal, x + 18, y0 + 112, cardW - 36, 20, 13.5, '#9fd0f2');
  });
  const blink = Math.floor(time * 1.6) % 2 === 0;
  text(ctx, blink ? 'Press ENTER or click a mission to take off' : 'Press ENTER or click a mission to take off',
    cx, y0 + cardH + 46, 20, '#ffffff', 'center', 800);
  HELP_LINES.forEach((line, i) => {
    text(ctx, line, cx, y0 + cardH + 82 + i * 24, 15, 'rgba(220,238,255,0.92)', 'center', 600);
  });
  return cards;
}

function wrapText(ctx, str, x, y, maxW, lineH, size, colour) {
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.fillStyle = colour;
  ctx.textAlign = 'left';
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy); line = word; yy += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

export function drawDebrief(ctx, w, h, state, mission, plane) {
  ctx.fillStyle = 'rgba(8,20,36,0.5)';
  ctx.fillRect(0, 0, w, h);
  const pw = Math.min(560, w * 0.86), ph = 430;
  const x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 0.88);
  const crashed = state.outcome === 'crashed';
  text(ctx, crashed ? 'SORTIE LOST' : 'MAIL DELIVERED', w / 2, y + 58, 38,
    crashed ? '#ff8a7a' : '#7dff9a', 'center', 900);
  text(ctx, crashed ? 'The island keeps another courier. The mail, mostly, survived.'
    : `${mission.name} complete — every village got its letters.`,
    w / 2, y + 92, 16, '#dceeff', 'center', 600);
  const rows = [
    ['Rings threaded', `${state.nextRing} / ${mission.rings.length}`],
    ['Ring points', String(state.ringPoints)],
    ['Landing', state.landing ? `${state.landing.word}  (+${state.landing.score})` : '—'],
    ['Fuel remaining', `${Math.round(plane.fuel)}  (+${state.fuelBonus})`],
    ['Airframe', `${100 - Math.round(plane.damage)}%`],
    ['Sortie time', `${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, '0')}`],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, x + 56, y + 140 + i * 36, 17, '#9fd0f2', 'left', 600);
    text(ctx, v, x + pw - 56, y + 140 + i * 36, 17, '#ffffff', 'right', 800);
  });
  ctx.strokeStyle = 'rgba(170,220,255,0.4)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x + 56, y + 140 + rows.length * 36 - 22); ctx.lineTo(x + pw - 56, y + 140 + rows.length * 36 - 22); ctx.stroke();
  text(ctx, 'TOTAL SCORE', x + 56, y + ph - 58, 19, '#ffd24d', 'left', 800);
  text(ctx, String(state.score), x + pw - 56, y + ph - 58, 30, '#ffd24d', 'right', 900);
  text(ctx, 'ENTER — fly again      1 / 2 / 3 — change mission', w / 2, y + ph - 20, 15, '#dceeff', 'center', 700);
}

export function drawPaused(ctx, w, h) {
  ctx.fillStyle = 'rgba(8,20,36,0.45)';
  ctx.fillRect(0, 0, w, h);
  text(ctx, 'PAUSED', w / 2, h / 2 - 10, 44, '#ffffff', 'center', 900);
  text(ctx, 'P to resume · the island waits', w / 2, h / 2 + 30, 17, '#dceeff', 'center', 600);
}
