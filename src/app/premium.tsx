// Cercle Premium : les deux formules d'abonnement (l'annuelle mise en avant).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '../i18n';
import { track } from '../lib/analytics';
import { usePremiumAccess, type Offer } from '../lib/premium';
import { annualSaving, freeReadingsLeft, PREMIUM_PRODUCTS } from '../lib/premium-logic';
import { colors, fonts, radius, space } from '../lib/theme';

const EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const CGU = 'https://lecercle127.com/conditions-generales-de-vente/';
const REASONS = ['oni', 'terra', 'soeurs', 'grimoire', 'menu'] as const;
type Reason = (typeof REASONS)[number];

const BENEFITS = [
  'Oni lit tes rêves chaque jour, tout de suite',
  'Terra lit ta main et suit tes lignes dans le temps',
  'Les Sept Sœurs te répondent',
  'Ton journal et ton Grimoire sur tous tes appareils',
];

export default function Premium() {
  const p = usePremiumAccess();
  const { depuis } = useLocalSearchParams<{ depuis?: string }>();
  const reason: Reason = REASONS.includes(depuis as Reason) ? (depuis as Reason) : 'menu';
  const [chosen, setChosen] = useState<string>(PREMIUM_PRODUCTS.annual);
  const seen = useRef(false);
  const { loadPlans } = p;

  useEffect(() => { void loadPlans(); }, [loadPlans]);
  useEffect(() => {
    if (seen.current) return;
    seen.current = true;
    void track('paywall.viewed', { reason });
  }, [reason]);
  // Abonnement confirmé : on revient là où la personne était.
  useEffect(() => {
    if (p.premium && p.message === 'thanks') {
      const timer = setTimeout(() => { if (router.canGoBack()) router.back(); }, 1200);
      return () => clearTimeout(timer);
    }
  }, [p.premium, p.message]);

  const saving = useMemo(() => {
    const m = p.offers.find((o) => o.id === PREMIUM_PRODUCTS.monthly)?.pkg.product.price;
    const a = p.offers.find((o) => o.id === PREMIUM_PRODUCTS.annual)?.pkg.product.price;
    return annualSaving(m, a);
  }, [p.offers]);

  const offer = p.offers.find((o) => o.id === chosen) ?? p.offers[0];
  const label = !offer ? t('Réessayer') : offer.trialDays > 0
    ? t('Commencer mes {n} jours gratuits', { n: offer.trialDays })
    : t('M’abonner · {price}', { price: offer.price });
  const notice = p.message === 'pending' ? t('Paiement en attente de confirmation par la boutique.') :
    p.message === 'empty' ? t('Aucun abonnement actif à restaurer avec ce compte.') :
    p.message === 'failed' ? t('L’opération n’a pas abouti. Tu n’as pas été débité·e.') :
    p.message === 'unavailable' ? t('Les abonnements sont momentanément indisponibles. Vérifie ta connexion et réessaie.') :
    p.message === 'thanks' ? t('Bienvenue dans le Cercle Premium.') : null;
  const intro = reason === 'oni' ? t('Tes {n} lectures offertes ont été utilisées.', { n: 3 }) :
    reason === 'terra' ? t('La lecture de la main fait partie du Cercle Premium.') :
    reason === 'soeurs' ? t('Parler aux Sœurs fait partie du Cercle Premium.') :
    reason === 'grimoire' ? t('Le livre complet de ton Grimoire fait partie du Cercle Premium.') : null;
  const store = Platform.OS === 'ios' ? t('ton compte Apple') : t('Google Play');

  return (
    <SafeAreaView style={st.screen}>
      <ScrollView contentContainerStyle={st.content}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={st.close} accessibilityRole="button" accessibilityLabel={t('Fermer')}>
          <Text style={st.closeText}>✕</Text>
        </Pressable>
        <Image source={require('../../assets/images/header-logo.png')} style={st.logo} accessible={false} />
        <Text style={st.title} accessibilityRole="header">{t('Cercle Premium')}</Text>
        {intro ? <Text style={st.intro}>{intro}</Text> : null}

        <View style={st.benefits}>
          {BENEFITS.map((b) => (
            <View key={b} style={st.benefit}>
              <Text style={st.star}>✦</Text>
              <Text style={st.benefitText}>{t(b)}</Text>
            </View>
          ))}
        </View>

        {p.offers.length === 0 && !p.message ? <ActivityIndicator color={colors.gold} style={{ marginVertical: space.lg }} /> : null}
        <View style={st.plans} accessibilityRole="radiogroup">
          {p.offers.map((o: Offer) => {
            const on = o.id === (offer?.id ?? '');
            const annual = o.id === PREMIUM_PRODUCTS.annual;
            return (
              <Pressable key={o.id} onPress={() => setChosen(o.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                style={[st.plan, on && st.planOn]}>
                {annual && saving > 0 ? <Text style={st.badge}>{t('−{n} %', { n: saving })}</Text> : null}
                <View style={[st.radio, on && st.radioOn]}>{on ? <View style={st.radioDot} /> : null}</View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={st.planName}>{annual ? t('Annuel') : t('Mensuel')}</Text>
                  {o.trialDays > 0 ? <Text style={st.planTrial}>{t('{n} jours gratuits, puis', { n: o.trialDays })}</Text> : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={st.planPrice}>{o.price}</Text>
                  <Text style={st.planPer}>{annual ? t('par an') : t('par mois')}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {notice ? <Text accessibilityRole="alert" style={st.notice}>{notice}</Text> : null}
        <Pressable disabled={p.busy} accessibilityRole="button" accessibilityLabel={label}
          onPress={() => (offer ? void p.buy(offer) : void p.loadPlans())}
          style={({ pressed }) => [st.button, (pressed || p.busy) && st.dim]}>
          {p.busy ? <ActivityIndicator color={colors.night} /> : <Text style={st.buttonLabel}>{label}</Text>}
        </Pressable>

        <Text style={st.legal}>
          {offer
            ? t('Renouvellement automatique au prix indiqué, sauf résiliation au moins 24 heures avant la fin de la période. Résiliable à tout moment dans les réglages de {store}.', { store })
            : ''}
        </Text>
        {reason !== 'oni' && freeReadingsLeft(p.used) > 0 && !p.premium ? (
          <Text style={st.note}>{t('Sans abonnement : ton journal reste libre et il te reste {n} lecture(s) offerte(s) d’Oni.', { n: freeReadingsLeft(p.used) })}</Text>
        ) : null}

        <View style={st.links}>
          <Pressable disabled={p.busy} style={st.link} accessibilityRole="button" onPress={() => void p.restore()}>
            <Text style={st.action}>{t('Restaurer')}</Text>
          </Pressable>
          <Pressable style={st.link} accessibilityRole="link" onPress={() => Linking.openURL(Platform.OS === 'ios' ? EULA : CGU).catch(() => undefined)}>
            <Text style={st.action}>{t('Conditions')}</Text>
          </Pressable>
          <Pressable style={st.link} accessibilityRole="link" onPress={() => router.push('/confidentialite')}>
            <Text style={st.action}>{t('Confidentialité')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  content: { flexGrow: 1, maxWidth: 520, width: '100%', alignSelf: 'center', alignItems: 'center', padding: space.lg, gap: space.md },
  close: { alignSelf: 'flex-end', minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: colors.muted, fontSize: 20 },
  logo: { width: 64, height: 64, borderRadius: 32 },
  title: { fontFamily: fonts.title, color: colors.text, fontSize: 34, textAlign: 'center' },
  intro: { fontFamily: fonts.body, color: colors.goldSoft, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  benefits: { alignSelf: 'stretch', gap: space.sm, marginVertical: space.xs },
  benefit: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  star: { color: colors.gold, fontSize: 14, lineHeight: 22 },
  benefitText: { flex: 1, fontFamily: fonts.body, color: colors.text, fontSize: 15, lineHeight: 22 },
  plans: { alignSelf: 'stretch', gap: space.sm },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  planOn: { borderColor: colors.gold, borderWidth: 2, backgroundColor: colors.surfaceRaised },
  badge: { position: 'absolute', top: -11, right: space.md, backgroundColor: colors.gold, color: colors.onGold, fontFamily: fonts.bodyBold, fontSize: 12, paddingHorizontal: 10, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.gold },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.gold },
  planName: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 17 },
  planTrial: { fontFamily: fonts.body, color: colors.goldSoft, fontSize: 13 },
  planPrice: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 17 },
  planPer: { fontFamily: fonts.body, color: colors.muted, fontSize: 12 },
  notice: { fontFamily: fonts.body, color: colors.text, fontSize: 14, textAlign: 'center' },
  button: { backgroundColor: colors.goldSoft, minHeight: 54, justifyContent: 'center', alignSelf: 'stretch', padding: space.ms, borderRadius: radius.pill },
  buttonLabel: { color: colors.onGold, textAlign: 'center', fontFamily: fonts.bodyBold, fontSize: 16 },
  dim: { opacity: 0.6 },
  legal: { color: colors.muted, fontFamily: fonts.body, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  note: { color: colors.muted, fontFamily: fonts.body, fontSize: 13, textAlign: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md },
  link: { minHeight: 44, justifyContent: 'center' },
  action: { fontFamily: fonts.bodyMedium, color: colors.goldSoft, fontSize: 14 },
});
