export const SAVE_VERSION = 1;
export const DEFAULT_SETTINGS = Object.freeze({
  quality: 'auto',
  clarity: false,
  motion: true,
  sound: true
});
export const TIERS = Object.freeze(['Bronze', 'Silver', 'Gold', 'Platinum', 'SSL']);

export function applyRaceResult(career, result) {
  if (!career || !Number.isInteger(result.position) || result.position < 1 ||
      result.position > result.total || !Number.isFinite(result.elapsed)) return career;
  const index = Math.max(0, TIERS.indexOf(career.tier));
  const prize = [2500, 1800, 1200, 800, 400, 0][result.position-1] ?? 0;
  const adjustment = result.position === result.total ? -Math.round(650*(1+index*0.6)) : Math.round(prize*(1+index*0.6));
  const wins = career.wins + (result.position === 1 ? 1 : 0);
  const tierIndex = [0,3,6,10,15].filter(threshold => wins >= threshold).length-1;
  return { ...career, wins, money: career.money+adjustment, tier: TIERS[Math.max(index,tierIndex)],
    raceHistory: [...(career.raceHistory || []), { ...result, adjustment, date: new Date().toISOString() }] };
}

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
    clarity: typeof settings.clarity === 'boolean' ? settings.clarity : false,
    motion: typeof settings.motion === 'boolean' ? settings.motion : true,
    sound: typeof settings.sound === 'boolean' ? settings.sound : true
  };
}
