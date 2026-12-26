// Run from the project folder when the local LSL seasons change.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const source = resolve(root, '../LSL Game');
const clubNames = [
  'Silver Crest Racing','Fuelstone Motorsport','Shifa Apex Racing','Palace Velocity','Gangat Circuit Club','Memon Trackworks',
  'Amax Racing Works','Bookstone Motorsport','Ironmark Circuit','Dhahabiya Speed Club','Builder Apex Racing',
  'Haulmark Racing','Rafik Track Team','Refuel Velocity','Rawaha Circuit Club','Ember Haulers Racing',
  'Leeward Motorsport','Memon Velocity','Gangat Racing Works','Sharp Apex Club','Amax Velocity Club',
  'Silver Circuit Racing','Fuelstone Track Club','Shifa Circuit Works'
];
const tiers = ['Bronze','Silver','Gold','Platinum','SSL'];
const clubs = [], players = new Map();
const logoDir = resolve(root, 'public/club-logos');
await mkdir(logoDir, { recursive: true });
for (const year of [2024,2025,2026]) {
  const season = JSON.parse(await readFile(resolve(source, 'data', year+'.json'), 'utf8'));
  for (const team of season.teams) {
    const id = year+'-'+team.id, name = clubNames[clubs.length];
    if (!name) throw new Error('Add a unique racing club name for '+id);
    const file = team.logo ? id+extname(team.logo) : null;
    if (file) await copyFile(resolve(source, team.logo), resolve(logoDir, file));
    clubs.push({ id, name, logo: file, season: year });
    for (const p of team.roster) {
      if (!p.id || !p.name || !Number.isFinite(p.overall)) continue;
      const rating = p.overall, tier = tiers[rating < 60 ? 0 : rating < 70 ? 1 : rating < 80 ? 2 : rating < 90 ? 3 : 4];
      players.set(p.id, { id: p.id, name: p.name, rating, tier, club: id, season: year });
    }
  }
}
await writeFile(resolve(root, 'src/lsl-roster.json'), JSON.stringify({ clubs, players: [...players.values()] }, null, 2)+'\n');
