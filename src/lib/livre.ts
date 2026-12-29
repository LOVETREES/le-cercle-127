/**
 * « Le livre de mes nuits » : la même lecture que le Grimoire du site (c127-grimoire/grimoire-livre.js).
 * Tout est calculé sur l'appareil, à partir des rêves de la personne. Les liens entre rêves reposent sur
 * des mots réellement présents dans les récits : ils invitent à regarder ensemble, sans rien prouver.
 * Garder ce lexique aligné avec celui du site, pour qu'un rêve donne le même livre partout.
 */
import type { Dream } from './model';

export type Kind = 'lieu' | 'figure' | 'motif' | 'emotion';
export type TerrKey = 'foyers' | 'passages' | 'nature' | 'rencontres' | 'hauteurs' | 'seuils';

export const TERR: { key: TerrKey; label: string; short: string }[] = [
  { key: 'foyers', label: 'Foyers & chambres', short: 'Foyers' },
  { key: 'passages', label: 'Routes & passages', short: 'Passages' },
  { key: 'nature', label: 'Nature & eaux', short: 'Nature' },
  { key: 'rencontres', label: 'Lieux de rencontre', short: 'Rencontres' },
  { key: 'hauteurs', label: 'Ciel & hauteurs', short: 'Hauteurs' },
  { key: 'seuils', label: 'Épreuves & seuils', short: 'Seuils' },
];

