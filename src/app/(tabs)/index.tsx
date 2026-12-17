import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ComponentProps, type ReactNode } from 'react';
import { AppState, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NaiaCard } from '../../components/HomeSisters';
import { MoonPhase } from '../../components/MoonPhase';
import { RituelDuJour } from '../../components/RituelDuJour';
import { Notice, SiteFooter } from '../../components/ui';
import { getLang, locale, quote, t } from '../../i18n';
import { SISTERS } from '../../lib/content';
import { appendTranscript } from '../../lib/dictation';
import { homeCalendar, thoughtOfDay } from '../../lib/home-sky';
import { addPresence, allRecurringMotifs } from '../../lib/insights';
import { draftKey } from '../../lib/local-draft';
import { moonAt } from '../../lib/moon';
import { palmOwnerFor } from '../../lib/palm';
import { useSession } from '../../lib/session';
import { KEYS, local } from '../../lib/storage';
import { colors, fonts, radius, space, textSize } from '../../lib/theme';
import { useLocalDraft } from '../../lib/use-local-draft';

type Icon = ComponentProps<typeof MaterialCommunityIcons>['name'];
const LOGO = require('../../../assets/images/accueil-sceau.webp');
const TERRA = require('../../../assets/images/accueil-terra.webp');
const ASTRIA = require('../../../assets/images/accueil-astria.webp');
const LAKE = require('../../../assets/images/accueil-lac.webp');
const STARS = require('../../../assets/images/accueil-pleiades.webp');
const NIGHT = '#0d0e26';
const GOLD = '#ffda81';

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
        <Text style={[st.accessTitle, visual && !detail ? st.sistersTitle : null]}>{label}</Text>
        {detail && <Text style={st.detail}>{detail}</Text>}
        {note && <Text style={st.note}>{note}</Text>}
      </View>
      <MaterialCommunityIcons name={collapsible ? (expanded ? 'chevron-up' : 'chevron-down') : 'chevron-right'} size={21} color={colors.gold} aria-hidden />
    </Pressable>
  );
}

