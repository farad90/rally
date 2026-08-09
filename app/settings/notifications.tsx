/**
 * Settings -> Notifications. Category toggles (App column, functional)
 * plus a Telegram delivery column — inert until Stage 8 wires the real
 * channel (CLAUDE.md: "just the toggle row so Settings doesn't need
 * re-layout later"), rendered disabled rather than storing meaningless
 * state for a channel that doesn't exist yet.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Card, Screen, StepHeader, Toggle, useFonts2 } from '@/components/ui';
import { NotificationCategory, useAuthStore } from '@/store/auth';
import { color, space } from '@/theme/tokens';

const CATEGORIES: NotificationCategory[] = ['challenges', 'messages', 'competitions', 'community'];

export default function SettingsNotifications() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const setNotificationPref = useAuthStore((s) => s.setNotificationPref);

  const catLabel = (c: NotificationCategory) =>
    c === 'challenges' ? t('notif_cat_challenges')
      : c === 'messages' ? t('notif_cat_messages')
      : c === 'competitions' ? t('notif_cat_competitions')
      : t('notif_cat_community');

  return (
    <Screen>
      <StepHeader title={t('settings_section_notifications')} onBack={() => router.back()} safeTop />

      <View style={s.headerRow}>
        <View style={{ flex: 1 }} />
        <Text style={[s.colLabel, { fontFamily: f.bodyMed }]}>{t('notif_col_app')}</Text>
        <Text style={[s.colLabel, { fontFamily: f.bodyMed }]}>{t('notif_col_telegram')}</Text>
      </View>

      <Card>
        {CATEGORIES.map((cat, i) => (
          <View key={cat} style={[s.row, i > 0 && s.rowDivider]}>
            <Text style={[s.rowLabel, { fontFamily: f.body }]}>{catLabel(cat)}</Text>
            <View style={s.toggleCol}>
              <Toggle
                value={user?.notifications[cat] ?? true}
                onChange={(v) => setNotificationPref(cat, v)}
                label={`${catLabel(cat)}, ${t('notif_col_app')}`}
              />
            </View>
            <View style={s.toggleCol}>
              <Toggle value={false} disabled label={`${catLabel(cat)}, ${t('notif_col_telegram')}`} />
            </View>
          </View>
        ))}
      </Card>

      <Text style={[s.hint, { fontFamily: f.body }]}>{t('notif_telegram_hint')}</Text>
    </Screen>
  );
}

const s = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, marginBottom: space.xs },
  colLabel: { width: 52, fontSize: 11, color: color.ink3, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, paddingVertical: 14 },
  rowDivider: { borderTopWidth: 1, borderTopColor: color.line },
  rowLabel: { flex: 1, fontSize: 14, color: color.ink },
  toggleCol: { width: 52, alignItems: 'center' },
  hint: { fontSize: 12, color: color.ink3, marginTop: space.sm, paddingHorizontal: 2 },
});
