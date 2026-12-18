import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ComponentProps, type ReactNode } from 'react';
import { AppState, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NaiaCard } from '../../components/HomeSisters';
import { MoonPhase } from '../../components/MoonPhase';
import { RituelDuJour } from '../../components/RituelDuJour';
import { Notice, SiteFooter } from '../../components/ui';
import { locale, quote, t } from '../../i18n';
import { SISTERS, type Sister } from '../../lib/content';
import { appendTranscript } from '../../lib/dictation';
import { homeCalendar, thoughtOfDay } from '../../lib/home-sky';
import { addPresence, allRecurringMotifs, greetingKey } from '../../lib/insights';
import { draftKey } from '../../lib/local-draft';
import { moonAt } from '../../lib/moon';
import { palmOwnerFor } from '../../lib/palm';
import { useSession } from '../../lib/session';
import { KEYS, local } from '../../lib/storage';
import { colors, fonts, radius, sisters, space, textSize, tint } from '../../lib/theme';
import { useLocalDraft } from '../../lib/use-local-draft';
import { track } from '../../lib/analytics';
import { isSister } from '../../lib/analytics-logic';

type Icon = ComponentProps<typeof MaterialCommunityIcons>['name'];
const LOGO = require('../../../assets/images/header-logo.png');
const GRIMOIRE = require('../../../assets/images/nav-grimoire.png');
const GOLD = colors.goldSoft;
const NIGHT = colors.night;

// L’ordre de la grille est indépendant du cycle des citations.
const HOME_SISTERS = (['oni', 'astria', 'terra', 'alka', 'naia', 'ignis', 'irma'] as const)
  .map(slug => SISTERS.find(sister => sister.slug === slug)!);

// Un point distinct par Sœur, sans recadrage des étoiles aux bords.
const PLEIADES = [[8, 29], [25, 20], [35, 40], [46, 12], [61, 26], [72, 7], [91, 20]] as const;

function SevenStars({ width }: { width: number }) {
  return (
    <Svg width={width} height={width / 2} viewBox="0 0 100 50" accessible={false} pointerEvents="none">
      <Path d="M8 29 L25 20 L35 40 L61 26 L46 12 L25 20 M61 26 L72 7 L91 20"
        stroke={GOLD} strokeOpacity={0.55} strokeWidth={0.9} fill="none" />
      {PLEIADES.map(([x, y]) => (
        <Path key={x} transform={`translate(${x} ${y})`}
          d="M0 -6 L1.6 -1.6 L5 0 L1.6 1.6 L0 6 L-1.6 1.6 L-5 0 L-1.6 -1.6 Z"
          fill="#ffe5a6" />
      ))}
    </Svg>
  );
}

// Textes éditoriaux du Cercle, attachés à chaque voix plutôt qu'attribués au hasard.
const THOUGHTS = [
  'Au réveil, garde une image.',
  'Ce qui revient n’est pas toujours tout à fait pareil.',
  'Donne un mot à ce que tu ressens, sans te presser.',
  'Tu peux poser ce que tu tiens, juste un instant.',
  'Commence par le geste que tu peux faire aujourd’hui.',
  'Qu’est-ce qui t’appelle, quand personne ne te regarde ?',
  'Tu n’as pas à choisir avant d’avoir écouté toutes tes hésitations.',
] as const;
function Access({ icon, label, onPress, expanded, visual, detail, note }: {
  icon?: Icon; label: string; onPress: () => void; expanded?: boolean; visual?: ReactNode; detail?: string; note?: string;
}) {
  const collapsible = expanded !== undefined;
  return (
    <Pressable onPress={onPress} accessibilityRole={collapsible ? 'button' : 'link'}
      accessibilityLabel={detail ? [label, detail, note].filter(Boolean).join(', ') : label}
      accessibilityState={collapsible ? { expanded } : undefined}
      aria-expanded={expanded}
      style={({ pressed }) => [st.access, pressed && st.pressed]}>
      {visual || <MaterialCommunityIcons name={icon} size={26} color={colors.gold} aria-hidden />}
      <View style={st.accessCopy}>
        <Text style={st.accessTitle}>{label}</Text>
        {detail && <Text style={st.detail}>{detail}</Text>}
        {note && <Text style={st.note}>{note}</Text>}
      </View>
      <MaterialCommunityIcons name={collapsible ? (expanded ? 'chevron-up' : 'chevron-down') : 'chevron-right'} size={21} color={colors.gold} aria-hidden />
    </Pressable>
  );
}

type SisterCards = Record<Sister['slug'], { label: string; open: () => void; disabled?: boolean }>;

