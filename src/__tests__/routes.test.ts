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

describe('accueil du Cercle', () => {
  const home = readFileSync('src/app/(tabs)/index.tsx', 'utf8');

  it('reprend l’entrée du site mobile sans grande bannière', () => {
    expect(home).not.toContain('home-hero.webp');
    expect(home).toContain('t(greetingKey(now))');
    expect(home).toContain('onPress={openMoon}');
    expect(home.indexOf('st.welcome')).toBeLessThan(home.indexOf('st.actions'));
  });

  it('garde la question entière sur une ligne ajustable', () => {
    const title = home.match(/<Text style=\{\[st\.heroTitle[\s\S]*?<\/Text>/)?.[0] ?? '';
    expect(title).toContain('numberOfLines={1}');
    expect(title).toContain('adjustsFontSizeToFit');
    expect(title).toContain("t('Que reste-t-il de ton rêve ?')");
  });

  it('utilise le même motif de sept étoiles distinctes dans le ciel et les Sept Sœurs', () => {
    const points: number[][] = JSON.parse(home.match(/const PLEIADES = (.+) as const;/)?.[1] ?? '[]');
    expect(points).toHaveLength(7);
    for (const [i, [x, y]] of points.entries()) {
      expect(x >= 5 && x <= 95 && y >= 6 && y <= 44).toBe(true);
      for (const [u, v] of points.slice(i + 1)) expect(Math.hypot(u - x, v - y)).toBeGreaterThan(12);
    }
    expect(home.match(/<SevenStars /g)).toHaveLength(2);
    expect(home).toContain('PLEIADES.map');
  });

  it('réunit les sept portraits du site avec leur fonction et leur destination', () => {
    const grid = home.split('function SisterTiles')[1].split('export default function Home')[0];
    const slugs = ['oni', 'astria', 'terra', 'alka', 'naia', 'ignis', 'irma'];
    const order = home.match(/const HOME_SISTERS = \(\[(.+?)\]/)?.[1];
    expect(order?.replaceAll("'", '').split(', ')).toEqual(slugs);
    expect(grid).toContain('HOME_SISTERS.map');
    expect(grid).toContain('width: tileSize, minHeight: tileSize');
    expect(grid).toContain('onPress={open}');
    expect(grid).toContain('{label}</Text>');
    for (const slug of slugs) {
      expect(home).toContain(slug + ": { label: t('");
      const file = slug + '.webp';
      expect(readFileSync('assets/images/' + file).equals(readFileSync('site-wordpress/c127-accueil/img/' + file))).toBe(true);
    }
    expect(home).toContain("open: openAstria");
    expect(home).toContain("router.push('/lecture-main')");
    expect(home).toContain("open: startDream");
    expect(home).toContain("router.navigate('/oracle')");
    expect(home).toContain("pathname: '/conversation'");
  });
});
