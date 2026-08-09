/** Home — Stage 2: the live feed with all 8 card types on mock data. */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Popover, TopBar, useFonts2 } from '@/components/ui';
import { Feed } from '@/components/feed';
import { color, radius, shadow, space } from '@/theme/tokens';
import { unreadCount, useNotificationsStore } from '@/store/notifications';
import { hasManagedPermission, useManagedCommunitiesQuery } from '@/queries/community';
import { CommunityPermission } from '@/api/types';

const CHIP_KEYS = ['chip_all', 'chip_ladders', 'chip_clubs', 'chip_conn', 'chip_tours'] as const;

/** Item 17 — the All/My ladders/My clubs/Connections/Tournaments filter,
 *  previously its own full-width scrollable chip row, collapsed into a
 *  compact dropdown. Selecting a filter here is still cosmetic-only, same
 *  as the chip row it replaces — Feed never actually read `active` for
 *  real filtering before this change either. */
function HomeFilterDropdown({ active, onChange }: { active: string; onChange: (k: string) => void }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        style={s.anchor}
        accessibilityRole="button"
        accessibilityLabel={t(active)}
      >
        <Text style={[s.anchorText, { fontFamily: f.bodyMed }]} numberOfLines={1}>{t(active)}</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={14} color={color.ink2} />
      </Pressable>
      {open ? (
        <View style={[s.menu, shadow.card]}>
          {CHIP_KEYS.map((k, i) => (
            <Pressable
              key={k}
              onPress={() => { onChange(k); setOpen(false); }}
              style={[s.menuRow, i > 0 && s.menuDivider]}
            >
              <Text style={[s.menuText, { fontFamily: f.body }, k === active && s.menuTextOn]}>{t(k)}</Text>
              {k === active ? <Feather name="check" size={16} color={color.court} /> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Rally UX/Product PRD §5 — the `+` FAB opens a small, anchored popover
 * (never a full-screen page/sheet) listing role-gated actions, replacing
 * both the old full-screen `/create` route (deleted — this was its only
 * caller) and Home's old permanent Find-a-Partner/Compete CTA row (now
 * redundant — both actions live in this menu instead).
 *
 * Player set is always shown: Challenge, Find a Partner, Report a Match.
 * The Organizer-only set (Competition/Event/Poll/Announcement/News) is now
 * filtered per-action by `hasManagedPermission` (Phase 2 — Community
 * Founder/Admin permissions) rather than a blanket "manages *something*"
 * flag: each action only shows if the caller holds its specific
 * `CommunityPermission` somewhere (a Founder always does, implicitly — see
 * `getMyManagedCommunities`). This closes the permission-first gap this
 * menu deliberately left coarse in Phase 1, before granular permission
 * data existed — PRD §14.10's own standing rule ("never shown-disabled")
 * now applies for real down to the individual action.
 *
 * `community` (start a brand-new one) is a deliberate, temporary exception
 * to the PRD's exact option lists: there is currently no other entry point
 * anywhere in the app to ever become an Organizer, so dropping it here
 * would strand the app with zero path to create a Community.
 */
type CreateAction = {
  key: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  go: (r: ReturnType<typeof useRouter>) => void;
  permission?: CommunityPermission;
};

const PLAYER_ACTIONS: CreateAction[] = [
  { key: 'challenge', icon: 'zap', go: (r) => r.push({ pathname: '/challenge/pick-opponent', params: { mode: 'challenge' } }) },
  { key: 'partner_request', icon: 'user-plus', go: (r) => r.push('/partner-request') },
  { key: 'report_match', icon: 'edit-3', go: (r) => r.push({ pathname: '/challenge/pick-opponent', params: { mode: 'report' } }) },
];

const ORGANIZER_ACTIONS: CreateAction[] = [
  { key: 'competition', icon: 'award', go: (r) => r.push('/competition/new'), permission: 'manage_competitions' },
  { key: 'event', icon: 'calendar', go: (r) => r.push('/create-event'), permission: 'manage_events' },
  { key: 'poll', icon: 'bar-chart-2', go: (r) => r.push('/create-poll'), permission: 'manage_polls' },
  { key: 'announcement', icon: 'volume-2', go: (r) => r.push('/create-announcement'), permission: 'manage_announcements' },
  { key: 'news', icon: 'globe', go: (r) => r.push('/create-news'), permission: 'manage_news' },
];

const COMMUNITY_ACTION: CreateAction = { key: 'community', icon: 'users', go: (r) => r.push('/community/new') };

function CreateActionMenu() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { data: managed } = useManagedCommunitiesQuery();
  const availableOrganizerActions = ORGANIZER_ACTIONS.filter(
    (a) => !a.permission || hasManagedPermission(managed, a.permission),
  );
  const actions = [...PLAYER_ACTIONS, ...availableOrganizerActions, COMMUNITY_ACTION];

  // The absolute corner-floating position lives on this outer wrapper, not
  // the FAB Pressable itself — Popover's own anchor wrapper has no size of
  // its own, so an absolutely-positioned child inside it would float
  // relative to a zero-size box instead of the screen corner.
  return (
    <View style={s.fabWrap}>
      <Popover
        visible={open}
        onClose={() => setOpen(false)}
        anchor={
          <Pressable
            style={({ pressed }) => [s.fab, shadow.lift, pressed && { transform: [{ scale: 0.94 }] }]}
            onPress={() => setOpen(true)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={t('create_title')}
          >
            <Feather name="plus" size={24} color={color.white} />
          </Pressable>
        }
      >
        <View style={s.createMenu}>
          {actions.map((a, i) => (
            <Pressable
              key={a.key}
              style={[s.createMenuRow, i > 0 && s.createMenuDivider]}
              onPress={() => { setOpen(false); a.go(router); }}
            >
              <View style={s.createMenuIcon}><Feather name={a.icon} size={15} color={color.court} /></View>
              <Text style={[s.createMenuText, { fontFamily: f.bodyMed }]} numberOfLines={1}>{t(`create_${a.key}`)}</Text>
            </Pressable>
          ))}
        </View>
      </Popover>
    </View>
  );
}

export default function Home() {
  const router = useRouter();
  const [active, setActive] = useState<string>('chip_all');
  const unread = useNotificationsStore((s) => unreadCount(s.items)) > 0;
  return (
    <View style={{ flex: 1, backgroundColor: color.paper }}>
      <TopBar onAvatar={() => router.push('/account')} onMessages={() => router.push('/messages')} unread={unread} />
      <Feed
        header={
          <View style={s.filterRow}>
            <HomeFilterDropdown active={active} onChange={setActive} />
          </View>
        }
      />
      <CreateActionMenu />
    </View>
  );
}

const s = StyleSheet.create({
  fabWrap: { position: 'absolute', end: space.lg, bottom: space.lg },
  fab: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: color.court,
    alignItems: 'center', justifyContent: 'center',
  },
  createMenu: { minWidth: 230, maxWidth: 280 },
  createMenuRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    paddingVertical: 12, paddingHorizontal: space.md,
  },
  createMenuDivider: { borderTopWidth: 1, borderTopColor: color.line },
  createMenuIcon: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: color.courtSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  createMenuText: { fontSize: 13.5, color: color.ink, flexShrink: 1 },
  filterRow: { flexDirection: 'row', paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.sm },
  anchor: {
    flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 160,
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.chip, paddingVertical: 8, paddingHorizontal: 12,
  },
  anchorText: { fontSize: 13, color: color.ink },
  menu: {
    position: 'absolute', top: 42, start: 0, minWidth: 170, zIndex: 20,
    backgroundColor: color.card, borderRadius: radius.card, borderWidth: 1, borderColor: color.line,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 16, paddingVertical: 12, paddingHorizontal: space.md,
  },
  menuDivider: { borderTopWidth: 1, borderTopColor: color.line },
  menuText: { fontSize: 13.5, color: color.ink2 },
  menuTextOn: { color: color.ink },
});
