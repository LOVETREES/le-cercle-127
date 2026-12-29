import { describe, expect, it } from 'vitest';

import { buildBook, clairObscur, echoes, firstQuestion, readingParts, recurrences, shadow, shared, territories, threads } from '../lib/livre';
import type { Dream } from '../lib/model';

const d = (id: string, dreamDate: string, title: string, story: string, emotion?: Dream['emotion'], symbols?: string[]): Dream =>
  ({ id, dreamDate, title, story, emotion, symbols, createdAt: dreamDate });

// Rêves inventés pour les tests.
const DREAMS = [
  d('1', '2026-12-12', 'La maison aux mille pièces', 'Une porte au fond du couloir de la maison. Ma mère m’appelle.', 'joie', ['La porte']),
  d('2', '2026-11-03', 'L’eau dans la cave', 'Je descends l’escalier de la maison, l’eau monte dans la cave. Je cherche une clé.', 'peur'),
  d('3', '2026-10-19', 'Le train de nuit', 'Un train, une inconnue me sourit.', 'surprise'),
  d('4', '2026-09-14', 'La forêt', 'Je me perds dans la forêt, un loup me suit. Je cherche la maison.', 'peur', ['Le loup']),
];

describe('le livre de mes nuits', () => {
  const book = buildBook(DREAMS);

  it('range les rêves du plus récent au plus ancien et relève chaque élément une fois', () => {
    expect(book.nights.map((n) => n.dream.id)).toEqual(['1', '2', '3', '4']);
    expect(book.index['lieu:maison'].ids).toEqual([0, 1, 3]);
    expect(book.index['figure:mere'].ids).toEqual([0]);
    expect(book.index['emotion:peur'].ids).toEqual([1, 3]);
    expect(book.index['figure:loup'].ids).toEqual([3]); // le symbole « Le loup » ne double pas le mot du récit
  });

  it('compte les rêves par territoire', () => {
    const t = territories(book);
    expect(t.foyers).toBe(3);
    expect(t.passages).toBe(3);
    expect(t.nature).toBe(2);
  });

  it('suit les fils invisibles d’un élément', () => {
    const f = threads(book, 'lieu:maison');
    expect(f[0]).toEqual({ key: 'motif:chercher', n: 2 });
    expect(threads(book, 'lieu:maison', 'emotion').map((x) => x.key)).toEqual(['emotion:peur', 'emotion:joie']);
  });

  it('trouve les rêves qui se répondent, au-dessus du seuil', () => {
    const e = echoes(book, 1);
    expect(e[0].night.dream.id).toBe('4');
    expect(e[0].common).toContain('lieu:maison');
    expect(echoes(book, 2)).toEqual([]);
  });

  it('fait des feuillets pour ce qui revient au moins deux fois', () => {
    const leaves = recurrences(book, new Date(2026, 11, 20));
    expect(leaves[0].entry.key).toBe('lieu:maison');
    expect(leaves[0].months.reduce((a, b) => a + b, 0)).toBe(3);
    expect(leaves.every((l) => l.n >= 2 && l.entry.kind !== 'emotion')).toBe(true);
  });

  it('relève ce qui demeure dans l’ombre et ce que deux rêves partagent', () => {
    const s = shadow(book);
    expect(s.dark).toBe(2);
    expect(s.items.map((x) => x.key)).toEqual(expect.arrayContaining(['lieu:maison', 'motif:chercher']));
    expect(shared(book, 1, 3)).toEqual(expect.arrayContaining(['lieu:maison', 'emotion:peur']));
  });

  it('découpe une lecture d’Oni en clair et obscur', () => {
    const p = readingParts('✦ Lecture d’Oni Titre Le rêve Un récit. Ce qui se joue Une maison qui grandit. La lecture d’Oni Un espace s’ouvre. Ce que le rêve laisse ouvert Quelle part de toi attend derrière la porte ? Un couloir évité.', 'Titre');
    expect(p.core).toBe('Un espace s’ouvre.');
    const q = firstQuestion(p['Ce que le rêve laisse ouvert']);
    expect(q).toBe('Quelle part de toi attend derrière la porte ?');
    expect(clairObscur(p, q)).toEqual({ clair: 'Une maison qui grandit.', obscur: 'Un couloir évité.' });
    expect(readingParts('Une lecture libre.').core).toBe('Une lecture libre.');
  });
});
