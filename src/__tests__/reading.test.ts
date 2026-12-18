import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

import { labelled, readingSections, readingSummary } from '../lib/model';

const raw = readFileSync(join(__dirname, 'oni-reading.fixture.txt'), 'utf8');

describe('lecture d’Oni', () => {
  it('retrouve les sections collées par le site', () => {
    const s = readingSections(raw, 'La forêt qui chante');
    expect(s.map((x) => x.heading)).toEqual([
      'Le rêve',
      'Le climat',
      'Les symboles centraux',
      'Ce qui se joue',
      'La lecture d’Oni',
      'Ce que le rêve laisse ouvert',
    ]);
    const climat = s[1].lines;
    expect(climat[0]).toBe('Émotions : émerveillement');
    expect(climat.some((l) => l.startsWith('Mouvement :'))).toBe(true);
    expect(s[5].lines.length).toBeGreaterThanOrEqual(3);
    expect(raw.includes('&#039;') && s.some((x) => x.lines.some((l) => l.includes('&#039;')))).toBe(false);
  });

  it('donne un aperçu centré sur la lecture', () => {
    expect(readingSummary(raw, 'La forêt qui chante').startsWith('Le rêve présente une scène unifiée')).toBe(true);
  });

  it('garde un texte libre tel quel', () => {
    expect(readingSections('Une piste. Une autre.')).toEqual([{ lines: ['Une piste. Une autre.'] }]);
  });

  it('retrouve aussi les sections séparées par des retours à la ligne', () => {
    const txt = 'Le rêve\nUne maison.\nLe climat\nÉmotions : calme.\nLes symboles centraux\n« La porte » : un seuil.\nLa lecture d’Oni\nLe rêve pourrait parler d’un passage.\nCe que le rêve laisse ouvert\nQue protèges-tu ?';
    const s = readingSections(txt);
    expect(s.map((x) => x.heading)).toEqual(['Le rêve', 'Le climat', 'Les symboles centraux', 'La lecture d’Oni', 'Ce que le rêve laisse ouvert']);
    const sym = readingSections('Le climat\nÉmotions : calme.\nLes symboles centraux\n« La maison » : soi. « La porte » : un seuil.')[1].lines;
    expect(sym).toEqual(['« La maison » : soi.', '« La porte » : un seuil.']);
    expect(s[3].lines[0]).toBe('Le rêve pourrait parler d’un passage.');
  });

  it('sépare étiquette et valeur', () => {
    expect(labelled('Émotions : calme, joie.')).toEqual({ label: 'Émotions', value: 'calme, joie.' });
    expect(labelled('« La porte fermée » : un seuil.')).toEqual({ label: 'La porte fermée', value: 'un seuil.' });
    expect(labelled('Une phrase sans étiquette.')).toBeUndefined();
  });
});
