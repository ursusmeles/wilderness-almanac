// Saved campaign presentation; these presets never change map replay data.
export const TIMES_OF_DAY = ['dawn', 'day', 'dusk', 'night'];
export const timeOfDay = (value) => (TIMES_OF_DAY.includes(value) ? value : 'day');
export const nextTimeOfDay = (value) =>
  TIMES_OF_DAY[(TIMES_OF_DAY.indexOf(timeOfDay(value)) + 1) % TIMES_OF_DAY.length];
const dayWind = { strength: 1.2, gustPeriod: 18 };
const ordinaryWind = { strength: 1, gustPeriod: 24 };
export const windForTimeOfDay = (value) => (timeOfDay(value) === 'day' ? dayWind : ordinaryWind);

export const DAYLIGHT = {
  day: {
    sky: '#b5ddff',
    ground: '#e7c2a8',
    ambient: 1.75,
    sun: '#fff2d6',
    intensity: 3.72,
    position: [-27, 30, 7],
    road: '#281b0f',
    water: '#001017',
    glints: '#5c726d',
    shadowExtent: 24,
    shadowFar: 90,
    shadowOpacity: 0.17,
    glow: 0,
    windows: 0,
    pools: 0,
  },
  dawn: {
    sky: '#ffe2ee',
    ground: '#97788e',
    ambient: 2.05,
    sun: '#ffd2df',
    intensity: 3.0,
    position: [34.64, 14, -20],
    road: '#000000',
    water: '#000000',
    glints: '#bb798c',
    shadowExtent: 30,
    shadowFar: 130,
    shadowOpacity: 0.2,
    glow: 0,
    windows: 0,
    pools: 0,
  },
  dusk: {
    sky: '#d8afff',
    ground: '#ba7d9e',
    ambient: 1.66,
    sun: '#ff9a42',
    intensity: 5.85,
    position: [-38, 12.5, 20],
    road: '#341f16',
    water: '#321e31',
    glints: '#e68d51',
    shadowExtent: 30,
    shadowFar: 130,
    shadowOpacity: 0.25,
    glow: 0.74,
    windows: 1.25,
    pools: 0.42,
  },
  night: {
    sky: '#878aed',
    ground: '#5b418b',
    ambient: 1.23,
    sun: '#76dafa',
    intensity: 2.2,
    position: [27, 19, -28],
    road: '#231c2b',
    water: '#10354c',
    glints: '#5994bb',
    shadowExtent: 24,
    shadowFar: 90,
    shadowOpacity: 0.14,
    glow: 1,
    windows: 1.44,
    pools: 0.45,
  },
};
