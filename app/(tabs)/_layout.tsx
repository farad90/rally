/**
 * Five-tab bar per the design system: Home · Alerts · Ladders · Discover · Me.
 * Active tab = ink icon + chartreuse "ball dot" indicator above.
 */
import React from 'react';
import { Tabs } from 'expo-router';
import { View, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { color, fontsFor, type } from '@/theme/tokens';
import { currentLocale } from '@/i18n';

function TabIcon({ name, focused }: { name: keyof typeof Feather.glyphMap; focused: boolean }) {
  return (
    <View style={s.iconWrap}>
      <View style={[s.ballDot, { opacity: focused ? 1 : 0 }]} />
      <Feather name={name} size={22} color={focused ? color.ink : color.ink3} />
    </View>
  );
}

export default function TabsLayout() {
  const { t, i18n } = useTranslation();
  const f = fontsFor(currentLocale().script);
  return (
    <Tabs
      key={i18n.language} /* re-render labels + fonts on language switch */
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.ink,
        tabBarInactiveTintColor: color.ink3,
        tabBarStyle: s.bar,
        tabBarLabelStyle: { fontFamily: f.bodyMed, fontSize: type.tab },
      }}
    >
      <Tabs.Screen name="index" options={{
        title: t('tab_home'),
        tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} />,
      }} />
      <Tabs.Screen name="alerts" options={{
        title: t('tab_alerts'),
        tabBarIcon: ({ focused }) => <TabIcon name="bell" focused={focused} />,
        tabBarBadge: 4,
        tabBarBadgeStyle: { backgroundColor: color.loss, fontSize: 9 },
      }} />
      <Tabs.Screen name="competitions" options={{
        title: t('tab_competitions'),
        tabBarIcon: ({ focused }) => <TabIcon name="award" focused={focused} />,
      }} />
      <Tabs.Screen name="explore" options={{
        title: t('tab_explore'),
        tabBarIcon: ({ focused }) => <TabIcon name="compass" focused={focused} />,
      }} />
      <Tabs.Screen name="me" options={{
        title: t('tab_me'),
        tabBarIcon: ({ focused }) => <TabIcon name="user" focused={focused} />,
      }} />
    </Tabs>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: color.card, borderTopColor: color.line, height: 62, paddingTop: 6 },
  iconWrap: { alignItems: 'center' },
  ballDot: { width: 14, height: 4, borderRadius: 3, backgroundColor: color.ball, marginBottom: 3 },
});
