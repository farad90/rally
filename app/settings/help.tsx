/**
 * Settings -> Help & Support. Stub FAQ/Contact list per CLAUDE.md, plus
 * (Phase 3 — Onboarding Tour + Help Menu) a "Tours" section listing every
 * tour registered in src/components/tour/tours.config.ts's `TOURS` map,
 * each with a "Watch again" action.
 *
 * Rule Zero decision: this screen already existed (`app/settings/help.tsx`)
 * and the spec's "HelpAndToursScreen" is realized as an EXTENSION of it,
 * not a new adjacent screen — Help & Support and "tours you can re-watch"
 * are both help-seeking actions a user reaches from the same Settings row
 * (`settings_section_help`), and Settings' index already has no separate
 * slot for a second help-shaped entry. Documented in CLAUDE.md's Phase 3
 * section.
 */
import React, { useEffect } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Card, ListRow, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { useTour } from '@/components/tour/TourProvider';
import { useTourStore } from '@/store/tours';
import { TOURS } from '@/components/tour/tours.config';
import { color, space } from '@/theme/tokens';

export default function SettingsHelp() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { startTour } = useTour();
  const progress = useTourStore((s) => s.progress);
  const fetchProgress = useTourStore((s) => s.fetchProgress);

  // Idempotent — TourProvider already fetches this on app-ready, but this
  // screen can be reached long after that (or before it resolves), so a
  // fresh, best-effort fetch here keeps the "seen"/"not started" labels
  // below accurate rather than stale-from-boot.
  useEffect(() => {
    fetchProgress().catch(() => {});
  }, [fetchProgress]);

  return (
    <Screen>
      <StepHeader title={t('settings_section_help')} onBack={() => router.back()} safeTop />
      <Card>
        <ListRow label={t('help_faq')} icon="help-circle" onPress={() => Alert.alert(t('help_faq'), t('coming_soon'))} />
        <ListRow label={t('help_contact')} icon="mail" onPress={() => Alert.alert(t('help_contact'), t('coming_soon'))} />
      </Card>

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('tours_section_title')}</Text>
      <Card>
        {Object.values(TOURS).map((tour) => {
          const seen = progress[tour.key];
          return (
            <View key={tour.key} style={s.tourRow}>
              <View style={s.tourInfo}>
                <Text style={[s.tourName, { fontFamily: f.bodyMed }]}>{t(tour.nameKey)}</Text>
                <Text style={[s.tourStatus, { fontFamily: f.body }]}>
                  {seen ? t('tour_status_seen') : t('tour_status_not_seen')}
                </Text>
              </View>
              <ListRow label={t('tour_watch_again_btn')} icon="play-circle" onPress={() => startTour(tour.key)} />
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  section: { fontSize: 13, color: color.ink2, marginTop: space.lg, marginBottom: space.sm },
  tourRow: {},
  tourInfo: { paddingHorizontal: space.md, paddingTop: space.md },
  tourName: { fontSize: 14, color: color.ink },
  tourStatus: { fontSize: 12, color: color.ink3, marginTop: 2 },
});
