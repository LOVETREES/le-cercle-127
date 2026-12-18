import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Body, Card, Eyebrow, GoldButton, Notice, OutlineButton, Title } from '../../components/ui';
import { EMOTIONS, labelled, readingSections } from '../../lib/model';
import { splitContext } from '../../lib/oni-questions';
import { useSession, type OniOutcome } from '../../lib/session';
import { dailyReadingUsed } from '../../lib/oni-daily';
import { PerleCard } from '../../components/PerleCard';
import { countFreeReading, usePremiumAccess } from '../../lib/premium';
import { freeReadingsLeft } from '../../lib/premium-logic';
import { colors, fonts, radius, space, textSize } from '../../lib/theme';
import { t } from '../../i18n';

function ask(title: string, message: string, action: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Annuler', style: 'cancel', onPress: () => resolve(false) },
      { text: action, onPress: () => resolve(true) },
    ]),
  );
}

function report(title: string) {
  const body = t('Rêve : « {v0} »\n\nCe qui ne va pas dans cette lecture :\n', { v0: title });
  Linking.openURL(`mailto:contact@lecercle127.com?subject=${encodeURIComponent(t('Signaler une lecture d’Oni'))}&body=${encodeURIComponent(body)}`).catch(() => undefined);
}

export default function DreamDetail() {
  const { id, lire } = useLocalSearchParams<{ id: string; lire?: string }>();
  const { dreams, removeDream, exploreWithOni, oniEnabled, oniRequested, user, isDemo, token } = useSession();
  const premium = usePremiumAccess();
  const dream = dreams.find((d) => d.id === id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<OniOutcome | null>(null);
  const [dailyUsed, setDailyUsed] = useState(false);
  const autoAsked = useRef(false);
  useEffect(() => {
    let active = true;
    dailyReadingUsed().then((u) => active && setDailyUsed(u), () => undefined);
    return () => { active = false; };
  }, [outcome]);
  const canAsk = !!dream && oniEnabled && !!user && !isDemo && !dream.pending && !dream.oniReading && !oniRequested.includes(dream.id);

  async function explore() {
    if (!dream) return;
    // Sans abonnement, Oni offre quelques lectures pour découvrir, puis propose le Cercle Premium.
    if (!premium.can('oni')) {
      router.push({ pathname: '/premium', params: { depuis: 'oni' } });
      return;
    }
    // Consentement explicite à chaque envoi au service d'IA (politique de confidentialité).
    const ok = await ask(
      t('Demander une lecture à Oni ?'),
      t('La demande passe par Make, qui reçoit ton identifiant de rêve et ton jeton de session pour retrouver le récit. Le titre, le récit et son contexte sont ensuite traités par OpenAI pour préparer une lecture. Ta lecture du jour s’affiche tout de suite et une personne du Cercle la relit ensuite ; les suivantes sont relues avant de te parvenir. Les données de l’API OpenAI ne servent pas à entraîner les modèles par défaut ; des journaux techniques peuvent être conservés selon les réglages du prestataire. Aucun enregistrement audio n’est envoyé. Acceptes-tu cet envoi pour ce rêve ?'),
      t('Envoyer à Oni'),
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const result = await exploreWithOni(dream.id, ok);
      setOutcome(result);
      if (premium.enabled && !premium.premium && result.status === 'lue') {
        await countFreeReading();
        await premium.refreshUsed();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Oni n’a pas pu répondre pour le moment.'));
    } finally {
      setBusy(false);
    }
  }

  // Venu du formulaire (« Qu'en dit Oni ? ») : l'accord est demandé tout de suite, une seule fois.
  useEffect(() => {
    if (lire === '1' && canAsk && !autoAsked.current && !outcome) {
      autoAsked.current = true;
      void explore();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lire, canAsk]);

  if (!dream) {
    return (
      <View style={st.empty}>
        <Body muted>{t('Ce rêve n’est plus dans ton Grimoire.')}</Body>
      </View>
    );
  }

  const emotionRaw = EMOTIONS.find((e) => e.value === dream.emotion)?.label;
  const emotion = emotionRaw ? t(emotionRaw) : undefined;


  return (
    <ScrollView style={{ backgroundColor: colors.night }} contentContainerStyle={st.content}>
      <View style={{ gap: space.sm }}>
        {isDemo && <Notice text={t('Démonstration locale : les rêves et lectures présentés sont des exemples fictifs. Aucun envoi à l’IA.')} />}
        <Eyebrow>
          {dream.dreamDate}
          {emotion ? ` · ${emotion}` : ''}
          {dream.intensity ? t(' · intensité {v0}/5', { v0: dream.intensity }) : ''}
        </Eyebrow>
        <Title>{dream.title}</Title>
        {dream.pending && <Notice text={t('Ce rêve est gardé sur cet appareil. Il sera ajouté à ton Grimoire en ligne dès que tu seras connecté·e.')} />}
      </View>

      <Text style={st.story} selectable>
        {splitContext(dream.story).story}
      </Text>

      {splitContext(dream.story).context ? (
        <Card>
          <Eyebrow>{t('Tes précisions pour Oni')}</Eyebrow>
          <Text style={st.symbols} selectable>{splitContext(dream.story).context?.split('\n').slice(1).join('\n')}</Text>
        </Card>
      ) : null}

      {dream.symbols && dream.symbols.length > 0 && (
        <Card>
          <Eyebrow>{t('Symboles repérés')}</Eyebrow>
          <Text style={st.symbols}>{dream.symbols.join(' · ')}</Text>
        </Card>
      )}

      {dream.oniReading ? (
        <Card>
          <Eyebrow>{t('Ce qu’Oni y voit')}</Eyebrow>
          {readingSections(dream.oniReading, dream.title).map((sec, i) =>
            sec.heading === 'Le rêve' ? null : <ReadingSection key={i} heading={sec.heading} lines={sec.lines} />,
          )}
          <Body muted style={{ fontSize: 12 }}>
            {t('Des pistes, pas des vérités : tu gardes la main sur le sens. Réponse préparée avec l’aide d’une intelligence artificielle.')}
          </Body>
          <Pressable onPress={() => report(dream.title)} accessibilityRole="link">
            <Text style={st.report}>{t('Signaler cette lecture ou demander une relecture')}</Text>
          </Pressable>
        </Card>
      ) : outcome?.status === 'lue' ? (
        <Card>
          <Eyebrow>{t('Lecture du jour d’Oni')}</Eyebrow>
          <View style={st.oni}>
            {outcome.reading.split(/\n+/).map((p, i) => (
              <Text key={i} style={st.reading} selectable>{p}</Text>
            ))}
          </View>
          {outcome.questions.length > 0 && <ReadingSection heading="Ce que le rêve laisse ouvert" lines={outcome.questions} />}
          {outcome.closing ? <Text style={st.closing}>{outcome.closing}</Text> : null}
          <Body muted style={{ fontSize: 12 }}>
            {t('Lecture immédiate, préparée avec l’aide d’une intelligence artificielle : une personne du Cercle la relit ensuite. Des pistes, pas des vérités : tu gardes la main sur le sens.')}
          </Body>
          {!outcome.saved && <Body muted style={{ fontSize: 12 }}>{t('Elle sera aussi rangée dans ton Grimoire dès que possible.')}</Body>}
          <Pressable onPress={() => report(dream.title)} accessibilityRole="link">
            <Text style={st.report}>{t('Signaler cette lecture ou demander une relecture')}</Text>
          </Pressable>
        </Card>
      ) : outcome?.status === 'accompagnement' ? (
        <Card>
          <Eyebrow>{t('Oni est là')}</Eyebrow>
          {outcome.reading.split(/\n+/).map((p, i) => (
            <Text key={i} style={st.readingLine} selectable>{p}</Text>
          ))}
          <GoldButton label={t('Appeler le 3114')} onPress={() => Linking.openURL('tel:3114').catch(() => undefined)} />
          <Body muted style={{ fontSize: 12 }}>
            {t('Le 3114 est le numéro national de prévention du suicide : gratuit, 24 h/24. En cas de danger immédiat, appelle le 112. Une personne du Cercle lira aussi ton rêve.')}
          </Body>
        </Card>
      ) : user && !dream.pending && oniRequested.includes(dream.id) ? (
        <Card>
          <Eyebrow>{t('Lecture en préparation')}</Eyebrow>
          {outcome && 'afterDaily' in outcome && outcome.afterDaily ? (
            <Body muted>{t('Ta lecture du jour a déjà été utilisée aujourd’hui.')}</Body>
          ) : null}
          <Body muted>
            {t('Oni lit ton rêve. Sa lecture est relue par une personne du Cercle avant d’arriver ici et dans l’onglet Lectures, en général sous 48 heures. Tire l’écran du Grimoire vers le bas pour actualiser.')}
          </Body>
        </Card>
      ) : oniEnabled && user && !dream.pending ? (
        <Card>
          <Eyebrow>{dailyUsed ? 'Oni' : t('Lecture du jour d’Oni')}</Eyebrow>
          <Body muted>
            {dailyUsed
              ? t('Ta lecture du jour est utilisée. Oni peut quand même lire ce rêve : sa lecture sera relue par une personne avant de te parvenir, en général sous 48 heures. Une nouvelle lecture immédiate t’attend demain.')
              : t('Une fois par jour, Oni te répond tout de suite, en une trentaine de secondes : des hypothèses et des questions, sans te dire quoi penser. Une personne du Cercle relit ensuite sa lecture.')}
          </Body>
          <GoldButton label={dailyUsed ? t('Demander une lecture relue') : t('Qu’en dit Oni ? Lecture immédiate')} onPress={explore} loading={busy} />
          {premium.enabled && !premium.premium ? (
            <Body muted style={{ fontSize: 12 }}>
              {freeReadingsLeft(premium.used) > 0
                ? t('Lectures offertes restantes : {n} sur 3. Ensuite, Oni fait partie du Cercle Premium.', { n: freeReadingsLeft(premium.used) })
                : t('Tes lectures offertes sont utilisées : Oni fait partie du Cercle Premium.')}
            </Body>
          ) : null}
          {busy && !dailyUsed ? <Body muted style={{ fontSize: 12 }}>{t('Oni lit ton rêve…')}</Body> : null}
        </Card>
      ) : !dream.pending ? (
        <Card>
          <Eyebrow>{t('Lecture d’Oni')}</Eyebrow>
          <Body muted>
            {user
              ? isDemo ? t('La démonstration présente une lecture d’exemple dans le premier rêve.') : t('Les nouvelles demandes de lecture sont actuellement indisponibles. Tes rêves restent consultables.')
              : t('Connecte-toi pour qu’Oni puisse lire ce rêve.')}
          </Body>
        </Card>
      ) : null}

      {error && <Notice tone="error" text={error} />}

      {user && token && !isDemo && !dream.pending && !dream.id.startsWith('draft-') ? (
        <PerleCard dreamId={dream.id} userId={String(user.id)} token={token} />
      ) : null}

      <OutlineButton
        danger
        label={t('Supprimer ce rêve')}
        onPress={async () => {
          const ok = await ask(t('Supprimer ce rêve ?'), t('Il sera effacé définitivement de ton Grimoire.'), 'Supprimer');
          if (!ok) return;
          try {
            await removeDream(dream.id);
            router.back();
          } catch (e) {
            setError(e instanceof Error ? e.message : t('Suppression impossible.'));
          }
        }}
      />
    </ScrollView>
  );
}

/** Une section de la lecture d'Oni, mise en forme selon sa nature. */
function ReadingSection({ heading, lines }: { heading?: string; lines: string[] }) {
  const body = (() => {
    switch (heading) {
      case 'Le climat':
      case 'Les symboles centraux': {
        const symbol = heading === 'Les symboles centraux';
        return lines.map((line, j) => {
          const kv = labelled(line);
          if (!kv) return <Text key={j} style={st.readingLine} selectable>{line}</Text>;
          return (
            <View key={j} style={symbol ? st.symbol : st.climate}>
              <Text style={symbol ? st.symbolName : st.climateLabel}>{symbol ? kv.label : kv.label.toUpperCase()}</Text>
              <Text style={st.readingLine} selectable>{kv.value}</Text>
            </View>
          );
        });
      }
      case 'Ce qui se joue':
        return lines.map((line, j) => (
          <View key={j} style={st.bullet}>
            <View style={st.dot} />
            <Text style={[st.readingLine, { flex: 1 }]} selectable>{line}</Text>
          </View>
        ));
      case 'La lecture d’Oni':
        return (
          <View style={st.oni}>
            {lines.map((line, j) => <Text key={j} style={st.reading} selectable>{line}</Text>)}
          </View>
        );
      case 'Ce que le rêve laisse ouvert':
        return lines.map((line, j) => (
          <View key={j} style={st.question}>
            <Text style={st.questionText} selectable>{line}</Text>
          </View>
        ));
      default:
        return lines.map((line, j) => <Text key={j} style={st.readingLine} selectable>{line}</Text>);
    }
  })();
  return (
    <View style={st.section}>
      {heading ? (
        <View style={st.headingRow}>
          <Text style={st.readingHeading}>{t(heading)}</Text>
          <View style={st.rule} />
        </View>
      ) : null}
      {body}
    </View>
  );
}

const st = StyleSheet.create({
  content: { padding: space.md, gap: space.lg, paddingBottom: 60 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.night, padding: space.lg },
  story: { fontFamily: fonts.body, fontSize: 16, lineHeight: 26, color: colors.text },
  symbols: { fontFamily: fonts.title, fontSize: textSize.lg, lineHeight: 26, color: colors.gold },
  reading: { fontFamily: fonts.titleItalic, fontSize: 19, lineHeight: 27, color: colors.text },
  readingHeading: { fontFamily: fonts.bodyBold, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', color: colors.gold },
  section: { gap: space.sm, marginTop: space.xs },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.gold, opacity: 0.35 },
  climate: { gap: 2 },
  climateLabel: { fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 1.5, color: colors.muted },
  symbol: { gap: 2, paddingLeft: space.sm, borderLeftWidth: 1, borderLeftColor: colors.border },
  symbolName: { fontFamily: fonts.title, fontSize: 19, lineHeight: 24, color: colors.gold },
  bullet: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.gold, marginTop: 9 },
  oni: { gap: space.sm, paddingLeft: space.md, borderLeftWidth: 2, borderLeftColor: colors.gold },
  question: { padding: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.night },
  questionText: { fontFamily: fonts.titleItalic, fontSize: 18, lineHeight: 24, color: colors.text },
  closing: { fontFamily: fonts.titleItalic, fontSize: 17, lineHeight: 24, color: colors.gold },
  report: { fontFamily: fonts.bodyBold, fontSize: textSize.sm, color: colors.gold, paddingVertical: space.xs },
  readingLine: { fontFamily: fonts.body, fontSize: textSize.md, lineHeight: 22, color: colors.text },
});
