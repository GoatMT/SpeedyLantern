export const SAVE_VERSION = 1;
export const DEFAULT_SETTINGS = Object.freeze({
  quality: 'auto',
  motion: true,
  sound: true
});

export function createCareer(name) {
  const cleanName = String(name ?? '').trim().replace(/\s+/g, ' ');
  if (cleanName.length < 2 || cleanName.length > 24) {
    throw new Error('Driver name must be between 2 and 24 characters.');
  }
  return {
    version: SAVE_VERSION,
    driver: { name: cleanName, type: 'custom' },
    money: 25000,
    tier: 'Bronze',
    wins: 0,
    cars: [],
    houses: [],
    raceHistory: [],
    tutorials: [],
    settings: { ...DEFAULT_SETTINGS },
    createdAt: new Date().toISOString()
  };
}

export function normalizeSettings(settings = {}) {
  return {
    quality: ['auto', 'low', 'high'].includes(settings.quality) ? settings.quality : 'auto',
    motion: typeof settings.motion === 'boolean' ? settings.motion : true,
    sound: typeof settings.sound === 'boolean' ? settings.sound : true
  };
}