function SisterTiles({ cards, tileSize, compact }: { cards: SisterCards; tileSize: number; compact: boolean }) {
  // En deux colonnes, Astria et Terra occupent ensemble la première rangée.
  const tiles = compact ? HOME_SISTERS : [
    ...HOME_SISTERS.filter(s => s.slug === 'astria' || s.slug === 'terra'),
    ...HOME_SISTERS.filter(s => s.slug !== 'astria' && s.slug !== 'terra'),
  ];
  const portraitSize = Math.min(72, Math.round(tileSize * 0.41));
  return (
    <>
      {tiles.map(({ slug, image, name }) => {
        const { label, open: openCard, disabled } = cards[slug];
        const open = () => { void track('sister.opened', { sister: slug, mode: 'feature' }); openCard(); };
        const color = sisters[slug];
        return (
          <Pressable key={slug} testID={`home-sister-${slug}`} accessibilityRole={slug === 'naia' ? 'button' : 'link'}
            accessibilityLabel={`${name}, ${label}`} disabled={disabled} onPress={open}
            style={({ pressed }) => [st.card, {
              width: tileSize, minHeight: tileSize, borderColor: tint(color, 0.38),
              backgroundColor: tint(color, 0.075),
            }, (pressed || disabled) && st.pressed]}>
            <Image source={image} accessible={false} style={{
              width: portraitSize, height: portraitSize, borderRadius: portraitSize / 2, borderWidth: 1, borderColor: color,
            }} />
            <Text style={[st.cardName, { color }]}>{name}</Text>
            <Text style={[st.cardAction, { fontSize: compact ? 11.5 : 13 }]}>{label}</Text>
          </Pressable>
        );
      })}
    </>
  );
}

