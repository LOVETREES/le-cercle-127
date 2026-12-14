import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { AppState, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NaiaCard } from '../../components/HomeSisters';
import { MoonPhase } from '../../components/MoonPhase';
import { RituelDuJour } from '../../components/RituelDuJour';
import { AppHeader, GoldButton, Notice, SiteFooter } from '../../components/ui';
import { quote, t } from '../../i18n';
import { SISTERS } from '../../lib/content';
import { appendTranscript } from '../../lib/dictation';
import { addPresence, greetingKey } from '../../lib/insights';
import { draftKey } from '../../lib/local-draft';
import { moonAt } from '../../lib/moon';
import { palmOwnerFor } from '../../lib/palm';
import { useSession } from '../../lib/session';
import { KEYS, local } from '../../lib/storage';
import { colors, fonts, radius, space, textSize } from '../../lib/theme';
import { useLocalDraft } from '../../lib/use-local-draft';

type Icon = ComponentProps<typeof MaterialCommunityIcons>['name'];
const LOGO = require('../../../assets/images/c127-accueil-logo.jpg');
const TERRA = require('../../../assets/images/c127-accueil-terra.webp');
const PORTAL = require('../../../assets/images/c127-accueil-portail.webp');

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
const localDay = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);

function Access({ icon, label, onPress, expanded, visual, detail }: {
  icon?: Icon; label: string; onPress: () => void; expanded?: boolean; visual?: ReactNode; detail?: string;
}) {
  const collapsible = expanded !== undefined;
  return (
    <Pressable onPress={onPress} accessibilityRole={collapsible ? 'button' : 'link'}
      accessibilityLabel={detail ? `${label} : ${detail}` : label}
      accessibilityState={collapsible ? { expanded } : undefined}
      aria-expanded={expanded}
      style={({ pressed }) => [st.access, pressed && st.pressed]}>
      {visual || <MaterialCommunityIcons name={icon} size={26} color={colors.gold} aria-hidden />}
      <View style={st.accessCopy}>
        <Text style={st.accessTitle}>{label}</Text>
        {detail && <Text style={st.detail}>{detail}</Text>}
      </View>
      <MaterialCommunityIcons name={collapsible ? (expanded ? 'chevron-up' : 'chevron-down') : 'chevron-right'} size={21} color={colors.gold} aria-hidden />
    </Pressable>
  );
}

