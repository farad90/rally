/**
 * Create menu — v2 IA (v2 doc §3): report match · competition (from
 * template) · event · poll · partner request · listing.
 *
 * Stage 7.5: dropped the standalone "challenge" option. A real Challenge
 * is scoped to a ladder Stage's Entry ids (`POST /stages/:stageId/
 * challenges`), not a bare opponent user id, and there's no real user-
 * directory to pick a global target from anyway (see src/store/chat.ts's
 * OPPONENTS comment) — challenging now happens inline from a real ladder's
 * Rankings rows (src/components/ladder.tsx), where the eligible-opponent
 * list is real (`GET /stages/:id/challengeable`). Keeping a second,
 * disconnected "Challenge" entry point here would either duplicate that
 * flow or silently fail against the real backend — worse than removing it.
 *
 * "New competition" (`competition`) now opens the real
 * app/competition/new.tsx flow (deliverable 4c) — format-tile picker
 * gated to the 4 backend-built-and-tested formats, then a defaults-only
 * creation form.
 */
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { SheetHandle, useFonts2 } from '@/components/ui';
import { color, radius, shadow, space } from '@/theme/tokens';
import { useManagedCommunitiesQuery } from '@/queries/community';

// Player Connection & Game Discovery v1 §14.9 — `managedOnly: true` items
// need an already-managed community downstream (competition/event/poll/
// announcement/news creation all gate on one — see B9/Stage 8.7's own
// `Membership.role === 'manager'` convention) and are hidden entirely for
// a plain player rather than shown-then-rejected, per §14.10's standing
// permission-first rule. `community` (starting a brand-new one) stays
// visible to everyone on purpose — it's the only entry point in the app
// to ever become a manager in the first place, so gating it on already
// being one would make that impossible; confirmed as the deliberate scope
// with the product owner (their "keep it visible to everyone" call).
const OPTIONS = [
  { key: 'report_match', icon: 'edit-3' as const, mode: 'report' as const, managedOnly: false },
  { key: 'competition', icon: 'award' as const, mode: 'competition' as const, managedOnly: true },
  { key: 'community', icon: 'users' as const, mode: 'community' as const, managedOnly: false },
  { key: 'event', icon: 'calendar' as const, mode: 'event' as const, managedOnly: true },
  { key: 'poll', icon: 'bar-chart-2' as const, mode: 'poll' as const, managedOnly: true },
  { key: 'announcement', icon: 'volume-2' as const, mode: 'announcement' as const, managedOnly: true },
  { key: 'news', icon: 'globe' as const, mode: 'news' as const, managedOnly: true },
  { key: 'partner_request', icon: 'user-plus' as const, mode: 'partner_request' as const, managedOnly: false },
  { key: 'listing', icon: 'shopping-bag' as const, mode: null, managedOnly: false },
];

export default function CreateMenu() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { data: managed = [] } = useManagedCommunitiesQuery();
  const isManager = managed.length > 0;
  const visibleOptions = OPTIONS.filter((opt) => !opt.managedOnly || isManager);

  const onPress = (opt: (typeof OPTIONS)[number]) => {
    if (opt.mode === 'partner_request') {
      router.push('/partner-request');
    } else if (opt.mode === 'competition') {
      router.push('/competition/new');
    } else if (opt.mode === 'community') {
      router.push('/community/new');
    } else if (opt.mode === 'report') {
      router.push({ pathname: '/challenge/pick-opponent', params: { mode: opt.mode } });
    } else if (opt.mode === 'event') {
      router.push('/create-event');
    } else if (opt.mode === 'poll') {
      router.push('/create-poll');
    } else if (opt.mode === 'announcement') {
      router.push('/create-announcement');
    } else if (opt.mode === 'news') {
      router.push('/create-news');
    } else {
      Alert.alert(t('coming_soon'));
    }
  };

  return (
    <View style={s.sheet}>
      <SheetHandle />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('create_title')}</Text>
      {visibleOptions.map((opt) => (
        <Pressable key={opt.key} style={[s.row, shadow.card]} onPress={() => onPress(opt)}>
          <View style={s.iconWrap}>
            <Feather name={opt.icon} size={18} color={color.court} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.rowTitle, { fontFamily: f.bodyBold }]}>{t(`create_${opt.key}`)}</Text>
            <Text style={[s.rowSub, { fontFamily: f.body }]}>{t(`create_${opt.key}_sub`)}</Text>
          </View>
          <Feather name="chevron-right" size={18} color={color.ink3} />
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  title: { fontSize: 19, color: color.ink, marginBottom: space.md },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    backgroundColor: color.card, borderRadius: radius.card, padding: space.md, marginBottom: space.sm,
  },
  iconWrap: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: color.courtSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  rowTitle: { fontSize: 14, color: color.ink },
  rowSub: { fontSize: 12, color: color.ink2, marginTop: 2 },
});
