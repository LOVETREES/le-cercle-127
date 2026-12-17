import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, space, textSize } from '../../lib/theme';
import { t } from '../../i18n';

// La route Rêve reste montée pour la saisie et la reprise depuis l’accueil et le menu.
const TABS: Record<string, { label: string; icon: ComponentProps<typeof MaterialCommunityIcons>['name'] }> = {
  index: { label: 'Accueil', icon: 'home-outline' },
  oracle: { label: 'Oracle', icon: 'cards-outline' },
  grimoire: { label: 'Grimoire', icon: 'book-open-page-variant-outline' },
  symboles: { label: 'Symboles', icon: 'creation-outline' },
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
            <MaterialCommunityIcons name={tab.icon} size={28} color={focused ? '#ffda81' : colors.text} aria-hidden />
            <Text style={[st.label, focused && { color: '#ffda81' }]}>{t(tab.label)}</Text>
            {focused && <View style={st.indicator} />}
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
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xxs, minHeight: 62, paddingBottom: 5 },
  indicator: { position: 'absolute', bottom: 1, width: 42, height: 2, backgroundColor: '#ffda81', borderRadius: 1 },
  label: { fontFamily: fonts.bodyMedium, fontSize: textSize.xs + 1, color: colors.text },
});
