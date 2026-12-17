import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? (f === '__tests__' ? [] : files(p)) : /\.tsx?$/.test(f) ? [p] : [];
  });

describe('liens vers les lectures (audit N03)', () => {
  it('aucun écran ne renvoie vers l’ancien onglet caché /lectures', () => {
    const bad = files('src').filter((p) => /['"`]\/lectures['"`]/.test(readFileSync(p, 'utf8')));
    expect(bad).toEqual([]);
  });

  it('le menu mène à Mes lectures', () => {
    expect(readFileSync('src/app/menu.tsx', 'utf8')).toContain("router.push('/mes-lectures')");
  });
});

describe('barre illustrée du Cercle', () => {
  it('conserve les cinq pictogrammes et la lune Rêve au centre', () => {
    const tabs = readFileSync('src/app/(tabs)/_layout.tsx', 'utf8');
    const order = Array.from(tabs.matchAll(/<Tabs\.Screen name="([^"]+)"/g), m => m[1])
      .filter(name => name !== 'lectures');
    expect(order).toEqual(['index', 'oracle', 'reve', 'grimoire', 'symboles']);
    for (const name of order) {
      const file = 'assets/images/nav-' + (name === 'index' ? 'accueil' : name) + '.png';
      expect(tabs).toContain(file);
      expect(statSync(file).size).toBeGreaterThan(0);
    }
    expect(tabs).toContain('source={tab.icon}');
  });
});
