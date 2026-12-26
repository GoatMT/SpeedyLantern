import { CARS } from './cars.js';
export const HOUSES = Object.freeze({
  'circuit-loft': { name: 'Circuit Loft', slots: 2, price: 6000 },
  'paddock-house': { name: 'Paddock House', slots: 4, price: 22000 },
  'lantern-estate': { name: 'Lantern Estate', slots: 8, price: 60000 }
});
export function garageCapacity(career) {
  return 1 + (career?.houses || []).reduce((sum, id) => sum+(HOUSES[id]?.slots || 0), 0);
}
export function purchase(career, type, id) {
  if (!career) throw new Error('Create a career first.');
  const item = type === 'car' ? CARS[id] : type === 'house' ? HOUSES[id] : null;
  if (!item) throw new Error('Item unavailable.');
  const key = type === 'car' ? 'cars' : 'houses', owned = career[key] || [];
  if (owned.includes(id)) throw new Error('You already own this.');
  if (type === 'car' && owned.length >= garageCapacity(career)) throw new Error('Your garage is full. Buy a house for more space.');
  if (career.money < item.price) throw new Error('You need more money for this purchase.');
  return { ...career, money: career.money-item.price, [key]: [...owned, id] };
}
export function rentalPrice(id, tier) {
  const tierIndex = ['Bronze','Silver','Gold','Platinum','SSL'].indexOf(tier);
  return Math.round((CARS[id]?.price || 0)*0.035*(1+Math.max(0,tierIndex)*0.15));
}