export default function Home() {
  const { user, isDemo } = useSession();
  const { width } = useWindowDimensions();
  const terraWidth = Math.min((Math.min(width, 640) - 2 * space.lg) * 0.42, 190);
  const firstName = user?.name?.split(/\s+/)[0];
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
  const thoughtIndex = localDay(now) % THOUGHTS.length;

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
      <AppHeader logo={LOGO} />
      <ScrollView contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled">
        <View style={st.hero}>
          <Image source={PORTAL} style={[st.portal, { height: Math.min(width * 0.79, 400) }]} resizeMode="cover" accessible={false} importantForAccessibility="no" />
          <View style={st.heroCopy}>
            <Text style={st.greeting}>{t(greetingKey(now))}{firstName ? `, ${firstName}` : ''}</Text>
            <Text style={st.heroTitle} accessibilityRole="header">{t('Que reste-t-il de ton rêve ?')}</Text>
            <GoldButton label={t('Raconter mon rêve')} disabled={!opening.ready} loading={openingBusy} onPress={() => void startDream()} />
            {opening.error && <Notice tone="error" text={t('Le brouillon n’a pas pu être enregistré sur cet appareil.')} />}
            {openingError && <Notice tone="error" text={t('Impossible de préparer ton rêve. Réessaie.')} />}
          </View>
        </View>

        <View style={st.body}>
          <View style={st.quote}>
            <Text style={st.quoteText}>{quote(t(THOUGHTS[thoughtIndex]))}</Text>
            <Text style={st.quoteName}>{SISTERS[thoughtIndex].name}</Text>
          </View>
          <View style={st.list}>
            <Access label={t('Mon Grimoire')} icon="book-open-page-variant-outline" onPress={() => router.navigate('/grimoire')} />
            <Access label={t('Les Sept Sœurs')} icon="star-four-points-outline" expanded={showSisters} onPress={() => setShowSisters(v => !v)} />
            {showSisters && <View style={st.sisters}>
              {SISTERS.map(sister => <Pressable key={sister.slug} accessibilityRole="link"
                accessibilityLabel={t('Parler à {v0}', { v0: sister.name })}
                onPress={() => router.push({ pathname: '/conversation', params: { sister: sister.slug } })}
                style={({ pressed }) => [st.sister, pressed && st.pressed]}>
                <Image source={sister.image} style={st.avatar} accessible={false} />
                <Text style={st.sisterName}>{sister.name}</Text>
              </Pressable>)}
            </View>}
          </View>

          <View style={st.terra}>
            <Image source={TERRA} style={[st.terraImage, { width: terraWidth, height: terraWidth * 1.5 }]} resizeMode="contain" accessible={false} />
            <View style={st.terraCopy}>
              <Text style={st.terraTitle} accessibilityRole="header">Terra</Text>
              <GoldButton label={t('Lire ma main')} variant="ghost" size="sm" onPress={() => router.push('/lecture-main')} />
            </View>
          </View>

          <View style={st.list}>
            <Access label={t('La Lune aujourd’hui')} detail={t(moon.label)}
              visual={<MoonPhase fraction={moon.fraction} waxing={moon.waxing} size={32} />}
              onPress={() => router.navigate({ pathname: '/symboles', params: { recherche: 'lune' } })} />
            <Access label={t('Rituels du jour')} icon="fire" expanded={showRituals} onPress={() => setShowRituals(v => !v)} />
            <View style={!showRituals && st.hidden} accessibilityElementsHidden={!showRituals}>
              <RituelDuJour refreshKey={ritualTick} summaryOnly />
            </View>
            <Access label={t('Mes émotions')} icon="water-outline" expanded={showEmotion} onPress={() => setShowEmotion(v => !v)} />
            {showEmotion && <NaiaCard folded onRecorded={() => setRitualTick(n => n + 1)} />}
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
  screen: { flex: 1, backgroundColor: colors.night },
  scroll: { paddingBottom: 44 },
  hero: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  portal: { width: '100%' },
  heroCopy: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.sm },
  greeting: { fontFamily: fonts.titleItalic, color: colors.goldSoft, fontSize: 24, lineHeight: 28 },
  heroTitle: { fontFamily: fonts.title, color: colors.text, fontSize: 31, lineHeight: 35, paddingBottom: space.sm },
  body: { paddingHorizontal: space.lg, width: '100%', maxWidth: 640, alignSelf: 'center', gap: space.md },
  quote: { alignItems: 'center', gap: space.xs, paddingVertical: space.md },
  quoteText: { fontFamily: fonts.titleItalic, color: colors.goldSoft, textAlign: 'center', fontSize: 21, lineHeight: 26 },
  quoteName: { fontFamily: fonts.bodyMedium, color: colors.muted, fontSize: textSize.sm },
  list: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  access: { minHeight: 52, paddingVertical: space.ms, gap: space.ms, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  accessCopy: { flex: 1, minWidth: 0 },
  accessTitle: { fontFamily: fonts.title, color: colors.text, fontSize: 23, lineHeight: 27 },
  detail: { fontFamily: fonts.body, color: colors.muted, fontSize: textSize.sm, marginTop: 2 },
  pressed: { opacity: 0.7 },
  sisters: { paddingVertical: space.ms, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  sister: { alignItems: 'center', width: 67, minHeight: 70, gap: space.xs, paddingVertical: 3 },
  avatar: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: colors.goldDeep },
  sisterName: { color: colors.text, fontFamily: fonts.bodyMedium, fontSize: textSize.xs },
  terra: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  terraImage: { borderRadius: radius.sm },
  terraCopy: { flex: 1, gap: space.ms },
  terraTitle: { color: colors.goldSoft, fontFamily: fonts.title, fontSize: 38, lineHeight: 42 },
  hidden: { display: 'none' },
  discovery: { marginTop: -space.md },
});
