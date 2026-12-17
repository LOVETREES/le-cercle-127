import { describe, expect, it } from 'vitest';
import { homeCalendar, thoughtOfDay } from '../lib/home-sky';
import { moonAt } from '../lib/moon';

describe('Accueil du Cercle', () => {
  it('garde le nom du quartier pendant sa journée et actualise son éclairage', () => {
    const instant = new Date('2026-12-17T05:43:15Z');
    const morning = new Date(instant); morning.setHours(1);
    const evening = new Date(instant); evening.setHours(23);
    expect(homeCalendar(morning).quarter).toBe('Premier quartier');
    expect(homeCalendar(evening).quarter).toBe('Premier quartier');
    expect(homeCalendar(new Date(2026, 11, 18)).quarter).toBeNull();
    expect(moonAt(morning).fraction).toBeLessThan(moonAt(evening).fraction);
    expect(moonAt(new Date('2026-12-17T12:00Z')).illuminated).toBe(53);
    expect(homeCalendar(evening).full?.toISOString().slice(0, 10)).toBe('2026-12-24');
  });
  it('affiche la pleine lune du jour avant de passer à la suivante', () => {
    const full = new Date('2026-12-24T01:28:45Z');
    expect(homeCalendar(full).quarter).toBe('Pleine lune');
    expect(homeCalendar(new Date(+full + 86400000)).full?.getFullYear()).toBe(2027);
  });
  it('alterne les sept citations et retrouve Astria après une semaine', () => {
    const cycle = Array.from({length: 8}, (_, i) => thoughtOfDay(new Date(2026, 11, 17 + i)));
    expect(cycle).toEqual([5, 6, 0, 1, 2, 3, 4, 5]);
  });
});
