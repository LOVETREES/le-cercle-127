// Fonctions pures (sans React Native) : normalisation des réponses de l'API
// et gestion des brouillons hors ligne. Testées avec Vitest.

export type Emotion =
  | 'joie'
  | 'serenite'
  | 'peur'
  | 'tristesse'
  | 'colere'
  | 'confusion'
  | 'emerveillement'
  | 'surprise'
  | 'gene'
  | 'aucune'
  | 'autre';

export const EMOTIONS: { value: Emotion; label: string }[] = [
  { value: 'joie', label: 'Joie' },
  { value: 'serenite', label: 'Sérénité' },
  { value: 'peur', label: 'Peur / angoisse' },
  { value: 'tristesse', label: 'Tristesse' },
  { value: 'colere', label: 'Colère' },
  { value: 'confusion', label: 'Confusion' },
  { value: 'emerveillement', label: 'Émerveillement' },
  { value: 'surprise', label: 'Surprise' },
  { value: 'gene', label: 'Gêne / embarras' },
  { value: 'aucune', label: 'Aucune en particulier' },
  { value: 'autre', label: 'Autre' },
];

export type DreamInput = {
  title: string;
  story: string;
  dreamDate: string; // AAAA-MM-JJ
  emotion?: Emotion;
  intensity?: number; // 1 à 5
};

export type Dream = DreamInput & {
  id: string; // identifiant serveur, ou « draft-… » pour un brouillon local
  createdAt: string;
  symbols?: string[]; // symboles repérés par le site (« La forêt, La lumière… »)
  oniReading?: string;
  pending?: boolean; // vrai tant que le rêve n'est pas synchronisé
  ownerId?: string; // portée locale du brouillon ; jamais transmise au serveur
};

export type User = { id: string; name: string; email?: string };

type Json = Record<string, unknown>;

const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Retourne la première valeur non vide parmi plusieurs clés possibles. */
export function pick(obj: unknown, keys: string[]): unknown {
  if (!isObj(obj)) return undefined;
  for (const k of keys) {
    const path = k.split('.');
    let cur: unknown = obj;
    for (const p of path) cur = isObj(cur) ? cur[p] : undefined;
    if (cur !== undefined && cur !== null && cur !== '') return cur;
  }
  return undefined;
}

const str = (v: unknown): string | undefined =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : isObj(v) && typeof v.rendered === 'string' ? v.rendered : undefined;

