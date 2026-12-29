/**
 * « Le livre de mes nuits » dans l'appli : les mêmes onglets que le Grimoire du site, en pages de parchemin.
 * Le calcul vient de lib/livre.ts. La partie complète (fils invisibles, rêves reliés, clair/obscur, feuillets,
 * ombre, comparaison) est réservée au Cercle Premium ; le reste est offert.
 */
import { router } from 'expo-router';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { locale, t } from '../i18n';
import { api, type PerleRecord } from '../lib/api';
import {
  buildBook, clairObscur, clip, EMO, echoes, firstQuestion, KIND_COLOR, KIND_LABEL, norm, ranked, readingParts,
  recurrences, shadow, shared, TERR, territories, threads, type Book, type Kind, type TerrKey,
} from '../lib/livre';
import type { Dream } from '../lib/model';
import { usePremiumAccess } from '../lib/premium';
import { fonts } from '../lib/theme';

export type LivreTab = 'jour' | 'constellation' | 'reves' | 'recurrences' | 'emotions' | 'comparer' | 'perles';
export const LIVRE_TABS: { key: LivreTab; label: string; plus: boolean }[] = [
  { key: 'jour', label: 'Ma page du jour', plus: false },
  { key: 'constellation', label: 'Constellation', plus: true },
  { key: 'reves', label: 'Mes rêves', plus: false },
  { key: 'recurrences', label: 'Récurrences', plus: true },
  { key: 'emotions', label: 'Émotions & figures', plus: false },
  { key: 'comparer', label: 'Comparer', plus: true },
  { key: 'perles', label: 'Perles & lectures', plus: false },
];

const INK = '#3a2817', SEPIA = '#7a5530', RUBRIC = '#7d2f2a', GOLD = '#e6c97f', PARCH = '#ece0c1', LINE = 'rgba(58,40,23,0.22)';

/** Le Cercle Premium est actif, ou les abonnements ne sont pas proposés sur cet appareil. */
export function useLivrePlus(): boolean {
  const p = usePremiumAccess();
  return !p.enabled || p.premium;
}

