import { SearchMoonPhase, SearchMoonQuarter } from 'astronomy-engine';

import { moonAt } from './moon';

// La date civile du téléphone reste cohérente avec les autres rituels du jour.
export function homeCalendar(now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const event = SearchMoonQuarter(start);
  const quarter = event.time.date < end ? moonAt(event.time.date).label : null;
  const full = SearchMoonPhase(180, start, 32)?.date;
  return { quarter, full };
}

// Chaque voix garde sa propre citation. Le nouveau cycle commence avec Astria.
export function thoughtOfDay(now: Date) {
  const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const offset = (day - Date.UTC(2026, 11, 17)) / 86400000;
  return ((offset + 5) % 7 + 7) % 7;
}