/** Retire les balises HTML et décode les entités courantes (texte venant de WordPress). */
export function plainText(html: string | undefined): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&rsquo;|&#8217;/g, '’')
    .replace(/&lsquo;|&#8216;/g, '‘')
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&hellip;|&#8230;/g, '…')
    .replace(/&ndash;|&#8211;/g, '–')
    .replace(/&mdash;|&#8212;/g, '—')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

export function extractToken(body: unknown): string | undefined {
  const t = pick(body, ['token', 'access_token', 'device_token', 'jwt', 'data.token', 'data.access_token', 'auth.token']);
  return typeof t === 'string' && t.length > 0 ? t : undefined;
}

export function normalizeUser(body: unknown): User | undefined {
  const u = pick(body, ['user', 'data.user', 'me']) ?? body;
  const id = str(pick(u, ['id', 'ID', 'user_id']));
  const name = str(pick(u, ['display_name', 'pseudonym', 'pseudo', 'name', 'username', 'user_login']));
  if (!id && !name) return undefined;
  return { id: id ?? '', name: name ?? 'Rêveur', email: str(pick(u, ['email', 'user_email'])) };
}

const today = () => new Date().toISOString().slice(0, 10);

export function normalizeDream(raw: unknown): Dream | undefined {
  if (!isObj(raw)) return undefined;
  const id = str(pick(raw, ['id', 'ID', 'dream_id']));
  if (!id) return undefined;
  const story = plainText(str(pick(raw, ['story', 'recit', 'content', 'text', 'description', 'body'])));
  // WordPress préfixe les contenus privés par « Privé : ».
  const title = plainText(str(pick(raw, ['title', 'titre', 'name']))).replace(/^Privé\s*:\s*/u, '') || 'Rêve sans titre';
  const created = str(pick(raw, ['created_at', 'date', 'createdAt', 'created'])) ?? new Date().toISOString();
  const dreamDate = (str(pick(raw, ['dream_date', 'night', 'dreamDate', 'date'])) ?? created).slice(0, 10);
  const intensityRaw = Number(pick(raw, ['intensity', 'intensite', 'emotion_intensity']));
  const reading = str(pick(raw, ['interpretation', 'oni_reading', 'oni.reading', 'oni.text', 'reading', 'oni_response']));
  const symbolsRaw = pick(raw, ['symbols', 'symboles']);
  const symbols = (Array.isArray(symbolsRaw) ? symbolsRaw.map(String) : String(symbolsRaw ?? '').split(','))
    .map((x) => plainText(x).trim())
    .filter(Boolean);
  return {
    id,
    title,
    story,
    dreamDate: /^\d{4}-\d{2}-\d{2}$/.test(dreamDate) ? dreamDate : today(),
    emotion: str(pick(raw, ['emotion', 'emotion_dominante'])) as Emotion | undefined,
    intensity: Number.isFinite(intensityRaw) && intensityRaw > 0 ? intensityRaw : undefined,
    createdAt: created,
    symbols: symbols.length ? symbols : undefined,
    oniReading: reading ? plainText(reading) : undefined,
  };
}

export function normalizeDreamList(body: unknown): Dream[] {
  const list = Array.isArray(body) ? body : pick(body, ['dreams', 'items', 'data']);
  if (!Array.isArray(list)) return [];
  return list.map(normalizeDream).filter((d): d is Dream => Boolean(d));
}

/** Corps envoyé au serveur : plusieurs alias pour rester compatible avec le contrat WordPress. */
export function dreamPayload(d: DreamInput): Json {
  return {
    title: d.title.trim(),
    story: d.story.trim(),
    content: d.story.trim(),
    dream_date: d.dreamDate,
    emotion: d.emotion ?? '',
    intensity: d.intensity ?? null,
  };
}

export function validateDream(d: DreamInput): string | undefined {
  if (d.story.trim().length < 3) return 'Raconte au moins quelques mots de ton rêve.';
  if (d.story.length > 20000) return 'Le récit est trop long (20 000 caractères au maximum).';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dreamDate)) return 'La date doit être au format AAAA-MM-JJ.';
  if (d.intensity !== undefined && (d.intensity < 1 || d.intensity > 5)) return 'L’intensité va de 1 à 5.';
  return undefined;
}

export function makeDraft(input: DreamInput, now = new Date()): Dream {
  return {
    ...input,
    title: input.title.trim() || 'Rêve sans titre',
    id: `draft-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now.toISOString(),
    pending: true,
  };
}

/** Fusionne les rêves du serveur et les brouillons locaux, du plus récent au plus ancien. */
export function mergeDreams(server: Dream[], drafts: Dream[]): Dream[] {
  return [...drafts, ...server].sort((a, b) =>
    b.dreamDate === a.dreamDate ? b.createdAt.localeCompare(a.createdAt) : b.dreamDate.localeCompare(a.dreamDate),
  );
}

/** Normalise un texte pour la recherche : minuscules, sans accents ni ponctuation. */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Filtre les rêves : chaque mot cherché doit apparaître dans le titre, le récit, les symboles ou l'émotion. */
export function searchDreams(dreams: Dream[], query: string): Dream[] {
  const words = fold(query).split(' ').filter(Boolean);
  if (words.length === 0) return dreams;
  return dreams.filter((d) => {
    const hay = fold([d.title, d.story, (d.symbols ?? []).join(' '), d.emotion ?? '', d.dreamDate].join(' '));
    return words.every((w) => hay.includes(w));
  });
}

/** Symboles les plus fréquents dans le Grimoire (« Ce qui revient »). */
export function recurringSymbols(dreams: Dream[], limit = 6): [string, number][] {
  const counts = new Map<string, number>();
  for (const d of dreams) for (const sym of new Set(d.symbols ?? [])) counts.set(sym, (counts.get(sym) ?? 0) + 1);
  return [...counts.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function apiErrorMessage(body: unknown, fallback: string): string {
  const m = str(pick(body, ['message', 'error', 'data.message']));
  return m ? plainText(m) : fallback;
}

export type ReadingSection = { heading?: string; lines: string[] };

// Titres de la lecture d'Oni (schéma dream.reading.v1). Le site les renvoie collés au texte, sans retour à la ligne.
const READING_HEADINGS = [
  'Le rêve',
  'Le climat',
  'Les symboles centraux',
  'Ce qui se joue',
  'La lecture d’Oni',
  'Ce que le rêve laisse ouvert',
];

// Découpe une lecture d'Oni en sections lisibles. Un texte libre (sans les titres) reste une seule section.
export function readingSections(reading: string | undefined, title?: string): ReadingSection[] {
  let text = plainText(reading).replace(/^✦\s*Lecture d[’']Oni\s*/u, '');
  if (title && text.startsWith(title)) text = text.slice(title.length);
  // Un titre collé au mot précédent (aucune espace avant) marque le début d'une section, dans l'ordre du schéma.
  const marks: { heading: string; index: number }[] = [];
  let from = 0;
  for (const heading of READING_HEADINGS) {
    let i = text.indexOf(heading, from);
    while (i > 0 && !isHeadingAt(text, i, heading)) i = text.indexOf(heading, i + 1);
    if (i < 0) continue;
    marks.push({ heading, index: i });
    from = i + heading.length;
  }
  if (marks.length < 2) {
    const lines = splitLines(text);
    return lines.length ? [{ lines }] : [];
  }
  const out: ReadingSection[] = [];
  const intro = text.slice(0, marks[0].index).trim();
  if (intro) out.push({ lines: splitLines(intro) });
  marks.forEach((mk, i) => {
    const body = text.slice(mk.index + mk.heading.length, i + 1 < marks.length ? marks[i + 1].index : undefined).trim();
    out.push({ heading: mk.heading, lines: splitLines(body) });
  });
  return out.filter((s) => s.lines.length || s.heading);
}

// Titre collé au mot précédent (texte aplati par le site) ou seul sur sa ligne (texte avec retours).
function isHeadingAt(text: string, i: number, heading: string): boolean {
  const before = text[i - 1];
  if (!/\s/u.test(before)) return true;
  if (before !== '\n') return false;
  const after = text.slice(i + heading.length, i + heading.length + 1);
  return after === '' || after === '\n' || after === '\r';
}

/** « Émotions : nostalgie » → { label: 'Émotions', value: 'nostalgie' } ; « « La maison » : … » → { label: 'La maison', … }. */
export function labelled(line: string): { label: string; value: string } | undefined {
  const m = line.match(/^«\s*([^»]{1,40}?)\s*»\s*:\s*(.+)$/su) ?? line.match(/^([\p{L}][\p{L}’' -]{0,24})\s*:\s*(.+)$/su);
  return m ? { label: m[1].trim(), value: m[2].trim() } : undefined;
}

function splitLines(body: string): string[] {
  return body
    .replace(/\s*(Émotions|Atmosphère|Mouvement)\s*:/gu, '\n$1 :')
    .replace(/\s*Dans le récit\s*:/gu, '\nDans le récit :')
    .replace(/([.!?…])\s*(?=«[^»]{1,40}»\s*:)/gu, '$1\n')
    .replace(/»(?=\s*\p{L})/gu, '»\n')
    .replace(/\)(?=\p{L})/gu, ')\n')
    .replace(/([?.!])(?=\p{Lu})/gu, '$1\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

// Le cœur de la lecture, pour un aperçu court.
export function readingSummary(reading: string | undefined, title?: string): string {
  const sections = readingSections(reading, title);
  const core = sections.find((s) => s.heading === 'La lecture d’Oni') ?? sections[sections.length - 1];
  return core ? core.lines.join(' ') : '';
}
