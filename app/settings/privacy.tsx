/**
 * Settings -> Privacy. Profile visibility (v2.3 §1.3, single-tier as of
 * Phase 5 — Follow alone now unlocks everything Connection used to, see
 * CLAUDE.md's Phase 5 section) and coach<->student default visibility
 * (coach doc §4, default private). Every toggle has plain-language copy
 * underneath — CLAUDE.md explicitly calls out not shipping an unlabeled
 * toggle here.
 *
 * The "who can challenge me" toggle (anyone / connections-only) was
 * removed here in Phase 5 — its entire premise (gating by the now-removed
 * Connection feature) no longer exists, and `ChallengePolicy.connections`
 * was already confirmed unenforced anywhere in the codebase before that.
 * `User.challengePolicy` stays on the schema as a single-value enum
 * (`anyone`) for API/contract stability — see CLAUDE.md's Business Rules
 * for the full reasoning.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Card, Screen, StepHeader, Toggle, useFonts2 } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { color, space } from '@/theme/tokens';

export default function SettingsPrivacy() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const setProfileVisibility = useAuthStore((s) => s.setProfileVisibility);
  const setCoachVisibility = useAuthStore((s) => s.setCoachVisibility);

  const isPrivate = user?.profileVisibility === 'private';
  const coachPublic = user?.coachVisibility === 'public';

  return (
    <Screen>
      <StepHeader title={t('settings_section_privacy')} onBack={() => router.back()} safeTop />

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('privacy_visibility_title')}</Text>
      <Card>
        <View style={s.row}>
          <Text style={[s.rowLabel, { fontFamily: f.body }]}>
            {isPrivate ? t('privacy_visibility_private') : t('privacy_visibility_public')}
          </Text>
          <Toggle value={isPrivate} onChange={(v) => setProfileVisibility(v ? 'private' : 'public')} label={t('privacy_visibility_title')} />
        </View>
      </Card>
      <Text style={[s.desc, { fontFamily: f.body }]}>
        {isPrivate ? t('privacy_visibility_private_desc') : t('privacy_visibility_public_desc')}
      </Text>

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('privacy_coach_visibility_title')}</Text>
      <Card>
        <View style={s.row}>
          <Text style={[s.rowLabel, { fontFamily: f.body }]}>
            {coachPublic ? t('privacy_visibility_public') : t('privacy_visibility_private')}
          </Text>
          <Toggle value={coachPublic} onChange={(v) => setCoachVisibility(v ? 'public' : 'private')} label={t('privacy_coach_visibility_title')} />
        </View>
      </Card>
      <Text style={[s.desc, { fontFamily: f.body }]}>{t('privacy_coach_visibility_desc')}</Text>

      <View style={{ height: space.xl }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  section: { fontSize: 13, color: color.ink2, marginTop: space.lg, marginBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, paddingVertical: 14 },
  rowLabel: { fontSize: 14, color: color.ink },
  desc: { fontSize: 12, color: color.ink3, lineHeight: 17, marginTop: space.sm, paddingHorizontal: 2 },
});
