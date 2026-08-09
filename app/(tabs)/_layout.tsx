/**
 * Five-tab root shell: Home · Alerts · Ladders · Discover · Me.
 * Active tab = filled icon (vs. outline when inactive) + chartreuse
 * "ball dot" indicator above — no top line/border (UX Reset Phase 1).
 * Ionicons (already bundled in @expo/vector-icons, unused elsewhere in
 * this app which is Feather-first) is used here specifically because it
 * has real outline/filled pairs for all 5 tab concepts; Feather is
 * outline-only and can't express this distinction.
 *
 * Instagram-style gesture navigation (2026-08-06) — overrides the earlier,
 * narrower §14.7/14.8 scope-down (see CLAUDE.md's dated section for that
 * decision history). The 5 root screens are no longer a plain
 * `@react-navigation/bottom-tabs` navigator (which has no swipe gesture at
 * all) — they're wrapped as `@react-navigation/material-top-tabs` via
 * expo-router's own documented `withLayoutContext` recipe, which is really
 * `react-native-tab-view` + `react-native-pager-view` underneath. This is
 * a REAL platform pager (Android ViewPager2 / iOS UIPageViewController),
 * not a hand-rolled PanResponder — deliberately, because a real paging
 * widget is what correctly negotiates touch ownership with a nested
 * horizontal ScrollView (the Explore shelves, filter-chip rows, etc.):
 * that's the exact scenario ViewPager2/UIPageViewController are built to
 * nest with, whereas a raw PanResponder swipe recognizer would have to
 * reimplement that negotiation by hand and is exactly the kind of "fights
 * the ScrollView" bug the task's own conflict rules warn about.
 *
 * Web has no react-native-pager-view build at all (confirmed: no `.web.*`
 * files in the installed package) — react-native-tab-view's own platform
 * resolution silently falls back to `Pager.tsx` (-> `PanResponderAdapter`,
 * core-RN-only) for any non-ios/android platform, so web gets a real,
 * working swipe pager with zero extra code here, not a crash.
 *
 * The built-in tab bar is fully replaced (`tabBar={renderTabBar}`) with
 * this file's own existing bottom-bar visuals (ball dot, unread badge,
 * Me's avatar) — same look as before, just driven by the top-tabs
 * navigator's `state`/`navigation` instead of bottom-tabs' `tabBarIcon`.
 * `tabBarPosition="bottom"` (a real `react-native-tab-view` prop, exposed
 * transparently through material-top-tabs' config) keeps it exactly where
 * a bottom tab bar was.
 *
 * State preservation ("keep each tab state preserved"): react-native-
 * tab-view's default behavior already keeps a screen mounted once
 * visited (no `unmountOnBlur`) — no extra config needed for that.
 */
import React, { useEffect } from 'react';
import { View, Pressable, StyleSheet, Text } from 'react-native';
import { withLayoutContext } from 'expo-router';
import {
  createMaterialTopTabNavigator,
  MaterialTopTabNavigationOptions,
  MaterialTopTabNavigationEventMap,
  MaterialTopTabBarProps,
} from '@react-navigation/material-top-tabs';
import { ParamListBase, TabNavigationState, LocaleDirContext } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '@/theme/tokens';
import { useIsRTL } from '@/i18n';
import { unreadCount, useNotificationsStore } from '@/store/notifications';
import { connectRealtime, disconnectRealtime } from '@/lib/realtime';
import { registerForPushNotificationsAsync } from '@/lib/push';
import { ensureVenuesLoaded } from '@/store/chat';
import { useAuthStore } from '@/store/auth';
import { Avatar } from '@/components/ui';

const { Navigator } = createMaterialTopTabNavigator();

const TopTabs = withLayoutContext<
  MaterialTopTabNavigationOptions,
  typeof Navigator,
  TabNavigationState<ParamListBase>,
  MaterialTopTabNavigationEventMap
>(Navigator);

const TAB_META: Record<string, {
  iconOutline: keyof typeof Ionicons.glyphMap; iconFilled: keyof typeof Ionicons.glyphMap; titleKey: string;
}> = {
  index: { iconOutline: 'home-outline', iconFilled: 'home', titleKey: 'tab_home' },
  alerts: { iconOutline: 'notifications-outline', iconFilled: 'notifications', titleKey: 'tab_alerts' },
  competitions: { iconOutline: 'trophy-outline', iconFilled: 'trophy', titleKey: 'tab_competitions' },
  explore: { iconOutline: 'compass-outline', iconFilled: 'compass', titleKey: 'tab_explore' },
  me: { iconOutline: 'person-outline', iconFilled: 'person', titleKey: 'tab_me' },
};

