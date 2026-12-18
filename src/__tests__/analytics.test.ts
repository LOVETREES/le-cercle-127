import { describe, expect, it } from 'vitest';

import { accessLabel, dayKey, daysSince, ID_LIFETIME_MS, isSister, lengthBucket, needsNewId, toBatchItem } from '../lib/analytics-logic';

describe('mesure anonyme', () => {
  it('renouvelle l’identifiant après 13 mois au plus', () => {
    const now = new Date('2027-06-01T10:00:00Z');
    expect(needsNewId({ idCreatedAt: new Date(now.getTime() - ID_LIFETIME_MS + 1000).toISOString() }, now)).toBe(false);
    expect(needsNewId({ idCreatedAt: new Date(now.getTime() - ID_LIFETIME_MS).toISOString() }, now)).toBe(true);
    expect(needsNewId({ idCreatedAt: 'n’importe quoi' }, now)).toBe(true);
  });

  it('ne transmet qu’une taille approximative du rêve', () => {
    expect(lengthBucket('court')).toBe('short');
    expect(lengthBucket('x'.repeat(500))).toBe('medium');
    expect(lengthBucket('x'.repeat(1500))).toBe('long');
  });

  it('distingue achat iOS et accès gratuit ailleurs', () => {
    expect(accessLabel('owned', true)).toBe('owned');
    expect(accessLabel('owned', false)).toBe('none');
    expect(accessLabel('active', true)).toBe('trial');
    expect(accessLabel('expired', true)).toBe('expired');
    expect(accessLabel('eligible', true)).toBe('none');
  });

  it('compte les jours et les jours locaux', () => {
    const now = new Date(2026, 11, 18, 9);
    expect(dayKey(now)).toBe('2026-12-18');
    expect(daysSince(new Date(2026, 11, 10, 9).toISOString(), now)).toBe(8);
    expect(daysSince('?', now)).toBe(0);
  });

  it('reconnaît seulement les sept Sœurs', () => {
    expect(isSister('naia')).toBe(true);
    expect(isSister('autre')).toBe(false);
    expect(isSister(undefined)).toBe(false);
  });

  it('désactive profils et géolocalisation dans chaque envoi', () => {
    const item = toBatchItem('app.opened', { is_first_open: true, source: 'direct' }, { platform: 'ios' }, 'abc', new Date('2026-12-18T00:00:00Z'));
    expect(item.properties).toMatchObject({ distinct_id: 'abc', $process_person_profile: false, $geoip_disable: true, platform: 'ios', is_first_open: true });
    expect(item.timestamp).toBe('2026-12-18T00:00:00.000Z');
  });
});
