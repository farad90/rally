/**
 * Settings -> Privacy. Profile visibility (v2.3 §1.3), coach<->student
 * default visibility (coach doc §4, default private), and who-can-
 * challenge-me. Every toggle has plain-language copy underneath —
 * CLAUDE.md explicitly calls out not shipping an unlabeled toggle here.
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
  const setChallengePolicy = useAuthStore((s) => s.setChallengePolicy);

  const isPrivate = user?.profileVisibility === 'private';
  const coachPublic = user?.coachVisibility === 'public';
  const connectionsOnly = user?.challengePolicy === 'connections';

  return (
    <Screen>
      <StepHeader title={t('settings_section_privacy')} onBack={() => router.back()} />

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('privacy_visibility_title')}</Text>
      <Card>
        <View style={s.row}>
          <Text style={[s.rowLabel, { fontFamily: f.body }]}>
            {isPrivate ? t('privacy_visibility_private') : t('privacy_visibility_public')}
          </Text>
          <Toggle value={isPrivate} onChange={(v) => setProfileVisibility(v ? 'private' : 'public')} />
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
          <Toggle value={coachPublic} onChange={(v) => setCoachVisibility(v ? 'public' : 'private')} />
        </View>
      </Card>
      <Text style={[s.desc, { fontFamily: f.body }]}>{t('privacy_coach_visibility_desc')}</Text>

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('privacy_challenge_title')}</Text>
      <Card>
        <View style={s.row}>
          <Text style={[s.rowLabel, { fontFamily: f.body }]}>
            {connectionsOnly ? t('privacy_challenge_connections') : t('privacy_challenge_anyone')}
          </Text>
          <Toggle value={connectionsOnly} onChange={(v) => setChallengePolicy(v ? 'connections' : 'anyone')} />
        </View>
      </Card>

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