export default function Home() {
  const { user, isDemo, dreams } = useSession();
  const { width } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const exploreY = useRef(0);
  const [viewport, setViewport] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [showMotifs, setShowMotifs] = useState(false);
  const motifs = useMemo(() => showMotifs ? allRecurringMotifs(dreams) : [], [showMotifs, dreams]);
  const unit = Math.min(width, 460) / 390;
  const skyHeight = Math.min(244, Math.max(172, Math.min(232 * unit, viewport - 344)));
  const opening = useLocalDraft(draftKey(palmOwnerFor(isDemo, user?.id), 'home'));
  const [openingBusy, setOpeningBusy] = useState(false);
  const [openingError, setOpeningError] = useState(false);
  const locked = useRef(false);
  const [showSisters, setShowSisters] = useState(false);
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

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <View style={[st.header, scrolled && st.opaque]}>
        <Pressable style={st.brand} accessibilityRole="button" accessibilityLabel={t('Accueil')}
          onPress={() => scroll.current?.scrollTo({ y: 0, animated: true })}>
          <Image source={LOGO} style={st.logo} accessible={false} />
          <View>
            <Text style={st.brandText}>Le Cercle 127</Text>
            {isDemo && <Text style={st.demo}>{t('Démonstration locale')}</Text>}
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Ouvrir le menu')} style={st.menu} onPress={() => router.push('/menu')}>
          <View style={st.stroke} /><View style={st.stroke} />
        </Pressable>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled"
        onLayout={({ nativeEvent }) => setViewport(nativeEvent.layout.height)}
        onScroll={({ nativeEvent }) => setScrolled(nativeEvent.contentOffset.y > 8)}
        scrollEventThrottle={64}>
        <View style={[st.hero, { minHeight: viewport }]}>
          <View style={{ width: '100%', height: skyHeight }}>
            <Image source={LAKE} style={st.lake} resizeMode="stretch" accessible={false} />
            <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
              <Defs><LinearGradient id="lakeFade" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0" stopColor={NIGHT} stopOpacity={0.45} />
                <Stop offset="0.28" stopColor={NIGHT} stopOpacity={0} />
                <Stop offset="0.85" stopColor={NIGHT} stopOpacity={0} />
                <Stop offset="1" stopColor={NIGHT} stopOpacity={1} />
              </LinearGradient></Defs>
              <Rect width="100%" height="100%" fill="url(#lakeFade)" />
            </Svg>
            <Pressable style={st.skyMoon} onPress={openMoon} accessibilityRole="link"
              accessibilityLabel={t('La Lune : {phase}, {percent} % éclairée. Découvrir le symbole.', { phase, percent: moon.illuminated })}>
              <MoonPhase fraction={moon.fraction} waxing={moon.waxing} size={32} />
              <View style={st.skyCopy}><Text style={st.skyText}>{phase}</Text><Text style={st.skyText}>{illumination}</Text></View>
            </Pressable>
          </View>
          <Text style={[st.heroTitle, { fontSize: 38 * unit, lineHeight: 39 * unit }]} accessibilityRole="header">
            {getLang() === 'fr' ? <>Que reste-t-il{'\n'}de ton <Text style={st.italic}>rêve</Text> ?</> : t('Que reste-t-il de ton rêve ?')}
          </Text>
          <Pressable accessibilityRole="button" disabled={!opening.ready || openingBusy}
            accessibilityState={{ busy: openingBusy, disabled: !opening.ready || openingBusy }}
            onPress={() => void startDream()} style={({ pressed }) => [st.dream, (pressed || openingBusy || !opening.ready) && st.pressed]}>
            <Text style={st.dreamLabel}>{openingBusy ? '…' : t('Raconter mon rêve à Oni')}</Text>
          </Pressable>
          {opening.error && <Notice tone="error" text={t('Le brouillon n’a pas pu être enregistré sur cet appareil.')} />}
          {openingError && <Notice tone="error" text={t('Impossible de préparer ton rêve. Réessaie.')} />}
          <View style={st.quote}>
            <Text style={st.quoteText}>{quote(t(THOUGHTS[thoughtIndex]))}</Text>
            <Text style={st.quoteName}>— {SISTERS[thoughtIndex].name}</Text>
          </View>
          <Pressable style={({ pressed }) => [st.feature, pressed && st.pressed]} accessibilityRole="link" onPress={openAstria}>
            <Image source={ASTRIA} style={{ width: 75 * unit, height: 108 * unit, borderRadius: radius.sm }} accessible={false} />
            <View style={st.featureCopy}>
              <Text style={st.cardTitle}>{t('Ma carte du Cercle')}</Text>
              <Text style={st.link}>{t('Découvrir avec Astria')}  →</Text>
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Explorer le Cercle')} style={st.more} onPress={openCircle}>
            <MaterialCommunityIcons name="chevron-down" size={28} color={GOLD} aria-hidden />
          </Pressable>
        </View>

        <View style={st.body} onLayout={({ nativeEvent }) => { exploreY.current = nativeEvent.layout.y; }}>
          <Text style={st.exploreTitle} accessibilityRole="header">{t('Explorer le Cercle')}</Text>
          <Pressable style={({ pressed }) => [st.feature, pressed && st.pressed]} accessibilityRole="link" onPress={() => router.push('/lecture-main')}>
            <Image source={TERRA} style={{ width: 94 * unit, height: 132 * unit, borderRadius: radius.sm }} accessible={false} />
            <View style={st.featureCopy}>
              <Text style={st.terraTitle}>Terra</Text>
              <Text style={st.link}>{t('Lire ma main')}  →</Text>
            </View>
          </Pressable>
          <View style={st.list}>
            <Access label={t('Les Sept Sœurs')} visual={<Image source={STARS} style={st.stars} accessible={false} />}
              expanded={showSisters} onPress={() => setShowSisters(v => !v)} />
            {showSisters && <View style={st.sisters}>
              {SISTERS.map(sister => <Pressable key={sister.slug} accessibilityRole="link"
                accessibilityLabel={t('Parler à {v0}', { v0: sister.name })}
                onPress={() => router.push({ pathname: '/conversation', params: { sister: sister.slug } })}
                style={({ pressed }) => [st.sister, pressed && st.pressed]}>
                <Image source={sister.image} style={st.avatar} accessible={false} />
                <Text style={st.sisterName}>{sister.name}</Text>
              </Pressable>)}
            </View>}
            <Access label={t('La Lune aujourd’hui')} detail={`${phase} · ${illumination}`} note={nextFull}
              visual={<MoonPhase fraction={moon.fraction} waxing={moon.waxing} size={42} />} onPress={openMoon} />
            <Access label={t('Rituels du jour')} icon="fire" expanded={showRituals} onPress={() => setShowRituals(v => !v)} />
            <View style={!showRituals && st.hidden} accessibilityElementsHidden={!showRituals}>
              <RituelDuJour refreshKey={ritualTick} summaryOnly />
            </View>
            <Access label={t('Mes émotions')} icon="water-outline" expanded={showEmotion} onPress={() => setShowEmotion(v => !v)} />
            {showEmotion && <NaiaCard folded onRecorded={() => setRitualTick(n => n + 1)} />}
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, height: 58, backgroundColor: NIGHT },
  opaque: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  brand: { flexDirection: 'row', gap: 8, minHeight: 44, alignItems: 'center', flexShrink: 1 },
  brandText: { color: colors.text, fontFamily: fonts.title, fontSize: 20 },
  demo: { color: GOLD, fontFamily: fonts.body, fontSize: 11 },
  logo: { width: 47, height: 36, borderRadius: 16 },
  menu: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', gap: 6 },
  stroke: { width: 21, height: 1.5, borderRadius: 1, backgroundColor: colors.text },
  scroll: { paddingBottom: 44 },
  hero: { width: '100%', maxWidth: 520, alignSelf: 'center', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  lake: { width: '100%', height: '100%', position: 'absolute' },
  skyMoon: { position: 'absolute', top: '33%', left: '10%', maxWidth: '51%', flexDirection: 'row', gap: 9, alignItems: 'center', minHeight: 48 },
  skyCopy: { flexShrink: 1 },
  skyText: { color: '#fff', fontSize: 12, fontFamily: fonts.bodyMedium, textShadowColor: NIGHT, textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } },
  heroTitle: { fontFamily: fonts.title, color: colors.text, paddingHorizontal: space.lg, textAlign: 'center' },
  italic: { fontFamily: fonts.titleItalic },
  dream: { minHeight: 52, width: '84%', borderRadius: 20, backgroundColor: GOLD, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 9 },
  dreamLabel: { fontFamily: fonts.bodyBold, color: NIGHT, fontSize: 18, textAlign: 'center' },
  quote: { alignItems: 'center', gap: space.xs, width: '79%', paddingVertical: space.xs },
  quoteText: { fontFamily: fonts.titleItalic, color: colors.text, textAlign: 'center', fontSize: 20, lineHeight: 23 },
  quoteName: { fontFamily: fonts.bodyMedium, color: GOLD, fontSize: 13 },
  feature: { maxWidth: '92%', flexDirection: 'row', alignItems: 'center', gap: space.md },
  featureCopy: { flexShrink: 1, gap: 4 },
  cardTitle: { color: colors.text, fontFamily: fonts.title, fontSize: 23 },
  terraTitle: { color: colors.text, fontFamily: fonts.title, fontSize: 31 },
  link: { fontFamily: fonts.bodyMedium, color: GOLD, fontSize: 15 },
  more: { minHeight: 44, width: '45%', alignItems: 'center', justifyContent: 'center' },
  exploreTitle: { color: colors.text, fontFamily: fonts.title, fontSize: 32 },
  body: { paddingHorizontal: space.lg, paddingTop: space.md, width: '100%', maxWidth: 540, alignSelf: 'center', gap: space.md },
  stars: { width: 74, height: 48 },
  motifs: { gap: space.sm, paddingHorizontal: space.md, paddingTop: space.ms },
  alka: { minHeight: 44, justifyContent: 'center' },
  list: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  access: { minHeight: 52, paddingVertical: space.ms, gap: space.ms, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  accessCopy: { flex: 1, minWidth: 0 },
  accessTitle: { fontFamily: fonts.bodyMedium, color: colors.text, fontSize: 16 },
  sistersTitle: { fontFamily: fonts.title, fontSize: 23 },
  detail: { fontFamily: fonts.bodyMedium, color: GOLD, fontSize: 14, marginTop: 2 },
  note: { fontFamily: fonts.body, color: '#c5c6e4', fontSize: 14, marginTop: 2 },
  pressed: { opacity: 0.7 },
  sisters: { paddingVertical: space.ms, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  sister: { alignItems: 'center', width: 67, minHeight: 70, gap: space.xs, paddingVertical: 3 },
  avatar: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: colors.goldDeep },
  sisterName: { color: colors.text, fontFamily: fonts.bodyMedium, fontSize: textSize.xs },
  hidden: { display: 'none' },
  discovery: { marginTop: -space.md },
});
