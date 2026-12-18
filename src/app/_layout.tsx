import { CormorantGaramond_500Medium, CormorantGaramond_500Medium_Italic } from '@expo-google-fonts/cormorant-garamond';
import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold } from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { installCrashGuard } from '../lib/crash';
import { I18nProvider, useLanguage } from '../i18n/provider';
import { SessionProvider, useSession } from '../lib/session';
import { colors, fonts, radius, space, textSize } from '../lib/theme';
import { AccessContext, useStoreAccess } from '../lib/use-store-access';
import { PremiumContext, usePremium } from '../lib/premium';
import { wasWelcomed } from '../lib/welcome';
import { setAnalyticsContext, trackDailyOpen } from '../lib/analytics';
import { accessLabel } from '../lib/analytics-logic';
import { t } from '../i18n';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
installCrashGuard();

// Une erreur d'affichage montre cet écran au lieu de fermer l'application.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.night, alignItems: 'center', justifyContent: 'center', padding: space.lg, gap: space.md }}>
      <Text style={{ color: colors.gold, fontSize: 40 }}>☾</Text>
      <Text style={{ color: colors.text, fontSize: textSize.lg, textAlign: 'center' }}>{t('Une erreur est survenue.')}</Text>
      <Text selectable style={{ color: colors.muted, fontSize: textSize.sm, textAlign: 'center' }}>
        {error.message}
      </Text>
      <Pressable
        onPress={retry}
        accessibilityRole="button"
        style={{ backgroundColor: colors.goldSoft, borderRadius: radius.pill, paddingHorizontal: 28, paddingVertical: 14 }}
      >
        <Text style={{ color: colors.onGold, fontSize: 16 }}>{t('Réessayer')}</Text>
      </Pressable>
    </View>
  );
}