// [clé, libellé, motif (texte sans accents, minuscules), territoire]
const LIEUX: [string, string, string, TerrKey][] = [
  ['maison', 'Maison', 'maisons?|demeure|foyer', 'foyers'], ['chambre', 'Chambre', 'chambres?|lit', 'foyers'],
  ['appartement', 'Appartement', 'appartements?|appart|studio', 'foyers'], ['cuisine', 'Cuisine', 'cuisines?', 'foyers'],
  ['salon', 'Salon', 'salons?', 'foyers'], ['sdb', 'Salle de bain', 'salle de bains?|baignoire|douche', 'foyers'],
  ['grenier', 'Grenier', 'greniers?', 'foyers'], ['cave', 'Cave', 'caves?|sous-sol', 'foyers'],
  ['enfance', 'Maison d’enfance', 'maison d.enfance|chez mes parents|chez ma (?:grand-mere|mamie)', 'foyers'],
  ['route', 'Route', 'routes?|autoroute|rues?|chemins?|sentiers?', 'passages'], ['couloir', 'Couloir', 'couloirs?', 'passages'],
  ['escalier', 'Escalier', 'escaliers?|marches', 'passages'], ['pont', 'Pont', 'ponts?', 'passages'],
  ['train', 'Train', 'trains?|gare|wagon|metro|tram', 'passages'], ['voiture', 'Voiture', 'voitures?|auto|conduire|conduisais', 'passages'],
  ['bus', 'Bus', 'bus|car', 'passages'], ['avion', 'Avion', 'avions?|aeroport', 'passages'], ['ascenseur', 'Ascenseur', 'ascenseurs?', 'passages'],
  ['mer', 'Mer', 'mer|ocean|vagues?|plage', 'nature'], ['lac', 'Lac', 'lacs?|etang', 'nature'], ['riviere', 'Rivière', 'rivieres?|fleuve|ruisseau', 'nature'],
  ['eau', 'Eau', 'eau|pluie|inondation|innondation', 'nature'], ['foret', 'Forêt', 'forets?|bois|arbres?', 'nature'],
  ['jardin', 'Jardin', 'jardins?|potager|fleurs?', 'nature'], ['grotte', 'Grotte', 'grottes?|caverne', 'nature'], ['neige', 'Neige', 'neige|glace', 'nature'],
  ['ville', 'Ville', 'villes?|quartier|place', 'rencontres'], ['ecole', 'École', 'ecoles?|college|lycee|classe|universite|fac', 'rencontres'],
  ['hopital', 'Hôpital', 'hopital|clinique|urgences', 'rencontres'], ['travail', 'Travail', 'travail|bureau|boulot|entreprise', 'rencontres'],
  ['magasin', 'Magasin', 'magasins?|supermarche|boutique|marche', 'rencontres'], ['hotel', 'Hôtel', 'hotels?', 'rencontres'],
  ['fete', 'Fête', 'fetes?|soiree|mariage|anniversaire', 'rencontres'], ['eglise', 'Église', 'eglises?|temple|chapelle', 'rencontres'],
  ['restaurant', 'Restaurant', 'restaurants?|cafe|bar', 'rencontres'],
  ['ciel', 'Ciel', 'ciel|nuages?|etoiles?|lune|soleil', 'hauteurs'], ['montagne', 'Montagne', 'montagnes?|sommet|colline', 'hauteurs'],
  ['toit', 'Toit', 'toits?|terrasse|balcon', 'hauteurs'], ['tour', 'Tour', 'tours?|immeuble|gratte-ciel', 'hauteurs'],
  ['porte', 'Porte', 'portes?|seuil', 'seuils'], ['fenetre', 'Fenêtre', 'fenetres?', 'seuils'], ['vide', 'Vide', 'vide|falaise|precipice|gouffre', 'seuils'],
  ['labyrinthe', 'Labyrinthe', 'labyrinthes?|dedale', 'seuils'], ['tunnel', 'Tunnel', 'tunnels?|souterrain', 'seuils'], ['mur', 'Mur', 'murs?|barriere|frontiere', 'seuils'],
];
const FIGURES: [string, string, string][] = [
  ['mere', 'La mère', 'mere|maman'], ['pere', 'Le père', 'pere|papa'], ['frere', 'Un frère', 'freres?'], ['soeur', 'Une sœur', 'soeurs?'],
  ['enfant', 'Un enfant', 'enfants?|bebes?|petite fille|petit garcon'], ['grandmere', 'La grand-mère', 'grand-mere|grand mere|mamie'],
  ['grandpere', 'Le grand-père', 'grand-pere|grand pere|papi|papy'], ['ami', 'Un ami, une amie', 'amis?|amies?|copains?|copines?'],
  ['inconnu', 'Une personne inconnue', 'inconnue?s?|etrangere?s?|quelqu.un'], ['partenaire', 'Le ou la partenaire', 'mari|femme|compagnon|compagne|copain|amoureux|amoureuse'],
  ['ex', 'Un ex', 'ex'], ['collegue', 'Un collègue', 'collegues?|patron|cheffe?'], ['prof', 'Un professeur', 'profs?|professeure?s?|maitresse'],
  ['foule', 'Une foule', 'foule|monde|gens'], ['chien', 'Un chien', 'chiens?'], ['chat', 'Un chat', 'chats?'], ['loup', 'Un loup', 'loups?'],
  ['serpent', 'Un serpent', 'serpents?'], ['cheval', 'Un cheval', 'chevaux|cheval'], ['oiseau', 'Un oiseau', 'oiseaux?'], ['araignee', 'Une araignée', 'araignees?'],
  ['poisson', 'Un poisson', 'poissons?'], ['ombre', 'Une ombre', 'ombres?|silhouette'],
];
const MOTIFS: [string, string, string][] = [
  ['voler', 'Voler, s’envoler', 'vol(?:er|ais|ait|e)|envol\\w*|flott\\w*'], ['tomber', 'Tomber', 'tomb\\w*|chute'],
  ['fuir', 'Fuir, être poursuivi', 'fui\\w*|fuy\\w*|poursui\\w*|courir|courais|echapp\\w*'], ['perdre', 'Se perdre, perdre', 'perd\\w*|egare\\w*'],
  ['chercher', 'Chercher', 'cherch\\w*'], ['nager', 'Nager, se noyer', 'nag\\w*|noy\\w*'], ['mort', 'La mort', 'mort\\w*|mour\\w*|deces|enterrement'],
  ['cacher', 'Se cacher', 'cach\\w*'], ['retard', 'Être en retard', 'retard|rate\\w*|manque le'], ['examen', 'Un examen', 'examens?|epreuve|controle'],
  ['dents', 'Les dents', 'dents?'], ['nu', 'Être nu·e', 'nue?s?'], ['combat', 'Se battre', 'batt\\w*|bagarre|dispute\\w*|crier|criais'],
  ['amour', 'Amour, baiser', 'embrass\\w*|baiser|amour'], ['naissance', 'Naissance', 'enceinte|accouch\\w*|naissance'],
  ['cle', 'Une clé', 'cles?|clefs?'], ['telephone', 'Un téléphone', 'telephone|portable|appel\\w*'], ['feu', 'Le feu', 'feu|incendie|brul\\w*'],
  ['manger', 'Manger, nourrir', 'mang\\w*|repas|nourri\\w*'], ['paralysie', 'Ne pas pouvoir bouger', 'paralys\\w*|bloque\\w*|immobile'],
];

export const KIND_LABEL: Record<Kind, string> = { lieu: 'Lieux', figure: 'Figures', motif: 'Motifs', emotion: 'Émotions' };
export const KIND_COLOR: Record<Kind, string> = { lieu: '#8a5a2b', figure: '#6b4f9e', motif: '#3f7a78', emotion: '#a3423b' };

