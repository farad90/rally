/**
 * Five-tab bar per the design system: Home · Alerts · Ladders · Discover · Me.
 * Active tab = ink icon + chartreuse "ball dot" indicator above.
 */
import React, { useEffect } from 'react';
import { Tabs } from 'expo-router';
import { View, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { color } from '@/theme/tokens';
import { unreadCount, useNotificationsStore } from '@/store/notifications';
import { connectRealtime, disconnectRealtime } from '@/lib/realtime';
import { registerForPushNotificationsAsync } from '@/lib/push';
import { ensureVenuesLoaded } from '@/store/chat';
import { useAuthStore } from '@/store/auth';
import { Avatar } from '@/components/ui';

function TabIcon({ name, focused }: { name: keyof typeof Feather.glyphMap; focused: boolean }) {
  return (
    <View style={s.iconWrap}>
      <View style={[s.ballDot, { opacity: focused ? 1 : 0 }]} />
      <Feather name={name} size={22} color={focused ? color.ink : color.ink3} />
    </View>
  );
}

/** "Me" tab icon — the user's own avatar (photo, or initials fallback)
 *  instead of a generic person glyph, ringed when the tab is active. */
function MeTabIcon({ focused }: { focused: boolean }) {
  const user = useAuthStore((s) => s.user);
  return (
    <View style={s.iconWrap}>
      <View style={[s.ballDot, { opacity: focused ? 1 : 0 }]} />
      {user ? (
        <Avatar
          initials={user.initials}
          tone={user.tone}
          photoUrl={user.avatarUrl}
          size={22}
          ring={focused ? 'court' : undefined}
        />
      ) : (
        <Feather name="user" size={22} color={focused ? color.ink : color.ink3} />
      )}
    </View>
  );
}

export default function TabsLayout() {
  const { t, i18n } = useTranslation();
  const fetchNotifications = useNotificationsStore((s) => s.fetchNotifications);
  const unread = useNotificationsStore((s) => unreadCount(s.items));

  // Mounted for the whole authed+onboarded session (app/_layout.tsx's
  // `showApp` guard), so this is the natural boot-time fetch site for the
  // tab badge and TopBar's messages dot (Home reads the same store) —
  // mirrors TourProvider's own fetch-on-ready pattern.
  useEffect(() => {
    fetchNotifications().catch(() => {});
  }, [fetchNotifications]);

  // Roadmap V2 follow-up — primes the real Venue directory cache (see
  // src/store/chat.ts's ensureVenuesLoaded doc comment) once per session,
  // same "whole authed+onboarded session" scope as the other effects here.
  useEffect(() => {
    ensureVenuesLoaded().catch(() => {});
  }, []);

  // Roadmap V2 B12 — same "whole authed+onboarded session" scope as the
  // notifications fetch above. Connects once per session; disconnects on
  // logout (this layout unmounts the moment app/_layout.tsx's `showApp`
  // guard flips false), so a stale/logged-out socket never lingers.
  useEffect(() => {
    connectRealtime();
    return () => disconnectRealtime();
  }, []);

  // Roadmap V2 A12/1.2 — same "whole authed+onboarded session" scope as
  // the two effects above. A silent no-op on web/simulators/declined
  // permission/unconfigured EAS project — see src/lib/push.ts.
  useEffect(() => {
    registerForPushNotificationsAsync().catch(() => {});
  }, []);

  return (
    <Tabs
      key={i18n.language} /* re-render labels + fonts on language switch */
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.ink,
        tabBarInactiveTintColor: color.ink3,
        tabBarStyle: s.bar,
        tabBarShowLabel: false,
      }}
    >
      <Tabs.Screen name="index" options={{
        title: t('tab_home'),
        tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} />,
      }} />
      <Tabs.Screen name="alerts" options={{
        title: t('tab_alerts'),
        tabBarIcon: ({ focused }) => <TabIcon name="bell" focused={focused} />,
        tabBarBadge: unread > 0 ? unread : undefined,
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
        tabBarIcon: ({ focused }) => <MeTabIcon focused={focused} />,
      }} />
    </Tabs>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: color.card, borderTopColor: color.line, height: 62, paddingTop: 6 },
  iconWrap: { alignItems: 'center' },
  ballDot: { width: 14, height: 4, borderRadius: 3, backgroundColor: color.ball, marginBottom: 3 },
});