function Root() {
  const { ready, user } = useSession();
  const access = useStoreAccess();
  // Avec les abonnements, le journal reste libre : plus de barrière à l'entrée, l'abonnement ouvre Oni, Terra et les Sœurs.
  const legacy = access.state === 'owned' ? 'owned' : access.state === 'active' ? 'active' : 'none';
  const premium = usePremium(user ? String(user.id) : null, legacy);
  const unlocked = premium.enabled || access.unlocked;
  const [fontsLoaded, fontError] = useFonts({
    CormorantGaramond_500Medium,
    CormorantGaramond_500Medium_Italic,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
  });
  const loaded = ready && (fontsLoaded || Boolean(fontError));

  // Premier lancement : savoir avant d’afficher quoi que ce soit si Oni doit se présenter,
  // pour ne jamais laisser l’accueil apparaître une fraction de seconde avant la rencontre.
  const [welcomed, setWelcomed] = useState<boolean | null>(null);
  useEffect(() => {
    wasWelcomed().then(setWelcomed, () => setWelcomed(true));
  }, []);
  const meetOni = loaded && unlocked && welcomed === false;
  const presented = useRef(false);

  useEffect(() => {
    if (loaded && !meetOni) SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded, meetOni]);

  // Un toucher sur le rappel du matin ouvre directement l'écran « Rêve ».
  useEffect(() => {
    if (Platform.OS === 'web' || !unlocked) return;
    const sub = Notifications.addNotificationResponseReceivedListener(() => {
      void trackDailyOpen('morning_reminder');
      router.navigate('/reve');
    });
    return () => sub.remove();
  }, [unlocked]);

  // Mesure anonyme : contexte (accès, langue) et une ouverture par jour au plus.
  const { lang } = useLanguage();
  useEffect(() => {
    setAnalyticsContext({ access_state: accessLabel(access.state, Platform.OS === 'ios'), locale: lang });
  }, [access.state, lang]);
  const accessKnown = access.state !== 'checking';
  useEffect(() => {
    if (!loaded || !accessKnown) return;
    // Laisser au toucher sur le rappel le temps d'arriver en premier, pour l'attribuer.
    const first = setTimeout(() => { void trackDailyOpen('direct'); }, 1500);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setTimeout(() => { void trackDailyOpen('direct'); }, 1500);
    });
    return () => { clearTimeout(first); sub.remove(); };
  }, [loaded, accessKnown]);

  // Oni se présente (une seule fois, on peut la passer) : l’écran de lancement reste affiché
  // jusqu’à ce que la rencontre soit en place, puis s’efface directement sur elle.
  useEffect(() => {
    if (!meetOni || presented.current) return;
    presented.current = true;
    let opened = false;
    const open = setTimeout(() => { opened = true; router.push('/rencontre'); }, 50);
    const reveal = setTimeout(() => SplashScreen.hideAsync().catch(() => undefined), 450);
    return () => { clearTimeout(open); clearTimeout(reveal); if (!opened) presented.current = false; };
  }, [meetOni]);

  if (!loaded || welcomed === null) return null;

  return (
    <AccessContext.Provider value={access}>
    <PremiumContext.Provider value={premium}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.night },
          headerTintColor: colors.gold,
          headerTitleStyle: { fontFamily: fonts.title, color: colors.text, fontSize: 21 },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: colors.night },
        }}
      >
        <Stack.Protected guard={!unlocked}>
          <Stack.Screen name="acces" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={unlocked}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="menu" options={{ title: 'Menu', presentation: 'modal' }} />
          <Stack.Screen name="page" options={{ title: '' }} />
          <Stack.Screen name="carnet-vocal" options={{ title: 'Carnet vocal', headerShown: false }} />
          <Stack.Screen name="explorer" options={{ title: 'Apprendre et explorer', headerShown: false }} />
          <Stack.Screen name="nuit-noire" options={{ title: 'Nuit noire', headerShown: false }} />
          <Stack.Screen name="mes-lectures" options={{ title: 'Mes lectures', headerShown: false }} />
          <Stack.Screen name="parametres" options={{ title: 'Paramètres', headerShown: false }} />
          <Stack.Screen name="lecture-main" options={{ title: 'Lecture de la main', headerShown: false }} />
          <Stack.Screen name="labyrinthe" options={{ title: 'Labyrinthe vivant', headerShown: false }} />
          <Stack.Screen name="journal-intime" options={{ title: 'Journal intime', headerShown: false }} />
          <Stack.Screen name="oracle-labo" options={{ title: 'Laboratoire', headerShown: false }} />
          <Stack.Screen name="oracle-natif" options={{ title: 'Oracle 127', headerShown: false }} />
          <Stack.Screen name="rencontre" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="connaissance" options={{ title: 'Faisons connaissance', headerShown: false }} />
          <Stack.Screen name="chemin" options={{ title: 'Mon chemin', headerShown: false }} />
          <Stack.Screen name="conversation" options={{ title: 'Conversation', headerShown: false }} />
          <Stack.Screen name="parcours" options={{ title: 'Mon parcours onirique', headerShown: false }} />
          <Stack.Screen name="soeurs" options={{ title: 'Le Cercle des 7 Sœurs', headerShown: false }} />
          <Stack.Screen name="journal" options={{ title: 'Mon journal', headerShown: false }} />
          <Stack.Screen name="reve/[id]" options={{ title: 'Mon rêve' }} />
          <Stack.Screen name="premium" options={{ headerShown: false, presentation: 'modal' }} />
        </Stack.Protected>
        <Stack.Screen name="compte" options={{ title: 'Mon compte' }} />
        <Stack.Screen name="connexion" options={{ title: 'Mon Grimoire', presentation: 'modal' }} />
        <Stack.Screen name="confidentialite" options={{ title: 'Confidentialité', headerShown: false }} />
      </Stack>
    </PremiumContext.Provider>
    </AccessContext.Provider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SessionProvider>
          <Root />
        </SessionProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