/** Libellé et tonalité (−1 lourde, +1 lumineuse) des émotions de l'appli, comme sur le site. */
export const EMO: Record<string, { label: string; val: number }> = {
  joie: { label: 'Joie', val: 1 }, serenite: { label: 'Sérénité', val: 0.8 }, emerveillement: { label: 'Émerveillement', val: 0.9 },
  surprise: { label: 'Surprise', val: 0.3 }, confusion: { label: 'Confusion', val: -0.4 }, gene: { label: 'Gêne', val: -0.5 },
  tristesse: { label: 'Tristesse', val: -0.8 }, colere: { label: 'Colère', val: -0.9 }, peur: { label: 'Peur', val: -1 },
  angoisse: { label: 'Angoisse', val: -1 },
};
const HEAVY = new Set(['peur', 'angoisse', 'colere', 'tristesse']);

type Lex = { key: string; label: string; re: RegExp; kind: Kind; terr: TerrKey | null };
const compile = (list: [string, string, string, TerrKey?][], kind: Kind): Lex[] =>
  list.map(([k, label, p, terr]) => ({ key: `${kind}:${k}`, label, re: new RegExp(`(?:^|[^a-z])(?:${p})(?![a-z])`), kind, terr: terr ?? null }));
const LEX: Lex[] = [...compile(LIEUX, 'lieu'), ...compile(FIGURES, 'figure'), ...compile(MOTIFS, 'motif')];

/** Minuscules sans accents, comme la recherche du site. */
export function norm(s: string | undefined): string {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase();
}

export type Entry = { key: string; label: string; kind: Kind; terr: TerrKey | null; ids: number[] };
export type Night = { i: number; dream: Dream; date?: Date; els: string[] };
export type Book = { nights: Night[]; index: Record<string, Entry> };

const parseDate = (iso?: string) => {
  const m = iso?.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : undefined;
};

