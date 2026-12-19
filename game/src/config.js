// Dawn Courier: Ring Run — mission definitions and flight constants.
// You are the dawn mail pilot for a chain of island villages. Thread the
// glowing courier rings in order, mind fuel and airframe, then put the
// plane down gently on the home runway to finish the sortie.

export const WORLD = {
  seaLevel: 0,
  runway: { x: 0, zMin: 150, zMax: 760, halfWidth: 34, height: 6, headingDeg: 0 },
  start: { x: 0, y: 210, z: 1150, heading: 0 }, // heading 0 = north (-z), toward the rings
};

export const PLANE = {
  minSpeed: 24,        // knots-ish; below this the wing stalls
  maxSpeed: 118,
  cruiseSpeed: 72,
  maxPitch: 0.62,      // radians
  maxRoll: 1.05,
  ringRadius: 46,
  fuelBurn: 0.55,      // per second at full throttle
};

export const MISSIONS = [
  {
    id: 'ring-run',
    name: '1 · Ring Run',
    brief: 'Ten courier rings over the home island. Calm dawn air.',
    goal: 'Thread all 10 rings, then land on the runway.',
    fuel: 100, wind: 0, time: 'dawn',
    rings: [
      [0, 215, 760], [-150, 240, 350], [-330, 205, -80], [-210, 285, -520],
      [60, 320, -860], [330, 255, -1120], [430, 190, -1520], [180, 240, -1900],
      [-160, 300, -2150], [-420, 235, -2480],
    ],
  },
  {
    id: 'canyon-courier',
    name: '2 · Canyon Courier',
    brief: 'Twelve low rings through the ridge gap. Gusts, lean fuel.',
    goal: 'Stay low, ride the gusts, land with fumes to spare.',
    fuel: 72, wind: 1, time: 'morning',
    rings: [
      [120, 165, 700], [330, 140, 260], [470, 175, -220], [300, 130, -700],
      [40, 180, -1050], [-260, 135, -1350], [-480, 185, -1700], [-330, 150, -2100],
      [-40, 205, -2380], [260, 160, -2680], [430, 215, -3050], [150, 260, -3400],
    ],
  },
  {
    id: 'dusk-landing',
    name: '3 · Dusk Landing',
    brief: 'Six rings at last light, then a precision landing.',
    goal: 'Rings count double; a greased landing is the prize.',
    fuel: 88, wind: 0.5, time: 'dusk',
    rings: [
      [-120, 230, 720], [-360, 265, 240], [-300, 200, -300],
      [40, 280, -680], [340, 225, -1050], [300, 300, -1500],
    ],
  },
];

export const PALETTES = {
  dawn:    { skyTop: '#274b73', skyMid: '#7fb2d9', horizon: '#ffd9a0', sun: '#fff3c4', sea: '#1d5f7a', fog: 'rgba(255,214,160,0.16)' },
  morning: { skyTop: '#2a6db0', skyMid: '#8fc7e8', horizon: '#eaf6ff', sun: '#ffffff', sea: '#17708f', fog: 'rgba(220,240,255,0.12)' },
  dusk:    { skyTop: '#2c2a5e', skyMid: '#8a5a8e', horizon: '#ff9e64', sun: '#ffd27a', sea: '#274b6e', fog: 'rgba(255,158,100,0.18)' },
};

export const HELP_LINES = [
  'Steer:  Arrow keys / WASD  (or hold mouse and drag)',
  'Throttle:  Shift up · Ctrl / C down · Space = boost',
  'Camera:  V chase / cockpit      Pause: P      Sound: M',
  'Thread the GOLD ring next. Mind stall speed and fuel.',
  'Finish: land slow and flat on the lit runway strip.',
];
