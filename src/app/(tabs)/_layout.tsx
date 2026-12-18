import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, space, textSize } from '../../lib/theme';
import { t } from '../../i18n';

// Barre du bas : Accueil · Oracle · Rêve (au centre) · Grimoire · Symboles.
// Icônes illustrées reprises de la barre de navigation du site.
const TABS: Record<string, { label: string; icon: ImageSourcePropType }> = {
  index: { label: 'Accueil', icon: require('../../../assets/images/nav-accueil.png') },
  grimoire: { label: 'Grimoire', icon: require('../../../assets/images/nav-grimoire.png') },
  reve: { label: 'Rêve', icon: require('../../../assets/images/nav-reve.png') },
  oracle: { label: 'Oracle', icon: require('../../../assets/images/nav-oracle.png') },
  symboles: { label: 'Symboles', icon: require('../../../assets/images/nav-symboles.png') },
};

type BarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

function TabBar({ state, emitter, navigateToTab }: BarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[st.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === i;
        const center = route.name === 'reve';
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={t(tab.label)}
            accessibilityState={{ selected: focused }}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            }}
            onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            style={({ pressed }) => [st.item, pressed && { opacity: 0.65 }]}
          >
            {center ? (
              <View style={st.centerWrap}>
                <Image source={tab.icon} style={st.centerBtn} accessibilityIgnoresInvertColors />
              </View>
            ) : (
              <>
                {focused && <View style={st.indicator} />}
                <Image
                  source={tab.icon}
                  style={[st.icon, !focused && { opacity: 0.8 }]}
                  accessibilityIgnoresInvertColors
                />
              </>
            )}
            <Text style={[st.label, focused && { color: colors.gold }]}>{t(tab.label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.night } }}
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="oracle" />
      <Tabs.Screen name="reve" />
      <Tabs.Screen name="grimoire" />
      <Tabs.Screen name="lectures" options={{ href: null }} />
      <Tabs.Screen name="symboles" />
    </Tabs>
  );
}

const st = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: '#0b0f22',
    borderTopWidth: 1,
    borderTopColor: 'rgba(216,182,107,0.25)',
    paddingTop: space.xs,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: space.xxs, minHeight: 92, paddingTop: space.xs, paddingBottom: space.xs },
  // Posé exactement sur le filet doré du haut de la barre (et non au-dessus du contenu).
  indicator: { position: 'absolute', top: -(space.xs + 1.5), width: 22, height: 2, backgroundColor: colors.gold, borderRadius: 1 },
  icon: { width: 30, height: 31 },
  label: { fontFamily: fonts.bodyMedium, fontSize: textSize.xs, color: '#c9c3e8' },
  centerWrap: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(216,182,107,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBtn: { width: 56, height: 56 },
});