export default function Home() {
  const { user, isDemo, dreams } = useSession();
  const { width, fontScale } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const exploreY = useRef(0);
  const [scrolled, setScrolled] = useState(false);
  const [showMotifs, setShowMotifs] = useState(false);
  const motifs = useMemo(() => showMotifs ? allRecurringMotifs(dreams) : [], [showMotifs, dreams]);
  const pageWidth = Math.min(width, 520);
  const columns = fontScale > 1.65 ? 1 : pageWidth < 375 || fontScale > 1.1 ? 2 : 3;
  const tileSize = Math.floor((pageWidth - 2 * space.md - (columns - 1) * space.sm) / columns);
  const titleSize = Math.min(27, (pageWidth - 32) / 12.5);
  // « Bon après-midi » doit tenir entière à côté de la Lune, y compris sur le web (sans réduction automatique).
  const greetingSize = Math.min(34, (pageWidth - 2 * space.md - 112) / 7.4);
  const opening = useLocalDraft(draftKey(palmOwnerFor(isDemo, user?.id), 'home'));
  const [openingBusy, setOpeningBusy] = useState(false);
  const [openingError, setOpeningError] = useState(false);
  const locked = useRef(false);
  const [showRituals, setShowRituals] = useState(false);
  const [showEmotion, setShowEmotion] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [ritualTick, setRitualTick] = useState(0);
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => setNow(new Date()), []));
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') setNow(new Date()); });
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  useEffect(() => {
    local.getJson<string[]>(KEYS.presenceDays, []).then(days => {
      const next = addPresence(days);
      if (next.length !== days.length) return local.setJson(KEYS.presenceDays, next);
    }).catch(() => undefined);
  }, []);
  const moon = useMemo(() => moonAt(now), [now]);
  const thoughtIndex = thoughtOfDay(now);
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const calendar = useMemo(() => homeCalendar(new Date(day)), [day]);
  const date = useMemo(() => new Date(day).toLocaleDateString(locale(), {
    weekday: 'long', day: 'numeric', month: 'long',
  }), [day]);
  const phase = t(calendar.quarter ?? moon.label);
  const illumination = t('{n} % éclairée', { n: moon.illuminated });
  const nextFull = calendar.full && t('Pleine lune le {date}', {
    date: calendar.full.toLocaleDateString(locale(), { day: 'numeric', month: 'long' }),
  });
  const openMoon = () => router.navigate({ pathname: '/symboles', params: { recherche: 'lune' } });
  const openAstria = () => router.push({ pathname: '/page', params: { path: '/quiz-astria/', title: 'Astria' } });
  const openCircle = () => scroll.current?.scrollTo({ y: exploreY.current, animated: true });

  // Un ancien brouillon local est transféré à l’écran Rêve, jamais jeté.
  const startDream = async () => {
    if (locked.current) return;
    locked.current = true;
    setOpeningBusy(true);
    setOpeningError(false);
    try {
      if (opening.text.trim()) {
        const key = isDemo ? KEYS.demoPendingTranscript : KEYS.pendingTranscript;
        const previous = await local.getJson<string>(key, '');
        await local.setJson(key, appendTranscript(previous, opening.text).slice(0, 20000));
        await opening.clear();
      }
      router.navigate('/reve');
    } catch {
      setOpeningError(true);
    } finally {
      locked.current = false;
      setOpeningBusy(false);
    }
  };

  const cards: SisterCards = {
    oni: { label: t('Lire mes rêves'), open: startDream, disabled: !opening.ready || openingBusy },
    astria: { label: t('Ma carte du Cercle'), open: openAstria },
    terra: { label: t('Lire ma main'), open: () => router.push('/lecture-main') },
    alka: { label: t('Relier les motifs'), open: () => router.push({ pathname: '/chemin', params: { s: 'alka' } }) },
    naia: { label: t('Mes émotions'), open: () => { setShowEmotion(true); openCircle(); } },
    ignis: { label: t('Passer à l’action'), open: () => router.push({ pathname: '/chemin', params: { s: 'ignis' } }) },
    irma: { label: t('Faire un choix'), open: () => router.navigate('/oracle') },
  };

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={[st.header, scrolled && st.opaque]}>
        <Pressable style={st.brand} accessibilityRole="button" accessibilityLabel={t('Accueil')}
          onPress={() => scroll.current?.scrollTo({ y: 0, animated: true })}>
          <Image source={LOGO} style={st.logo} accessible={false} />
          <View style={st.brandCopy}>
            <Text style={st.brandText}>Le Cercle 127</Text>
            {isDemo && <Text style={st.tagline}>{t('Démonstration locale')}</Text>}
          </View>
        </Pressable>
        <SevenStars width={Math.min(72, pageWidth * 0.17)} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('Ouvrir le menu')} style={st.menu} onPress={() => router.push('/menu')}>
          <View style={st.stroke} /><View style={st.stroke} />
        </Pressable>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled"
        onScroll={({ nativeEvent }) => setScrolled(nativeEvent.contentOffset.y > 8)}
        scrollEventThrottle={64}>
        <View style={st.hero}>
          <View style={st.welcome}>
            <View style={st.hello}>
              <Text style={st.date}>{date}</Text>
              <Text style={[st.greeting, { fontSize: greetingSize }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t(greetingKey(now))}</Text>
            </View>
            <Pressable style={st.skyMoon} onPress={openMoon} accessibilityRole="link"
              accessibilityLabel={t('La Lune : {phase}, {percent} % éclairée. Découvrir le symbole.', { phase, percent: moon.illuminated })}>
              <MoonPhase fraction={moon.fraction} waxing={moon.waxing} size={36} />
              <Text style={st.skyText} numberOfLines={2}>{phase}</Text>
              <Text style={st.skyPercent}>{moon.illuminated} %</Text>
            </Pressable>
          </View>
          <Text style={[st.heroTitle, { fontSize: titleSize }]} accessibilityRole="header"
            numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
            {t('Que reste-t-il de ton rêve ?')}
          </Text>
          <View style={st.actions}>
            <Pressable accessibilityRole="button" disabled={!opening.ready || openingBusy}
              accessibilityState={{ busy: openingBusy, disabled: !opening.ready || openingBusy }}
              onPress={() => void startDream()} style={({ pressed }) => [st.dream, (pressed || openingBusy || !opening.ready) && st.pressed]}>
              <Text style={st.dreamLabel}>{openingBusy ? '…' : t('Raconter mon rêve à Oni')}</Text>
            </Pressable>
            {opening.error && <Notice tone="error" text={t('Le brouillon n’a pas pu être enregistré sur cet appareil.')} />}
            {openingError && <Notice tone="error" text={t('Impossible de préparer ton rêve. Réessaie.')} />}
            <Pressable accessibilityRole="link" onPress={() => router.navigate('/grimoire')}
              style={({ pressed }) => [st.grimoire, pressed && st.pressed]}>
              <Image source={GRIMOIRE} style={st.book} accessible={false} />
              <Text style={st.bookLabel}>{t('Ouvrir mon Grimoire')}</Text>
            </Pressable>
          </View>
          <View style={st.sectionHead}>
            <Text style={st.sectionTitle} accessibilityRole="header">{t('Les Sept Sœurs')}</Text>
            <SevenStars width={68} />
          </View>
          <View style={st.cards}>
            <SisterTiles cards={cards} tileSize={tileSize} compact={columns === 3} />
            <View style={[st.quote, { width: columns === 3 ? tileSize * 2 + space.sm : tileSize }]}>
              <Text style={[st.quoteText, columns === 2 && st.compactQuote]}>{quote(t(THOUGHTS[thoughtIndex]))}</Text>
              <Text style={st.quoteName}>— {SISTERS[thoughtIndex].name}</Text>
            </View>
          </View>
          {/* La conversation avec les Sœurs reste visible dès l’accueil (et non repliée plus bas). */}
          <View style={st.talk}>
            <Text style={st.talkTitle} accessibilityRole="header">{t('Parler aux Sœurs')}</Text>
            <View style={st.talkRow}>
              {SISTERS.map(sister => <Pressable key={sister.slug} accessibilityRole="link"
                accessibilityLabel={t('Parler à {v0}', { v0: sister.name })}
                onPress={() => {
                  if (isSister(sister.slug)) void track('sister.opened', { sister: sister.slug, mode: 'conversation' });
                  router.push({ pathname: '/conversation', params: { sister: sister.slug } });
                }}
                style={({ pressed }) => [st.talkItem, pressed && st.pressed]}>
                <Image source={sister.image} style={[st.talkAvatar, { borderColor: sisters[sister.slug] }]} accessible={false} />
                <Text style={[st.talkName, { color: sisters[sister.slug] }]} numberOfLines={1}>{sister.name}</Text>
              </Pressable>)}
            </View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Explorer le Cercle')} style={st.more} onPress={openCircle}>
            <MaterialCommunityIcons name="chevron-down" size={28} color={GOLD} aria-hidden />
          </Pressable>
        </View>

        <View style={st.body} onLayout={({ nativeEvent }) => { exploreY.current = nativeEvent.layout.y; }}>
          <Text style={st.exploreTitle} accessibilityRole="header">{t('Explorer le Cercle')}</Text>
          <View style={st.list}>
            <Access label={t('Mes émotions')} icon="water-outline" expanded={showEmotion} onPress={() => setShowEmotion(v => !v)} />
            {showEmotion && <NaiaCard folded onRecorded={() => setRitualTick(n => n + 1)} />}
            <Access label={t('La Lune aujourd’hui')} detail={`${phase} · ${illumination}`} note={nextFull}
              visual={<MoonPhase fraction={moon.fraction} waxing={moon.waxing} size={42} />} onPress={openMoon} />
            <Access label={t('Rituels du jour')} icon="fire" expanded={showRituals} onPress={() => setShowRituals(v => !v)} />
            <View style={!showRituals && st.hidden} accessibilityElementsHidden={!showRituals}>
              <RituelDuJour refreshKey={ritualTick} summaryOnly />
            </View>
            <Access label={t('Mes motifs')} icon="vector-link" expanded={showMotifs} onPress={() => setShowMotifs(v => !v)} />
            {showMotifs && <View style={st.motifs}>
              {motifs.slice(0, 5).map(([name, count]) => <Text style={st.note} key={name}>{name} · {count}</Text>)}
              {!motifs.length && <Text style={st.note}>{t('Aucun motif récurrent pour le moment.')}</Text>}
              <Pressable style={st.alka} accessibilityRole="link" onPress={() => router.push({ pathname: '/chemin', params: { s: 'alka' } })}>
                <Text style={st.link}>{t('Explorer avec Alka')}  →</Text>
              </Pressable>
            </View>}
            <Access label={t('Mon parcours')} icon="map-marker-path" onPress={() => router.push('/parcours')} />
          </View>

          <Access label={t('Découvrir le Cercle')} icon="compass-outline" expanded={showMore} onPress={() => setShowMore(v => !v)} />
          {showMore && <View style={st.discovery}>
            <Access label={t('Nuit noire · Après un cauchemar')} icon="weather-night" onPress={() => router.push('/nuit-noire')} />
            <Access label={t('Mes lectures')} icon="book-open-outline" onPress={() => router.push('/mes-lectures')} />
            <Access label={t('Apprendre et explorer')} icon="compass-rose" onPress={() => router.push('/explorer')} />
          </View>}
          <SiteFooter />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: NIGHT },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, minHeight: 60, paddingVertical: 6, backgroundColor: NIGHT, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  opaque: { borderBottomColor: colors.goldDeep },
  brand: { flexDirection: 'row', gap: 10, minHeight: 44, alignItems: 'center', flexShrink: 1 },
  brandCopy: { flexShrink: 1 },
  brandText: { color: colors.text, fontFamily: fonts.title, fontSize: 23 },
  tagline: { color: GOLD, fontFamily: fonts.bodyMedium, fontSize: 11 },
  logo: { width: 36, height: 36, borderRadius: 18 },
  menu: { width: 44, height: 44, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', gap: 6 },
  stroke: { width: 21, height: 1.5, borderRadius: 1, backgroundColor: colors.text },
  scroll: { paddingBottom: 44 },
  hero: { width: '100%', maxWidth: 520, alignSelf: 'center', alignItems: 'center' },
  welcome: { width: '100%', flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, gap: space.sm, marginTop: 12 },
  hello: { flex: 1, gap: space.xs },
  date: { fontFamily: fonts.bodyBold, fontSize: 11, letterSpacing: 1.3, textTransform: 'uppercase', color: colors.muted },
  greeting: { fontFamily: fonts.title, color: colors.text },
  skyMoon: { width: 104, alignItems: 'center', gap: 2, minHeight: 44 },
  skyText: { fontFamily: fonts.bodyMedium, color: GOLD, fontSize: 11, lineHeight: 14, textAlign: 'center', marginTop: 3 },
  skyPercent: { fontFamily: fonts.bodyMedium, color: colors.muted, fontSize: 11, fontVariant: ['tabular-nums'] },
  heroTitle: { width: '100%', fontFamily: fonts.title, color: colors.gold, paddingHorizontal: space.md, marginTop: 2, marginBottom: 12 },
  actions: { width: '100%', paddingHorizontal: space.md, gap: 10 },
  dream: { minHeight: 52, borderRadius: radius.pill, backgroundColor: GOLD, justifyContent: 'center', paddingHorizontal: space.ms, paddingVertical: 8 },
  dreamLabel: { fontFamily: fonts.title, color: colors.onGold, fontSize: 23, textAlign: 'center' },
  grimoire: { minHeight: 48, borderRadius: radius.pill, borderColor: colors.gold, borderWidth: 1, flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space.ms, paddingVertical: 6 },
  book: { width: 28, height: 28 },
  bookLabel: { flexShrink: 1, color: GOLD, fontFamily: fonts.bodyBold, fontSize: 15, textAlign: 'center' },
  sectionHead: { width: '100%', paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.ms, marginBottom: space.sm },
  sectionTitle: { fontFamily: fonts.title, fontSize: 26, color: colors.text, flexShrink: 1 },
  cards: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: space.md, gap: space.sm, justifyContent: 'center' },
  card: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 3, paddingVertical: 5, gap: 2 },
  cardName: { fontFamily: fonts.title, fontSize: 20, textAlign: 'center' },
  cardAction: { color: colors.text, fontFamily: fonts.bodyMedium, textAlign: 'center', width: '100%' },
  quote: { alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingHorizontal: space.sm, paddingVertical: space.xs },
  quoteText: { fontFamily: fonts.titleItalic, color: colors.text, textAlign: 'center', fontSize: 18, lineHeight: 21 },
  compactQuote: { fontSize: 16, lineHeight: 18 },
  quoteName: { fontFamily: fonts.bodyMedium, color: GOLD, fontSize: 13 },
  link: { fontFamily: fonts.bodyMedium, color: GOLD, fontSize: 15 },
  more: { minHeight: 44, width: '45%', alignItems: 'center', justifyContent: 'center' },
  exploreTitle: { color: colors.text, fontFamily: fonts.title, fontSize: 30 },
  body: { paddingHorizontal: space.md, width: '100%', maxWidth: 520, alignSelf: 'center', gap: space.md },
  motifs: { gap: space.sm, paddingHorizontal: space.md, paddingTop: space.ms },
  alka: { minHeight: 44, justifyContent: 'center' },
  list: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  access: { minHeight: 52, paddingVertical: space.ms, gap: space.ms, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  accessCopy: { flex: 1, minWidth: 0 },
  accessTitle: { fontFamily: fonts.bodyMedium, color: colors.text, fontSize: 16 },
  detail: { fontFamily: fonts.bodyMedium, color: GOLD, fontSize: 14, marginTop: 2 },
  note: { fontFamily: fonts.body, color: '#c5c6e4', fontSize: 14, marginTop: 2 },
  pressed: { opacity: 0.7 },
  talk: { width: '100%', paddingHorizontal: space.md, marginTop: space.md, gap: space.sm },
  talkTitle: { fontFamily: fonts.title, fontSize: 22, color: colors.text },
  talkRow: { flexDirection: 'row', justifyContent: 'space-between' },
  talkItem: { alignItems: 'center', gap: space.xs, flex: 1, minHeight: 44 },
  talkAvatar: { width: 42, height: 42, borderRadius: 21, borderWidth: 1 },
  talkName: { fontFamily: fonts.bodyMedium, fontSize: textSize.xs },
  hidden: { display: 'none' },
  discovery: { marginTop: -space.md },
});
