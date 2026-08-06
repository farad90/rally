/** Home — Stage 2: the live feed with all 8 card types on mock data. */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { TopBar, useFonts2 } from '@/components/ui';
import { Feed } from '@/components/feed';
import { color, radius, shadow, space } from '@/theme/tokens';
import { unreadCount, useNotificationsStore } from '@/store/notifications';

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
 * Player Connection & Game Discovery v1 §7 — the dual-CTA "what do you
 * want to do" entry point. Two equally-weighted actions, not a ranked
 * hierarchy (per §2's product philosophy) — "Compete" routes to the
 * existing Competitions tab (action-first, already role-gated internally)
 * rather than duplicating any role-gate logic here.
 */
function HomeActionRow() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  return (
    <View style={s.actionRow}>
      <Pressable
        style={({ pressed }) => [s.actionCard, pressed && { transform: [{ scale: 0.98 }] }]}
        onPress={() => router.push('/partner-request')}
        accessibilityRole="button"
        accessibilityLabel={t('create_partner_request')}
      >
        <View style={s.actionIcon}><Feather name="users" size={18} color={color.court} /></View>
        <Text style={[s.actionTitle, { fontFamily: f.bodyBold }]}>{t('create_partner_request')}</Text>
        <Text numberOfLines={2} style={[s.actionSub, { fontFamily: f.body }]}>{t('create_partner_request_sub')}</Text>
      </Pressable>
      <Pressable
        style={({ pressed }) => [s.actionCard, pressed && { transform: [{ scale: 0.98 }] }]}
        onPress={() => router.push('/competitions')}
        accessibilityRole="button"
        accessibilityLabel={t('home_compete_title')}
      >
        <View style={s.actionIcon}><Feather name="award" size={18} color={color.court} /></View>
        <Text style={[s.actionTitle, { fontFamily: f.bodyBold }]}>{t('home_compete_title')}</Text>
        <Text numberOfLines={2} style={[s.actionSub, { fontFamily: f.body }]}>{t('home_compete_sub')}</Text>
      </Pressable>
    </View>
  );
}

export default function Home() {
  const { t } = useTranslation();
  const router = useRouter();
  const [active, setActive] = useState<string>('chip_all');
  const unread = useNotificationsStore((s) => unreadCount(s.items)) > 0;
  return (
    <View style={{ flex: 1, backgroundColor: color.paper }}>
      <TopBar onAvatar={() => router.push('/account')} onMessages={() => router.push('/messages')} unread={unread} />
      <Feed
        header={
          <>
            <HomeActionRow />
            <View style={s.filterRow}>
              <HomeFilterDropdown active={active} onChange={setActive} />
            </View>
          </>
        }
      />
      <Pressable
        style={({ pressed }) => [s.fab, shadow.lift, pressed && { transform: [{ scale: 0.94 }] }]}
        onPress={() => router.push('/create')}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={t('create_title')}
      >
        <Feather name="plus" size={24} color={color.white} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  fab: {
    position: 'absolute', end: space.lg, bottom: space.lg,
    width: 56, height: 56, borderRadius: 28, backgroundColor: color.court,
    alignItems: 'center', justifyContent: 'center',
  },
  filterRow: { flexDirection: 'row', paddingHorizontal: space.md, paddingBottom: space.sm },
  actionRow: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.md },
  actionCard: {
    flex: 1, backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.module, padding: space.md, gap: 4,
  },
  actionIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: color.courtSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  actionTitle: { fontSize: 14, color: color.ink },
  actionSub: { fontSize: 11.5, color: color.ink2, lineHeight: 15 },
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