/* ---------- Signets ---------- */
export function LivreTabs({ tab, onChange, plus }: { tab: LivreTab; onChange: (t: LivreTab) => void; plus: boolean }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.tabs} accessibilityRole="tablist">
      {LIVRE_TABS.map((x) => {
        const on = x.key === tab;
        return (
          <Pressable key={x.key} onPress={() => onChange(x.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[st.tab, on && st.tabOn]}>
            {x.plus && !plus ? <Text style={[st.tabP, on && { color: RUBRIC }]}>✦</Text> : null}
            <Text style={[st.tabT, on && st.tabTOn]} numberOfLines={2}>{t(x.label)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/* ---------- Briques ---------- */
function Page({ title, kick, count, children }: { title: string; kick?: string; count?: string; children: ReactNode }) {
  return (
    <View style={st.page}>
      <View style={st.corner} pointerEvents="none" />
      {kick ? <Text style={st.kick}>{kick}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <Text style={st.h3} accessibilityRole="header">{title}</Text>
        {count ? <Text style={st.count}>{count}</Text> : null}
      </View>
      <Text style={st.fleuron}>❦</Text>
      {children}
    </View>
  );
}
function Book2({ children }: { children: ReactNode }) {
  return <View style={st.book}>{children}</View>;
}
const Note = ({ children }: { children: ReactNode }) => <Text style={st.note}>{children}</Text>;
const Fine = ({ children }: { children: ReactNode }) => <Text style={st.fine}>{children}</Text>;
function Chip({ label, on, dot, onPress }: { label: string; on?: boolean; dot?: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityState={{ selected: !!on }} style={[st.chip, on && st.chipOn]}>
      {dot ? <View style={[st.dot, { backgroundColor: dot }]} /> : null}
      <Text style={[st.chipT, on && { color: '#f6e7c8' }]}>{label}</Text>
    </Pressable>
  );
}
function Btn({ label, onPress, gold }: { label: string; onPress: () => void; gold?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[st.btn, gold ? st.btnGold : st.btnLine]}>
      <Text style={[st.btnT, gold && { color: '#2a1610' }]}>{label}</Text>
    </Pressable>
  );
}
const dreamsN = (n: number) => (n > 1 ? t('{n} rêves', { n }) : t('{n} rêve', { n }));
const fmt = (d?: Date) => (d ? d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Sans Premium, le contenu reste visible en transparence sous la carte d'offre. */
function Locked({ plus, title, text, children }: { plus: boolean; title: string; text?: string; children: ReactNode }) {
  if (plus) return <>{children}</>;
  return (
    <View style={st.lock}>
      <View style={st.veil} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{children}</View>
      <View style={st.pay}>
        <Text style={st.payEy}>{t('✦ CERCLE PREMIUM')}</Text>
        <Text style={st.payH}>{title}</Text>
        {text ? <Text style={st.payP}>{text}</Text> : null}
        <Btn gold label={t('Débloquer mon Grimoire')} onPress={() => router.push({ pathname: '/premium', params: { depuis: 'grimoire' } })} />
        <Text style={st.payS}>{t('7 jours offerts sur l’abonnement annuel')}</Text>
      </View>
    </View>
  );
}

/* ---------- Le livre ---------- */
type Props = { tab: LivreTab; onTab: (t: LivreTab) => void; dreams: Dream[]; token: string | null; plus: boolean };

export function LivreGrimoire({ tab, onTab, dreams, token, plus }: Props) {
  const book = useMemo(() => buildBook(dreams), [dreams]);
  const [focus, setFocus] = useState<string | null>(null);
  const [sel, setSel] = useState(0);
  const [cmp, setCmp] = useState<number[]>([]);
  const [perles, setPerles] = useState<PerleRecord[]>([]);

  useEffect(() => {
    let alive = true;
    if (token) api.perleStatus(token).then((s) => { if (alive) setPerles(s.perles); }, () => undefined);
    return () => { alive = false; };
  }, [token]);

  if (!book.nights.length) {
    return (
      <Book2>
        <Page title={t('Ton livre est encore blanc')}>
          <Note>{t('Note un premier rêve : ses lieux, ses figures et ses émotions viendront s’inscrire ici, nuit après nuit.')}</Note>
          <Btn gold label={t('✦ Noter un rêve')} onPress={() => router.push('/reve')} />
        </Page>
      </Book2>
    );
  }

  const read = (key: string) => { setFocus(key); onTab('reves'); };
  const pick = (i: number) => { setSel(i); onTab('reves'); };
  const compare = (i: number) => { setCmp((c) => (c.includes(i) ? c : [...c, i].slice(-2))); onTab('comparer'); };

  switch (tab) {
    case 'constellation': return <Constellation book={book} plus={plus} focus={focus} setFocus={setFocus} read={read} />;
    case 'reves': return <Reves book={book} plus={plus} focus={focus} setFocus={setFocus} sel={sel} setSel={setSel} perles={perles} compare={compare} />;
    case 'recurrences': return <Recurrences book={book} plus={plus} read={read} />;
    case 'emotions': return <Emotions book={book} read={read} />;
    case 'comparer': return <Comparer book={book} plus={plus} cmp={cmp} setCmp={setCmp} pick={pick} />;
    case 'perles': return <Perles book={book} perles={perles} pick={pick} />;
    default: return null;
  }
}

/* ---------- Constellation ---------- */
const HEX_POS: [number, number][] = [[110, 55], [110, 125], [110, 195], [350, 55], [350, 125], [350, 195]];
const hex = (x: number, y: number, r: number) =>
  Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 6 + (k * Math.PI) / 3; return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`; }).join(' ');

function Constellation({ book, plus, focus, setFocus, read }: { book: Book; plus: boolean; focus: string | null; setFocus: (k: string | null) => void; read: (k: string) => void }) {
  const [terr, setTerr] = useState<TerrKey | null>(null);
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const counts = territories(book);
  const places = ranked(book, (e) => e.kind === 'lieu' && (!terr || e.terr === terr));
  const center = (focus && book.index[focus]) ? book.index[focus] : ranked(book, (e) => e.kind !== 'emotion')[0]?.entry;
  const links = center ? threads(book, center.key, kind) : [];
  const top = links.slice(0, 8);
  const mx = top[0]?.n ?? 1;
  return (
    <Book2>
      <Page kick={t('Constellation psychique · carte symbolique')} title={t('Les territoires du rêve')}>
        <Note>{t('Les lieux où tes nuits te conduisent. Touche un territoire pour l’ouvrir.')}</Note>
        <Svg width="100%" height={190} viewBox="0 0 460 250" accessibilityLabel={t('Carte des six territoires')}>
          <Circle cx={230} cy={125} r={52} fill="none" stroke="#8a6a44" strokeOpacity={0.35} strokeDasharray="3 5" />
          {HEX_POS.map(([x, y], k) => <Path key={`l${k}`} d={`M${x < 230 ? x + 34 : x - 34} ${y}H${x < 230 ? 178 : 282}`} stroke="#8a6a44" strokeOpacity={0.35} />)}
          <Polygon points={hex(230, 125, 30)} fill="#c9a45c" stroke="#7a5a2a" />
          <SvgText x={230} y={122} textAnchor="middle" fontSize={16} fill="#2a1610">✦</SvgText>
          <SvgText x={230} y={140} textAnchor="middle" fontSize={10} fontFamily={fonts.bodyBold} fill="#2a1610">127</SvgText>
          {TERR.map((x, k) => {
            const [cx, cy] = HEX_POS[k];
            const on = terr === x.key;
            return (
              <G key={x.key} onPress={() => setTerr(on ? null : x.key)} opacity={counts[x.key] ? 1 : 0.55}>
                <Polygon points={hex(cx, cy, 34)} fill={on ? RUBRIC : '#f3ead2'} stroke={on ? '#5a1c1a' : '#8a6a44'} strokeWidth={1.2} />
                <SvgText x={cx} y={cy + 4} textAnchor="middle" fontSize={20} fontFamily={fonts.bodyBold} fill={on ? '#f6e7c8' : INK}>{counts[x.key]}</SvgText>
                <SvgText x={cx} y={cy + 20} textAnchor="middle" fontSize={9} fontFamily={fonts.bodyBold} fill={on ? '#f6e7c8' : INK}>{t(x.short)}</SvgText>
              </G>
            );
          })}
        </Svg>
        <View style={st.terrs}>
          {TERR.map((x) => {
            const on = terr === x.key;
            return (
              <Pressable key={x.key} onPress={() => setTerr(on ? null : x.key)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[st.terr, on && st.chipOn]}>
                <Text style={[st.terrT, on && { color: '#f6e7c8' }]}>{t(x.label)}</Text>
                <Text style={[st.terrS, on && { color: '#e7cfa8' }]}>{dreamsN(counts[x.key])}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={st.chips}>
          {places.length ? places.slice(0, 14).map((r) => <Chip key={r.entry.key} label={`${t(r.entry.label)} · ${r.n}`} on={focus === r.entry.key} onPress={() => setFocus(r.entry.key)} />)
            : <Text style={st.empty}>{t('Aucun lieu nommé dans ce territoire pour l’instant.')}</Text>}
        </View>
        <Fine>{t('Les territoires regroupent les lieux nommés dans tes récits. Un rêve peut en traverser plusieurs.')}</Fine>
      </Page>
      <Page title={t('Les fils invisibles')} count={center ? dreamsN(center.ids.length) : undefined}>
        <Locked plus={plus} title={t('Suis les fils de tes rêves')} text={t('Découvre ce qui revient avec chaque lieu, chaque figure, chaque émotion.')}>
          {center ? (
            <>
              <Note>{t('Ce qui revient avec « {x} » dans les mêmes rêves. Touche un nœud pour suivre son fil.', { x: t(center.label) })}</Note>
              <View style={st.chips}>
                {(['all', 'figure', 'motif', 'emotion', 'lieu'] as const).map((k) => <Chip key={k} label={k === 'all' ? t('Tous') : t(KIND_LABEL[k])} on={kind === k} onPress={() => setKind(k)} />)}
              </View>
              <Svg width="100%" height={230} viewBox="0 0 460 250">
                {top.map((l, n) => {
                  const a = -Math.PI / 2 + (n * 2 * Math.PI) / Math.max(top.length, 1);
                  return <Line key={`w${l.key}`} x1={230} y1={125} x2={230 + 175 * Math.cos(a)} y2={125 + 100 * Math.sin(a)} stroke={KIND_COLOR[book.index[l.key].kind]} strokeWidth={1 + (2.5 * l.n) / mx} strokeOpacity={0.75} />;
                })}
                <Circle cx={230} cy={125} r={46} fill="#d9bf86" stroke="#8a6a44" />
                <SvgText x={230} y={122} textAnchor="middle" fontSize={15} fontFamily={fonts.title} fill={INK}>{clip(t(center.label), 14)}</SvgText>
                <SvgText x={230} y={140} textAnchor="middle" fontSize={9} fontFamily={fonts.bodyBold} fill={INK}>{dreamsN(center.ids.length)}</SvgText>
                {top.map((l, n) => {
                  const a = -Math.PI / 2 + (n * 2 * Math.PI) / Math.max(top.length, 1);
                  const x = 230 + 175 * Math.cos(a), y = 125 + 100 * Math.sin(a);
                  return (
                    <G key={`n${l.key}`} onPress={() => setFocus(l.key)}>
                      <Circle cx={x} cy={y} r={25} fill="#f6eed8" stroke="#8a6a44" />
                      <SvgText x={x} y={y - 1} textAnchor="middle" fontSize={13} fontFamily={fonts.bodyBold} fill={INK}>{l.n}</SvgText>
                      <SvgText x={x} y={y + 12} textAnchor="middle" fontSize={8.5} fontFamily={fonts.bodyBold} fill={INK}>{clip(t(book.index[l.key].label), 13)}</SvgText>
                    </G>
                  );
                })}
              </Svg>
              <View style={st.chips}>
                {links.slice(0, 12).map((l) => <Chip key={l.key} dot={KIND_COLOR[book.index[l.key].kind]} label={`${t(book.index[l.key].label)} · ${l.n}`} onPress={() => setFocus(l.key)} />)}
              </View>
              <View style={st.callout}>
                <Text style={st.calloutB}>{t('Choisis un fil pour l’approfondir')}</Text>
                <Text style={st.calloutP}>{t('Les nombres comptent tes rêves, pas des événements ni des diagnostics.')}</Text>
                <Btn gold label={t('Lire la récurrence : {x}', { x: t(center.label) })} onPress={() => read(center.key)} />
              </View>
            </>
          ) : <Text style={st.empty}>{t('Les fils apparaîtront quand un élément reviendra dans tes rêves.')}</Text>}
        </Locked>
      </Page>
    </Book2>
  );
}

/* ---------- Mes rêves ---------- */
const PERLE_LABEL: Record<string, string> = { en_preparation: 'en préparation', livree: 'reçue', remboursee: 'remboursée' };

function Reves({ book, plus, focus, setFocus, sel, setSel, perles, compare }: {
  book: Book; plus: boolean; focus: string | null; setFocus: (k: string | null) => void; sel: number; setSel: (i: number) => void; perles: PerleRecord[]; compare: (i: number) => void;
}) {
  const [q, setQ] = useState('');
  const [oldest, setOldest] = useState(false);
  const [page, setPage] = useState(0);
  const per = 6;
  let list = book.nights;
  if (focus && book.index[focus]) { const set = new Set(book.index[focus].ids); list = list.filter((n) => set.has(n.i)); }
  if (q.trim()) { const nq = norm(q.trim()); list = list.filter((n) => norm(`${n.dream.title} ${n.dream.story} ${(n.dream.symbols ?? []).join(' ')} ${EMO[n.dream.emotion ?? '']?.label ?? ''}`).includes(nq)); }
  if (oldest) list = [...list].reverse();
  const pages = Math.max(1, Math.ceil(list.length / per));
  const p = Math.min(page, pages - 1);
  const night = book.nights[sel] ?? book.nights[0];
  const d = night.dream;
  const parts = readingParts(d.oniReading, d.title);
  const question = firstQuestion(parts['Ce que le rêve laisse ouvert'] || parts.core);
  const { clair, obscur } = clairObscur(parts, question);
  const echo = echoes(book, night.i);
  const perle = perles.find((x) => String(x.dreamId) === String(d.id));
  const emo = d.emotion ? EMO[d.emotion] : undefined;
  return (
    <Book2>
      <Page title={t('Mes rêves')} count={dreamsN(book.nights.length)}>
        <Note>{t('Toutes tes nuits notées, de la plus récente à la plus ancienne.')}</Note>
        <TextInput value={q} onChangeText={(v) => { setQ(v); setPage(0); }} placeholder={t('Chercher un mot, un lieu, une émotion…')} placeholderTextColor="#8a7658" style={st.search} accessibilityLabel={t('Chercher dans mes rêves')} />
        <View style={st.chips}>
          <Chip label={t('Les plus récents')} on={!oldest} onPress={() => setOldest(false)} />
          <Chip label={t('Les premiers échos')} on={oldest} onPress={() => setOldest(true)} />
          {focus && book.index[focus] ? <Chip label={`${t(book.index[focus].label)} ✕`} on onPress={() => setFocus(null)} /> : null}
        </View>
        {list.length ? list.slice(p * per, p * per + per).map((n) => {
          const on = n.i === night.i;
          return (
            <Pressable key={n.dream.id} onPress={() => setSel(n.i)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[st.dream, on && st.dreamOn]}>
              <Text style={[st.dreamD, on && { color: '#ead2ab' }]}>{fmt(n.date)}{n.dream.emotion && EMO[n.dream.emotion] ? ` · ${t(EMO[n.dream.emotion].label)}` : ''}</Text>
              <Text style={[st.dreamB, on && { color: '#f6e7c8' }]}>{n.dream.title || t('Rêve sans titre')}</Text>
              <Text style={[st.dreamX, on && { color: '#ead2ab' }]} numberOfLines={2}>{n.dream.story}</Text>
            </Pressable>
          );
        }) : <Text style={st.empty}>{t('Aucun rêve ne correspond.')}</Text>}
        {pages > 1 ? (
          <View style={st.pager}>
            <Pressable disabled={p === 0} onPress={() => setPage(p - 1)} style={[st.pg, p === 0 && { opacity: 0.35 }]} accessibilityLabel={t('Page précédente')}><Text style={st.pgT}>←</Text></Pressable>
            <Text style={st.pgT}>{p + 1} / {pages}</Text>
            <Pressable disabled={p >= pages - 1} onPress={() => setPage(p + 1)} style={[st.pg, p >= pages - 1 && { opacity: 0.35 }]} accessibilityLabel={t('Page suivante')}><Text style={st.pgT}>→</Text></Pressable>
          </View>
        ) : null}
      </Page>
      <Page title={t('Ce que le rêve a à me dire')}>
        <Text style={st.meta}>{[fmt(night.date), emo ? t(emo.label) : '', d.intensity ? t('intensité {n}/5', { n: d.intensity }) : ''].filter(Boolean).join(' · ')}</Text>
        <Text style={st.title}>{d.title || t('Rêve sans titre')}</Text>
        {parts.core ? (
          <>
            <Text style={st.lead}>{t('LECTURE D’ONI · HYPOTHÈSE')}</Text>
            {question ? <Text style={st.q}>{question}</Text> : null}
            <Text style={st.body}>{clip(parts.core, 320)}</Text>
          </>
        ) : <Note>{t('Oni n’a pas encore lu ce rêve.')}</Note>}
        <Text style={st.quote}>« {clip(d.story, 220)} »</Text>
        {clair || obscur ? (
          <Locked plus={plus} title={t('Le clair et l’obscur de ton rêve')}>
            <View style={st.duo}>
              <View style={st.clair}><Text style={[st.duoH, { color: RUBRIC }]}>{t('✧ LE CLAIR · CE QUI S’ÉCLAIRE')}</Text><Text style={st.duoP}>{clair || '—'}</Text></View>
              <View style={st.obscur}><Text style={[st.duoH, { color: GOLD }]}>{t('☾ L’OBSCUR · CE QUI DEMEURE DANS L’OMBRE')}</Text><Text style={[st.duoP, { color: '#ead9b4' }]}>{obscur || '—'}</Text></View>
            </View>
          </Locked>
        ) : null}
        <Text style={st.lead}>{t('D’AUTRES RÊVES TE RÉPONDENT')}</Text>
        <Locked plus={plus} title={t('Les rêves qui se répondent')}>
          {echo.length ? echo.map((r) => (
            <Pressable key={r.night.dream.id} onPress={() => setSel(r.night.i)} accessibilityRole="button" style={st.dream}>
              <Text style={st.echoB}>{fmt(r.night.date)} · {r.night.dream.title || t('Rêve sans titre')}</Text>
              <Text style={st.dreamD}>{t('En commun : {x}', { x: r.common.slice(0, 5).map((k) => t(book.index[k].label)).join(' · ') })}</Text>
            </Pressable>
          )) : <Text style={st.empty}>{t('Aucun autre rêve ne lui répond encore assez fort.')}</Text>}
        </Locked>
        <View style={st.actions}>
          <Btn gold label={t('Ouvrir le rêve')} onPress={() => router.push({ pathname: '/reve/[id]', params: { id: d.id } })} />
          <Btn label={t('Comparer ce rêve')} onPress={() => compare(night.i)} />
          <Btn label={perle ? t('Perle : {s}', { s: t(PERLE_LABEL[perle.status] ?? 'en préparation') }) : t('Demander une Perle')} onPress={() => router.push({ pathname: '/reve/[id]', params: { id: d.id } })} />
        </View>
      </Page>
    </Book2>
  );
}

/* ---------- Récurrences ---------- */
function Spark({ months }: { months: number[] }) {
  const mx = Math.max(1, ...months);
  return (
    <Svg width="100%" height={26} viewBox="0 0 120 26">
      {months.map((v, n) => { const h = v ? 4 + (20 * v) / mx : 1; return <Rect key={n} x={n * 10 + 1} y={25 - h} width={7} height={h} rx={1} fill="#b48a4a" />; })}
    </Svg>
  );
}
function Recurrences({ book, plus, read }: { book: Book; plus: boolean; read: (k: string) => void }) {
  const leaves = recurrences(book);
  const free = plus ? leaves.slice(0, 24) : leaves.slice(0, 4);
  const rest = plus ? [] : leaves.slice(4, 12);
  const sh = shadow(book);
  const leaf = (l: (typeof leaves)[number]) => (
    <Pressable key={l.entry.key} onPress={() => read(l.entry.key)} accessibilityRole="button" style={st.leaf}>
      <Text style={[st.leafK, { color: KIND_COLOR[l.entry.kind] }]}>{t(KIND_LABEL[l.entry.kind]).toUpperCase()}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={st.leafB}>{t(l.entry.label)}</Text>
        <Text style={st.leafC}>{dreamsN(l.n)}</Text>
      </View>
      <Spark months={l.months} />
      {l.first ? <Text style={st.dreamD}>{t('du {a} au {b}', { a: fmt(l.first), b: fmt(l.last) })}</Text> : null}
    </Pressable>
  );
  return (
    <Book2>
      <Page kick={t('Feuillets des récurrences')} title={t('Ce qui revient')}>
        <Note>{t('Chaque feuillet suit un lieu, une figure ou un motif présent dans au moins deux rêves, sur les douze derniers mois.')}</Note>
        {leaves.length ? free.map(leaf) : <Text style={st.empty}>{t('Rien ne revient encore : les feuillets naissent au deuxième rêve qui partage un élément.')}</Text>}
        {rest.length ? <Locked plus={plus} title={t('Tous tes feuillets')} text={t('Suis chaque récurrence dans le temps.')}>{rest.map(leaf)}</Locked> : null}
      </Page>
      <Page kick={t('Ombre et récurrences')} title={t('Ce qui demeure dans l’ombre')}>
        <Note>{t('Les éléments qui reviennent dans tes rêves de peur, de colère ou de tristesse ({n}).', { n: sh.dark })}</Note>
        <Locked plus={plus} title={t('Regarder l’ombre avec douceur')}>
          <View style={st.chips}>
            {sh.items.length ? sh.items.map((x) => <Chip key={x.key} label={`${t(book.index[x.key].label)} · ${x.n}`} onPress={() => read(x.key)} />)
              : <Text style={st.empty}>{t('Rien ne se répète encore dans tes nuits difficiles.')}</Text>}
          </View>
        </Locked>
        <Fine>{t('Une ombre n’est pas une menace : c’est une part de toi qui demande à être vue. Si une nuit te pèse, parles-en à quelqu’un de confiance ; le 3114 répond 24 h/24.')}</Fine>
      </Page>
    </Book2>
  );
}

/* ---------- Émotions & figures ---------- */
function Emotions({ book, read }: { book: Book; read: (k: string) => void }) {
  const em = ranked(book, (e) => e.kind === 'emotion');
  const mx = em[0]?.n ?? 1;
  const ins = book.nights.filter((n) => (n.dream.intensity ?? 0) > 0);
  const avg = ins.length ? ins.reduce((a, n) => a + (n.dream.intensity ?? 0), 0) / ins.length : 0;
  const figs = ranked(book, (e) => e.kind === 'figure');
  return (
    <Book2>
      <Page title={t('Le climat de mes nuits')}>
        <Note>{t('Les émotions de tes réveils.')}</Note>
        {em.length ? em.map((r) => {
          const v = EMO[r.entry.key.split(':')[1]]?.val ?? 0;
          return (
            <Pressable key={r.entry.key} onPress={() => read(r.entry.key)} accessibilityRole="button" style={st.bar}>
              <View style={[st.dot, { width: 11, height: 11, backgroundColor: v >= 0 ? '#5f9a6e' : RUBRIC }]} />
              <Text style={st.barB} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t(r.entry.label)}</Text>
              <View style={st.track}><View style={[st.trackI, { width: `${Math.max(6, Math.round((r.n / mx) * 100))}%` }]} /></View>
              <Text style={st.barN}>{r.n}</Text>
            </Pressable>
          );
        }) : <Text style={st.empty}>{t('Note l’émotion de tes réveils : le climat de tes nuits apparaîtra ici.')}</Text>}
        {avg ? <Fine>{t('Intensité moyenne de tes rêves : {n} sur 5.', { n: avg.toFixed(1).replace('.', locale().startsWith('fr') ? ',' : '.') })}</Fine> : null}
      </Page>
      <Page title={t('Les figures qui m’habitent')}>
        <Note>{t('Les personnes et les êtres qui traversent tes rêves. Touche une figure pour relire ses nuits.')}</Note>
        <View style={st.figs}>
          {figs.length ? figs.slice(0, 16).map((r) => (
            <Pressable key={r.entry.key} onPress={() => read(r.entry.key)} accessibilityRole="button" style={st.fig}>
              <Text style={st.figN}>{r.n}</Text>
              <Text style={st.figL} numberOfLines={2}>{t(r.entry.label)}</Text>
            </Pressable>
          )) : <Text style={st.empty}>{t('Les figures de tes rêves apparaîtront ici.')}</Text>}
        </View>
        <Fine>{t('Une figure de rêve parle souvent d’une part de toi, avant de parler de la personne réelle.')}</Fine>
      </Page>
    </Book2>
  );
}

/* ---------- Comparer ---------- */
function Comparer({ book, plus, cmp, setCmp, pick }: { book: Book; plus: boolean; cmp: number[]; setCmp: (c: number[]) => void; pick: (i: number) => void }) {
  const [a, b] = [cmp[0], cmp[1]];
  const common = a !== undefined && b !== undefined ? new Set(shared(book, a, b)) : new Set<string>();
  const toggle = (i: number) => setCmp(cmp.includes(i) ? cmp.filter((x) => x !== i) : [...cmp, i].slice(-2));
  const side = (i: number | undefined, n: 1 | 2) => (
    <Page title={t('Rêve {n}', { n })}>
      {i === undefined ? <Note>{t('Choisis un rêve ci-dessous, ou utilise « Comparer ce rêve » depuis Mes rêves.')}</Note> : (
        <>
          <Text style={st.meta}>{fmt(book.nights[i].date)}</Text>
          <Pressable onPress={() => pick(i)} accessibilityRole="link"><Text style={st.title}>{book.nights[i].dream.title || t('Rêve sans titre')}</Text></Pressable>
          <View style={st.chips}>
            {book.nights[i].els.map((k) => <Chip key={k} dot={KIND_COLOR[book.index[k].kind]} label={t(book.index[k].label)} on={common.has(k)} />)}
          </View>
        </>
      )}
    </Page>
  );
  return (
    <Locked plus={plus} title={t('Compare deux rêves')} text={t('Vois ce qu’ils partagent, lieu par lieu, figure par figure.')}>
      <Text style={st.sum}>
        {a !== undefined && b !== undefined
          ? (common.size ? t('Ces deux rêves partagent {n} élément{s}, surlignés en rouge.', { n: common.size, s: common.size > 1 ? 's' : '' }) : t('Ces deux rêves ne partagent aucun élément nommé.'))
          : t('Deux rêves côte à côte : ce qu’ils partagent apparaît en rouge.')}
      </Text>
      <Book2>
        {side(a, 1)}
        {side(b, 2)}
        <Page title={t('Choisir dans mes rêves')}>
          <View style={st.chips}>
            {book.nights.slice(0, 24).map((n) => <Chip key={n.dream.id} label={`${fmt(n.date)} · ${clip(n.dream.title || t('Rêve sans titre'), 28)}`} on={cmp.includes(n.i)} onPress={() => toggle(n.i)} />)}
          </View>
        </Page>
      </Book2>
    </Locked>
  );
}

/* ---------- Perles & lectures ---------- */
function Perles({ book, perles, pick }: { book: Book; perles: PerleRecord[]; pick: (i: number) => void }) {
  return (
    <Book2>
      <Page title={t('Mes Perles d’Oni')}>
        <Note>{t('Tes lectures approfondies, relues par une personne du Cercle.')}</Note>
        {perles.length ? perles.map((p) => {
          const n = book.nights.find((x) => String(x.dream.id) === String(p.dreamId));
          return (
            <Pressable key={`${p.dreamId}-${p.at}`} disabled={!n} onPress={() => n && pick(n.i)} accessibilityRole="button" style={st.dream}>
              <Text style={st.echoB}>{n?.dream.title || t('Rêve sans titre')}</Text>
              <Text style={st.dreamD}>{fmt(new Date(p.at))} · {t(PERLE_LABEL[p.status] ?? 'en préparation')}</Text>
            </Pressable>
          );
        }) : <Note>{t('Tu n’as pas encore demandé de Perle. Ouvre un rêve pour en demander une.')}</Note>}
      </Page>
      <Page title={t('Les autres lectures')}>
        <Note>{t('Ce que tu explores avec les Sœurs prolonge ton Grimoire.')}</Note>
        <View style={st.actions}>
          <Btn label={t('Mes lectures de la main avec Terra')} onPress={() => router.push('/mes-lectures')} />
          <Btn label={t('Écrire dans mon journal')} onPress={() => router.push('/journal-intime')} />
          <Btn label={t('Parler aux Sœurs')} onPress={() => router.push('/soeurs')} />
        </View>
      </Page>
    </Book2>
  );
}

export function LivreFoot() {
  return <Text style={st.foot}>{t('Une relation est construite à partir de mots réellement présents dans tes rêves. Elle invite à les regarder ensemble, sans prouver ni diagnostiquer. Tes rêves restent privés.')}</Text>;
}

const st = StyleSheet.create({
  tabs: { gap: 6, paddingVertical: 2 },
  tab: { width: 104, minHeight: 54, justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 8, borderRadius: 8, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, borderWidth: 1, borderColor: 'rgba(230,201,127,0.18)', backgroundColor: '#24160f' },
  tabOn: { backgroundColor: PARCH, borderColor: 'transparent', borderBottomWidth: 3, borderBottomColor: RUBRIC },
  tabT: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 15, color: '#d8c69f', textAlign: 'center' },
  tabTOn: { color: INK },
  tabP: { position: 'absolute', top: 3, right: 6, fontSize: 9, color: '#d9b66a' },
  book: { padding: 7, gap: 7, borderRadius: 14, backgroundColor: '#3d1d16', borderWidth: 1, borderColor: 'rgba(230,201,127,0.55)' },
  page: { padding: 18, paddingBottom: 20, borderRadius: 6, backgroundColor: PARCH, borderBottomWidth: 3, borderBottomColor: '#c9a45c', gap: 8 },
  corner: { position: 'absolute', top: 8, left: 8, width: 26, height: 26, borderTopWidth: 1, borderLeftWidth: 1, borderColor: '#a37d3a', opacity: 0.6 },
  kick: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderWidth: 1, borderColor: LINE, borderRadius: 99, fontFamily: fonts.bodyBold, fontSize: 10.5, color: SEPIA },
  h3: { flex: 1, fontFamily: fonts.title, fontSize: 26, lineHeight: 30, color: INK },
  count: { paddingHorizontal: 9, paddingVertical: 3, borderWidth: 1, borderColor: LINE, borderRadius: 99, fontFamily: fonts.bodyBold, fontSize: 10.5, color: SEPIA },
  fleuron: { marginTop: -6, fontSize: 14, color: SEPIA },
  note: { fontFamily: fonts.title, fontSize: 16.5, lineHeight: 22, color: '#6a5238' },
  fine: { fontFamily: fonts.titleItalic, fontSize: 14.5, lineHeight: 20, color: '#7a6448' },
  empty: { fontFamily: fonts.titleItalic, fontSize: 15, color: '#7a6448' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderColor: LINE, borderRadius: 4, backgroundColor: 'rgba(255,250,235,0.55)' },
  chipOn: { backgroundColor: RUBRIC, borderColor: 'transparent' },
  chipT: { fontFamily: fonts.title, fontSize: 15.5, color: INK },
  dot: { width: 8, height: 8, borderRadius: 4 },
  terrs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  terr: { width: '48.5%', paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: LINE, borderRadius: 4, backgroundColor: 'rgba(255,250,235,0.5)' },
  terrT: { fontFamily: fonts.title, fontSize: 16, color: INK },
  terrS: { fontFamily: fonts.bodyMedium, fontSize: 11, color: SEPIA },
  callout: { gap: 6, padding: 12, borderLeftWidth: 3, borderLeftColor: '#d9b66a', borderRadius: 4, backgroundColor: 'rgba(201,164,92,0.18)' },
  calloutB: { fontFamily: fonts.bodyBold, fontSize: 14, color: RUBRIC },
  calloutP: { fontFamily: fonts.title, fontSize: 15, color: '#5b4530' },
  search: { minHeight: 44, borderBottomWidth: 1, borderBottomColor: 'rgba(58,40,23,0.45)', fontFamily: fonts.titleItalic, fontSize: 18, color: INK, paddingHorizontal: 2 },
  dream: { padding: 11, borderWidth: 1, borderColor: LINE, borderRadius: 4, backgroundColor: 'rgba(255,250,235,0.38)', gap: 2 },
  dreamOn: { backgroundColor: RUBRIC, borderColor: 'transparent' },
  dreamD: { fontFamily: fonts.bodyBold, fontSize: 11, color: SEPIA },
  dreamB: { fontFamily: fonts.title, fontSize: 19, color: INK },
  dreamX: { fontFamily: fonts.title, fontSize: 15, lineHeight: 19, color: '#6a5238' },
  echoB: { fontFamily: fonts.title, fontSize: 16.5, color: INK },
  pager: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pg: { minWidth: 44, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: LINE, borderRadius: 4 },
  pgT: { fontFamily: fonts.bodyBold, fontSize: 12, color: SEPIA },
  meta: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: SEPIA },
  title: { fontFamily: fonts.title, fontSize: 26, lineHeight: 30, color: INK },
  lead: { marginTop: 6, fontFamily: fonts.bodyBold, fontSize: 10.5, letterSpacing: 1.1, color: SEPIA },
  q: { fontFamily: fonts.title, fontSize: 21, lineHeight: 26, color: RUBRIC },
  body: { fontFamily: fonts.title, fontSize: 17, lineHeight: 23, color: INK },
  quote: { padding: 10, borderLeftWidth: 3, borderLeftColor: '#dcc9a0', backgroundColor: 'rgba(255,250,235,0.45)', fontFamily: fonts.titleItalic, fontSize: 16, lineHeight: 22, color: '#5b4530' },
  duo: { borderWidth: 1, borderColor: LINE, borderRadius: 4, overflow: 'hidden' },
  clair: { padding: 12, backgroundColor: 'rgba(255,250,235,0.6)', gap: 4 },
  obscur: { padding: 12, backgroundColor: '#2c1f17', gap: 4 },
  duoH: { fontFamily: fonts.bodyBold, fontSize: 10.5, letterSpacing: 1 },
  duoP: { fontFamily: fonts.title, fontSize: 16, lineHeight: 21, color: INK },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  btn: { minHeight: 42, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 6 },
  btnGold: { backgroundColor: '#e2c27f', borderBottomWidth: 2, borderBottomColor: '#7a5a2a' },
  btnLine: { backgroundColor: 'rgba(255,250,235,0.45)', borderWidth: 1, borderColor: LINE },
  btnT: { fontFamily: fonts.bodyBold, fontSize: 13, color: INK, textAlign: 'center' },
  lock: { minHeight: 230, justifyContent: 'center' },
  veil: { opacity: 0.18 },
  pay: { position: 'absolute', alignSelf: 'center', width: '92%', maxWidth: 340, padding: 16, gap: 8, alignItems: 'center', borderRadius: 8, backgroundColor: '#20140e', borderWidth: 1, borderColor: 'rgba(230,201,127,0.55)' },
  payEy: { fontFamily: fonts.bodyBold, fontSize: 10.5, letterSpacing: 1.4, color: GOLD },
  payH: { fontFamily: fonts.title, fontSize: 21, color: '#f2dfae', textAlign: 'center' },
  payP: { fontFamily: fonts.title, fontSize: 15, lineHeight: 20, color: '#ead9b4', textAlign: 'center' },
  payS: { fontFamily: fonts.body, fontSize: 11, color: '#bba57f' },
  leaf: { padding: 11, borderWidth: 1, borderColor: LINE, borderRadius: 4, backgroundColor: 'rgba(255,250,235,0.38)', gap: 2, marginBottom: 6 },
  leafK: { fontFamily: fonts.bodyBold, fontSize: 9.5, letterSpacing: 1.2 },
  leafB: { flexShrink: 1, fontFamily: fonts.title, fontSize: 18, color: INK },
  leafC: { fontFamily: fonts.bodyBold, fontSize: 12, color: RUBRIC },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34 },
  barB: { width: 122, fontFamily: fonts.title, fontSize: 17, color: INK },
  barN: { width: 22, textAlign: 'right', fontFamily: fonts.bodyBold, fontSize: 12, color: SEPIA },
  track: { flex: 1, height: 7, borderRadius: 7, backgroundColor: 'rgba(58,40,23,0.1)' },
  trackI: { height: 7, borderRadius: 7, backgroundColor: '#a3623b' },
  figs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fig: { width: '31%', minHeight: 70, alignItems: 'center', justifyContent: 'center', padding: 8, borderWidth: 1, borderColor: LINE, borderTopLeftRadius: 40, borderTopRightRadius: 40, borderRadius: 6, backgroundColor: 'rgba(255,250,235,0.5)' },
  figN: { fontFamily: fonts.title, fontSize: 24, color: RUBRIC },
  figL: { fontFamily: fonts.bodyBold, fontSize: 11, color: INK, textAlign: 'center' },
  sum: { marginBottom: 10, fontFamily: fonts.titleItalic, fontSize: 16.5, color: '#e8d6ac' },
  foot: { fontFamily: fonts.titleItalic, fontSize: 14, lineHeight: 20, color: '#a8977a', textAlign: 'center' },
});