function TabIcon({ outline, filled, focused }: {
  outline: keyof typeof Ionicons.glyphMap; filled: keyof typeof Ionicons.glyphMap; focused: boolean;
}) {
  return (
    <View style={s.iconWrap}>
      <View style={[s.ballDot, { opacity: focused ? 1 : 0 }]} />
      <Ionicons name={focused ? filled : outline} size={22} color={focused ? color.ink : color.ink3} />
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
        <Ionicons name={focused ? 'person' : 'person-outline'} size={22} color={focused ? color.ink : color.ink3} />
      )}
    </View>
  );
}

/** Custom bottom bar for the swipeable top-tabs navigator — same visual
 *  design the old `@react-navigation/bottom-tabs` `tabBarIcon`s rendered,
 *  now driven directly off `state`/`navigation` since this replaces the
 *  navigator's own (top-positioned) tab bar entirely. */
function RootTabBar({ state, descriptors, navigation }: MaterialTopTabBarProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const unread = useNotificationsStore((s) => unreadCount(s.items));

  return (
    <View style={[s.bar, { paddingBottom: insets.bottom }]}>
      {state.routes.map((route, index) => {
        const meta = TAB_META[route.name];
        if (!meta) return null;
        const focused = state.index === index;
        const badge = route.name === 'alerts' && unread > 0 ? unread : undefined;

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            style={s.tabBtn}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={descriptors[route.key]?.options.tabBarAccessibilityLabel ?? t(meta.titleKey)}
          >
            {route.name === 'me' ? (
              <MeTabIcon focused={focused} />
            ) : (
              <TabIcon outline={meta.iconOutline} filled={meta.iconFilled} focused={focused} />
            )}
            {badge !== undefined ? (
              <View style={s.badge}>
                <Text style={s.badgeText} numberOfLines={1}>{badge > 99 ? '99+' : badge}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const { t, i18n } = useTranslation();
  const rtl = useIsRTL();
  const fetchNotifications = useNotificationsStore((s) => s.fetchNotifications);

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
    // Overrides NavigationContainer's default direction (native:
    // I18nManager.isRTL, already correct post-restart per src/i18n's own
    // applyLocaleDirection; web: I18nManager is a permanent-false RNW
    // stub) with this app's own cross-platform RTL source of truth, so
    // the pager's swipe semantics (and the tab bar's visual order) mirror
    // correctly under fa/ar on web too, not just native.
    <LocaleDirContext.Provider value={rtl ? 'rtl' : 'ltr'}>
      <TopTabs
        key={i18n.language} /* re-render labels + fonts on language switch */
        tabBarPosition="bottom"
        tabBar={(props) => <RootTabBar {...props} />}
        screenOptions={{
          swipeEnabled: true,
          animationEnabled: true,
          lazy: true,
          lazyPreloadDistance: 1, // keep tabs either side of the active one warm
        }}
      >
        <TopTabs.Screen name="index" options={{ title: t('tab_home') }} />
        <TopTabs.Screen name="alerts" options={{ title: t('tab_alerts') }} />
        <TopTabs.Screen name="competitions" options={{ title: t('tab_competitions') }} />
        <TopTabs.Screen name="explore" options={{ title: t('tab_explore') }} />
        <TopTabs.Screen name="me" options={{ title: t('tab_me') }} />
      </TopTabs>
    </LocaleDirContext.Provider>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row', backgroundColor: color.card,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line,
    paddingTop: 6,
  },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingVertical: 2 },
  iconWrap: { alignItems: 'center' },
  ballDot: { width: 14, height: 4, borderRadius: 3, backgroundColor: color.ball, marginBottom: 3 },
  badge: {
    position: 'absolute', top: 0, end: '28%', minWidth: 16, height: 16, borderRadius: 8,
    backgroundColor: color.loss, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3,
  },
  badgeText: { color: color.white, fontSize: 9, fontWeight: '700' },
});
