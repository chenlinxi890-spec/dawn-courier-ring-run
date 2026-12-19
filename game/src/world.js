// The island world: analytic terrain, deterministic trees and villages,
// the home runway, and the courier rings. No assets — everything is maths,
// so the same seed always grows the same island.

import { WORLD } from './config.js';

function gauss(x, z, cx, cz, radius, peak) {
  const dx = x - cx, dz = z - cz;
  return peak * Math.exp(-(dx * dx + dz * dz) / (radius * radius));
}

// Height of the land at (x, z). Sea level is 0; the runway bench is flat.
export function terrainHeight(x, z) {
  let h = -26;
  h += gauss(x, z, -260, -700, 1050, 150);   // home island massif
  h += gauss(x, z, 520, -1500, 800, 118);    // east ridge
  h += gauss(x, z, -950, -2100, 900, 165);   // far peak island
  h += gauss(x, z, 350, 500, 850, 74);       // southern shoulder by the strip
  h += gauss(x, z, -1250, -300, 620, 82);    // west islet
  h += gauss(x, z, 1150, -3200, 1000, 140);  // northern island
  h += 7 * Math.sin(x * 0.004 + z * 0.0021) * Math.cos(z * 0.0034 - x * 0.0016);
  h += 3 * Math.sin(x * 0.017) * Math.sin(z * 0.013);
  // Flatten the runway bench and its approach fans.
  const r = WORLD.runway;
  const dx = Math.max(0, Math.abs(x - r.x) - r.halfWidth - 30);
  const dz = z < r.zMin - 260 ? (r.zMin - 260) - z : z > r.zMax + 260 ? z - (r.zMax + 260) : 0;
  const d = Math.hypot(dx, dz);
  const blend = Math.min(1, d / 340);
  return r.height * (1 - blend) + h * blend;
}

export function onRunway(x, z) {
  const r = WORLD.runway;
  return Math.abs(x - r.x) <= r.halfWidth && z >= r.zMin && z <= r.zMax;
}

// Deterministic pseudo-random from integer lattice coords.
export function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

// Trees near a point: stable positions from a coarse lattice, only where
// the land is green and not on the runway.
export function treesNear(cx, cz, radius) {
  const step = 95, out = [];
  const x0 = Math.floor((cx - radius) / step), x1 = Math.ceil((cx + radius) / step);
  const z0 = Math.floor((cz - radius) / step), z1 = Math.ceil((cz + radius) / step);
  for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
    const jx = hash2(ix, iz), jz = hash2(iz, ix + 977);
    if (jx < 0.34) continue;
    const x = ix * step + jx * step * 0.8, z = iz * step + jz * step * 0.8;
    if (Math.hypot(x - cx, z - cz) > radius) continue;
    const y = terrainHeight(x, z);
    if (y < 9 || y > 92 || onRunway(x, z)) continue;
    out.push({ x, y, z, s: 0.75 + hash2(ix + 31, iz - 7) * 0.9, pine: hash2(ix - 5, iz + 41) > 0.45 });
  }
  return out;
}

// Fixed landmarks the pilot can navigate by.
export const LANDMARKS = [
  { kind: 'lighthouse', x: -640, z: 260, name: 'Gull Light' },
  { kind: 'windmill', x: 300, z: -420, name: 'Miller\'s Hill' },
  { kind: 'village', x: 190, z: 880, name: 'Home Village' },
  { kind: 'village', x: -520, z: -1250, name: 'West Cove' },
  { kind: 'tower', x: 90, z: 820, name: 'Tower' },
  { kind: 'hangar', x: -120, z: 700, name: 'Mail Hangar' },
];

export function makeRings(mission) {
  return mission.rings.map(([x, y, z], i) => ({ x, y, z, index: i, taken: false, centreBonus: 0 }));
}

// Clouds: a fixed bank of billboards drifting slowly with the wind.
export function makeClouds(seed = 7) {
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    const a = hash2(i, seed), b = hash2(seed, i + 13), c = hash2(i + 101, seed + 5);
    clouds.push({
      x: (a - 0.5) * 5200, y: 660 + c * 320, z: 1400 - b * 5600,
      w: 170 + a * 260, puff: 0.6 + b * 0.7,
    });
  }
  return clouds;
}
