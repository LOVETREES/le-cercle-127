import { router } from 'expo-router';
import { useContext, useEffect, useRef } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { AccessContext } from '../lib/use-store-access';
import { track } from '../lib/analytics';
import { colors, fonts, radius, space } from '../lib/theme';

export default function Acces() {
  const access = useContext(AccessContext);
  const seen = useRef(false);
  const viewState = access?.state;
  useEffect(() => {
    if (seen.current || !viewState || viewState === 'checking') return;
    seen.current = true;
    void track('paywall.viewed', { reason: viewState === 'expired' ? 'trial_expired' : viewState === 'eligible' ? 'first_launch' : 'unknown' });
  }, [viewState]);
  if (!access || access.state === 'checking') {
    return <View style={[st.screen, st.center]}><ActivityIndicator color={colors.gold} /></View>;
  }
  const { state, price, free, busy, message, run } = access;
  const expired = state === 'expired';
  const canStart = state === 'eligible' && free && price;
  const canBuy = expired && price;
  const label = canStart ? t('Commencer mes 3 jours gratuits') :
    canBuy ? t('Acheter une fois · {price}', { price }) : t('Réessayer');
  const notice = message === 'pending' ? t('En attente de l’autorisation d’Apple.') :
    message === 'empty' ? t('Aucun accès actif à restaurer avec ce compte Apple.') :
    message === 'unavailable' ? t('L’essai est momentanément indisponible.') :
    state === 'unknown' ? t('Impossible de vérifier tes achats. Vérifie ta connexion et réessaie.') : null;

  return (
    <SafeAreaView style={st.screen}>
      <ScrollView contentContainerStyle={st.content}>
        <Image source={require('../../assets/images/header-logo.png')} style={st.logo} accessible={false} />
        <Text style={st.brand}>Le Cercle 127</Text>
        <Text style={st.title} accessibilityRole="header">{expired ? t('Ton essai est terminé') :
          state === 'eligible' ? t('3 jours gratuits') : t('Ton accès au Cercle')}</Text>
        {state === 'eligible' && <Text style={st.body}>{t('Explore les Sept Sœurs, le Grimoire et l’Oracle pendant 72 heures à partir de ta confirmation dans l’App Store.')}</Text>}
        {price && (canStart || canBuy) ? (
          <View style={st.panel}>
            <Text style={st.emphasis}>{t('Accès complet · {price}', { price })}</Text>
            <Text style={st.body}>{t('Achat unique, sans abonnement ni prélèvement automatique.')}</Text>
            <Text style={st.body}>{t('Après l’essai, l’accès au journal, aux lectures et aux outils du Cercle nécessite cet achat. Tes données sont conservées.')}</Text>
          </View>
        ) : null}
        {notice && <Text accessibilityRole="alert" style={st.body}>{notice}</Text>}
        <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel={label}
          onPress={() => void run(canStart ? 'trial' : canBuy ? 'full' : 'check', price)}
          style={({ pressed }) => [st.button, (pressed || busy) && st.dim]}>
          {busy ? <ActivityIndicator color={colors.night} /> : <Text style={st.buttonLabel}>{label}</Text>}
        </Pressable>
        <Pressable disabled={busy} accessibilityRole="button" style={st.link} onPress={() => void run('restore')}>
          <Text style={st.action}>{t('Restaurer mes achats')}</Text>
        </Pressable>
        <Text style={st.note}>{t('Si tu as déjà acheté l’app, ton accès reste inclus.')}</Text>
        <View style={st.links}>
          <Pressable style={st.link} accessibilityRole="link" onPress={() => router.push('/compte')}><Text style={st.action}>{t('Mon compte')}</Text></Pressable>
          <Pressable style={st.link} accessibilityRole="link" onPress={() => router.push('/confidentialite')}><Text style={st.action}>{t('Confidentialité')}</Text></Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  center: { justifyContent: 'center' },
  content: { flexGrow: 1, maxWidth: 520, width: '100%', alignSelf: 'center', alignItems: 'center', justifyContent: 'center', padding: space.lg, gap: space.ms },
  logo: { width: 64, height: 64, borderRadius: 32 },
  brand: { fontFamily: fonts.title, color: colors.goldSoft, fontSize: 24 },
  title: { fontFamily: fonts.title, color: colors.text, fontSize: 36, textAlign: 'center' },
  body: { fontFamily: fonts.body, color: colors.text, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  panel: { padding: space.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.md, gap: space.sm, marginVertical: space.sm, width: '100%' },
  emphasis: { fontFamily: fonts.bodyBold, color: colors.goldSoft, fontSize: 18, textAlign: 'center' },
  button: { backgroundColor: colors.goldSoft, minHeight: 52, justifyContent: 'center', width: '100%', padding: space.ms, borderRadius: radius.pill },
  buttonLabel: { color: colors.onGold, textAlign: 'center', fontFamily: fonts.bodyBold, fontSize: 16 },
  dim: { opacity: 0.6 },
  note: { color: colors.muted, fontFamily: fonts.body, fontSize: 13, textAlign: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md },
  link: { minHeight: 44, justifyContent: 'center' },
  action: { fontFamily: fonts.bodyMedium, color: colors.goldSoft, fontSize: 15 },
});
