// Flight model: throttle, pitch, banked turns, stall, wind, fuel,
// airframe damage, ring threading and the landing judgement.
// Heading 0 = north (-z), increasing clockwise seen from above.

import { PLANE, WORLD } from './config.js';
import { terrainHeight, onRunway } from './world.js';

export function forwardVector(p) {
  const cp = Math.cos(p.pitch);
  return { x: Math.sin(p.heading) * cp, y: Math.sin(p.pitch), z: -Math.cos(p.heading) * cp };
}

export function newPlane(mission) {
  const s = WORLD.start;
  return {
    x: s.x, y: s.y, z: s.z, heading: s.heading,
    pitch: 0, roll: 0, speed: 68, throttle: 0.62,
    fuel: mission.fuel, damage: 0, stalled: false,
    verticalSpeed: 0, grounded: false, propAngle: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// input: {pitch:-1..1 (pull up positive), roll:-1..1, throttleDelta, boost}
// Returns events: 'ring' | 'stall' | 'scrape' | 'landed' | 'crashed' | 'dry'
export function stepFlight(p, input, dt, mission, rings, state) {
  const events = [];
  if (p.grounded) return events;

  // Throttle and speed: the engine pulls toward a throttle-set speed,
  // gravity trades height for speed in a dive and bleeds it in a climb.
  p.throttle = clamp(p.throttle + input.throttleDelta * dt, 0, 1);
  const boost = input.boost && p.fuel > 0 ? 26 : 0;
  const target = 16 + p.throttle * (PLANE.maxSpeed - 16) + boost;
  p.speed += (target - p.speed) * Math.min(1, dt * 0.55);
  p.speed -= Math.sin(p.pitch) * 34 * dt;
  p.speed = clamp(p.speed, 8, PLANE.maxSpeed + 34);

  // Fuel: full throttle and boost drink; a dry tank means gliding home.
  if (p.fuel > 0) {
    p.fuel = Math.max(0, p.fuel - PLANE.fuelBurn * (0.25 + p.throttle) * (input.boost ? 2.2 : 1) * dt);
    if (p.fuel === 0) events.push('dry');
  } else {
    p.throttle = Math.max(0, p.throttle - dt * 0.8);
  }

  // Stall: too slow and the nose drops whether you like it or not.
  const wasStalled = p.stalled;
  p.stalled = p.speed < PLANE.minSpeed;
  if (p.stalled && !wasStalled) events.push('stall');

  // Pitch and roll answer slower at low speed — controls feel heavy.
  const authority = clamp(p.speed / 70, 0.35, 1.15);
  const pitchTarget = p.stalled ? -0.42 : input.pitch * PLANE.maxPitch;
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.6 * authority);
  const rollTarget = input.roll * PLANE.maxRoll;
  p.roll += (rollTarget - p.roll) * Math.min(1, dt * 3.4 * authority);

  // A banked wing turns the nose; steep bank at low speed sinks.
  p.heading += Math.sin(p.roll) * dt * 0.85 * clamp(p.speed / 68, 0.5, 1.3);
  const sink = (1 - Math.cos(p.roll)) * 14 + (p.stalled ? 26 : 0);

  const f = forwardVector(p);
  const windX = mission.wind * Math.sin(state.time * 0.23) * 9;
  const windZ = mission.wind * Math.cos(state.time * 0.17) * 6;
  const prevY = p.y;
  p.x += (f.x * p.speed + windX) * dt;
  p.z += (f.z * p.speed + windZ) * dt;
  // Ground effect: a cushion of air under the wing on short final.
  const agl = p.y - Math.max(terrainHeight(p.x, p.z), 0);
  const groundEffect = agl < 30 && p.speed > PLANE.minSpeed ? (30 - agl) * 0.14 : 0;
  p.y += (f.y * p.speed - sink + (p.speed - 60) * 0.085 + groundEffect) * dt;
  p.verticalSpeed = dt > 0 ? (p.y - prevY) / dt : 0;
  p.propAngle += dt * (6 + p.throttle * 46);

  // Ring threading: only the next ring counts, centre hits pay more.
  const ring = rings[state.nextRing];
  if (ring && !ring.taken) {
    const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
    if (d < PLANE.ringRadius) {
      ring.taken = true;
      ring.centreBonus = Math.round(60 * (1 - d / PLANE.ringRadius));
      state.nextRing++;
      events.push('ring');
    }
  }

  // Ground contact: a landing, a scrape, or a crash.
  const ground = Math.max(terrainHeight(p.x, p.z), 0);
  if (p.y <= ground + 3.2) {
    // The graded bench either end of the strip counts as a touchdown zone.
    const r = WORLD.runway;
    const onStrip = onRunway(p.x, p.z)
      || (Math.abs(p.x - r.x) <= r.halfWidth + 8 && p.z >= r.zMin - 70 && p.z <= r.zMax + 110);
    const axisError = Math.min(
      Math.abs(((p.heading % Math.PI) + Math.PI) % Math.PI),
      Math.PI - Math.abs(((p.heading % Math.PI) + Math.PI) % Math.PI));
    const gentle = p.verticalSpeed > -16 && Math.abs(p.roll) < 0.4;
    if (onStrip && gentle && p.speed < 68 && axisError < 0.5) {
      p.y = ground + 3.2; p.grounded = true;
      state.landing = gradeLanding(p, axisError);
      events.push('landed');
    } else if (p.verticalSpeed > -20 && p.speed > PLANE.minSpeed && ground > 0.5) {
      // Scrape: bounce off the hillside, bent but flying.
      p.y = ground + 9;
      p.pitch = Math.max(p.pitch, 0.16);
      p.speed *= 0.82;
      p.damage = Math.min(100, p.damage + 22);
      events.push(p.damage >= 100 ? 'crashed' : 'scrape');
      if (p.damage >= 100) p.grounded = true;
    } else {
      p.y = ground + 3.2; p.grounded = true;
      p.damage = 100;
      events.push('crashed');
    }
  }
  p.y = Math.min(p.y, 900);
  return events;
}

export function gradeLanding(p, axisError) {
  let score = 300;
  score -= Math.abs(p.x - WORLD.runway.x) * 4;          // centreline
  score -= Math.max(0, p.speed - 34) * 5;               // float / speed
  score -= Math.abs(p.verticalSpeed) * 9;               // firmness
  score -= axisError * 160;                             // alignment
  score = Math.max(40, Math.round(score));
  const word = score >= 250 ? 'GREASED IT' : score >= 180 ? 'SMOOTH' : score >= 110 ? 'FIRM' : 'BOUNCED IN';
  return { score, word };
}

export function headingDeg(p) {
  return ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
}