/** Range les rêves (du plus récent au plus ancien) et relève, une fois par rêve, ses lieux, figures, motifs et émotion. */
export function buildBook(dreams: Dream[]): Book {
  const index: Record<string, Entry> = {};
  const nights = [...dreams]
    .sort((a, b) => (b.dreamDate || '').localeCompare(a.dreamDate || ''))
    .map((dream, i): Night => {
      const symbols = dream.symbols ?? [];
      const txt = ` ${norm([dream.title, dream.story, symbols.join(' ')].join(' ')).replace(/[’']/g, ' ')} `;
      const seen = new Map<string, Omit<Entry, 'ids'>>();
      for (const x of LEX) if (!seen.has(x.key) && x.re.test(txt)) seen.set(x.key, x);
      for (const s of symbols) {
        const n = norm(s).replace(/^(?:la|le|les|un|une|l)[ ’']+/, '').trim();
        if (!n || LEX.some((x) => x.re.test(` ${n} `))) continue;
        const k = `motif:sym-${n}`;
        if (!seen.has(k)) {
          const label = s.replace(/^(?:la|le|les|un|une)\s+/i, '').replace(/^l[’']/i, '').replace(/^./, (c) => c.toUpperCase());
          seen.set(k, { key: k, label, kind: 'motif', terr: null });
        }
      }
      const e = dream.emotion && EMO[dream.emotion];
      if (e) seen.set(`emotion:${dream.emotion}`, { key: `emotion:${dream.emotion}`, label: e.label, kind: 'emotion', terr: null });
      for (const [k, x] of seen) (index[k] ??= { ...x, ids: [] }).ids.push(i);
      return { i, dream, date: parseDate(dream.dreamDate), els: [...seen.keys()] };
    });
  return { nights, index };
}

export type Ranked = { entry: Entry; n: number };

/** Les éléments retenus par le filtre, du plus fréquent au plus rare. */
export function ranked(book: Book, filter: (e: Entry) => boolean = () => true): Ranked[] {
  return Object.values(book.index)
    .filter(filter)
    .map((entry) => ({ entry, n: entry.ids.length }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n || a.entry.label.localeCompare(b.entry.label));
}

/** Nombre de rêves qui traversent chaque territoire. */
export function territories(book: Book): Record<TerrKey, number> {
  const out = {} as Record<TerrKey, number>;
  for (const t of TERR) {
    const u = new Set<number>();
    for (const e of Object.values(book.index)) if (e.terr === t.key) e.ids.forEach((i) => u.add(i));
    out[t.key] = u.size;
  }
  return out;
}

/** Ce qui revient avec un élément dans les mêmes rêves (« les fils invisibles »). */
export function threads(book: Book, focus: string, kind: Kind | 'all' = 'all'): { key: string; n: number }[] {
  const co = new Map<string, number>();
  for (const i of book.index[focus]?.ids ?? []) for (const k of book.nights[i].els) if (k !== focus) co.set(k, (co.get(k) ?? 0) + 1);
  return [...co.entries()]
    .filter(([k]) => kind === 'all' || book.index[k].kind === kind)
    .sort((a, b) => b[1] - a[1] || book.index[a[0]].label.localeCompare(book.index[b[0]].label))
    .map(([key, n]) => ({ key, n }));
}

const WEIGHT: Record<Kind, number> = { lieu: 3, figure: 3, motif: 2, emotion: 1 };

/** Les rêves qui répondent à un rêve : éléments communs pondérés (lieu, figure 3 ; motif 2 ; émotion 1), seuil 3. */
export function echoes(book: Book, i: number, max = 3): { night: Night; score: number; common: string[] }[] {
  const mine = new Set(book.nights[i]?.els ?? []);
  return book.nights
    .filter((o) => o.i !== i)
    .map((night) => {
      const common = night.els.filter((k) => mine.has(k)).sort((a, b) => WEIGHT[book.index[b].kind] - WEIGHT[book.index[a].kind]);
      return { night, common, score: common.reduce((s, k) => s + WEIGHT[book.index[k].kind], 0) };
    })
    .filter((r) => r.score >= 3)
    .sort((a, b) => b.score - a.score || (b.night.dream.dreamDate || '').localeCompare(a.night.dream.dreamDate || ''))
    .slice(0, max);
}

export type Leaf = Ranked & { first?: Date; last?: Date; months: number[] };

/** Les feuillets : ce qui revient dans au moins deux rêves, avec son rythme sur les douze derniers mois. */
export function recurrences(book: Book, now = new Date()): Leaf[] {
  const months = Array.from({ length: 12 }, (_, n) => new Date(now.getFullYear(), now.getMonth() - 11 + n, 1));
  return ranked(book, (e) => e.kind !== 'emotion')
    .filter((r) => r.n >= 2)
    .map((r) => {
      const dates = r.entry.ids.map((i) => book.nights[i].date).filter((d): d is Date => !!d).sort((a, b) => +a - +b);
      return {
        ...r, first: dates[0], last: dates[dates.length - 1],
        months: months.map((m) => dates.filter((d) => d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth()).length),
      };
    });
}

/** Ce qui revient dans les rêves de peur, d'angoisse, de colère ou de tristesse. */
export function shadow(book: Book): { dark: number; items: { key: string; n: number }[] } {
  const dark = book.nights.filter((n) => n.dream.emotion && HEAVY.has(n.dream.emotion));
  const co = new Map<string, number>();
  for (const n of dark) for (const k of n.els) if (book.index[k].kind !== 'emotion') co.set(k, (co.get(k) ?? 0) + 1);
  const items = [...co.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([key, n]) => ({ key, n }));
  return { dark: dark.length, items };
}

/** Ce que deux rêves partagent. */
export function shared(book: Book, a: number, b: number): string[] {
  const other = new Set(book.nights[b]?.els ?? []);
  return (book.nights[a]?.els ?? []).filter((k) => other.has(k));
}

/* ---------- Lecture d'Oni (schéma dream.reading.v1) ---------- */
const HEADS = ['Le rêve', 'Le climat', 'Les symboles centraux', 'Ce qui se joue', 'La lecture d’Oni', 'Ce que le rêve laisse ouvert'];

export type ReadingParts = Record<string, string> & { core: string };

export function readingParts(reading: string | undefined, title?: string): ReadingParts {
  let t = String(reading ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().replace(/^✦\s*Lecture d[’']Oni\s*/, '');
  if (title && t.startsWith(title)) t = t.slice(title.length).trim();
  const marks: [string, number][] = [];
  let from = 0;
  for (const h of HEADS) {
    const i = t.indexOf(h, from);
    if (i >= 0) { marks.push([h, i]); from = i + h.length; }
  }
  if (marks.length < 2) return { core: t };
  const out: Record<string, string> = {};
  marks.forEach(([h, i], k) => { out[h] = t.slice(i + h.length, k + 1 < marks.length ? marks[k + 1][1] : undefined).trim(); });
  return { ...out, core: out['La lecture d’Oni'] || out['Ce qui se joue'] || '' };
}

export function firstQuestion(s: string | undefined): string {
  return String(s ?? '').match(/[^.!?…]{12,220}\?/)?.[0].trim() ?? '';
}

/** Le clair (ce qui se joue) et l'obscur (ce que le rêve laisse ouvert, sans la question déjà posée). */
export function clairObscur(p: ReadingParts, question: string): { clair: string; obscur: string } {
  const open = p['Ce que le rêve laisse ouvert'] ?? '';
  return { clair: p['Ce qui se joue'] ?? '', obscur: (question ? open.replace(question, '').trim() : open) || open };
}

export function clip(s: string | undefined, n: number): string {
  const v = String(s ?? '');
  return v.length > n ? `${v.slice(0, n).replace(/\s+\S*$/, '')}…` : v;
}
