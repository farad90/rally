/** Onboarding step 1/4 — sports played + per-sport self-declared level. */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Btn, Chip, Screen, ScreenTitle, StepDots, StepHeader, useFonts2 } from '@/components/ui';
import { LEVEL_SCALE, useOnboardingDraft } from '@/components/onboarding';
import { SPORT_CONFIGS } from '@/components/explore';
import { SportId } from '@/types/engine';
import { fmtNum } from '@/i18n';
import { color, space } from '@/theme/tokens';

export default function OnboardingSports() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const sports = useOnboardingDraft((s) => s.sports);
  const setSports = useOnboardingDraft((s) => s.setSports);
  const [showError, setShowError] = useState(false);

  const toggleSport = (sport: SportId) => {
    const exists = sports.find((s) => s.sport === sport);
    setSports(exists ? sports.filter((s) => s.sport !== sport) : [...sports, { sport, level: 3 }]);
  };
  const setLevel = (sport: SportId, level: number) => {
    setSports(sports.map((s) => (s.sport === sport ? { ...s, level } : s)));
  };

  const onNext = () => {
    if (sports.length === 0) { setShowError(true); return; }
    router.push('/city');
  };

  return (
    <Screen>
      <StepHeader safeTop />
      <StepDots count={4} active={0} />
      <ScreenTitle>{t('onboarding_sports_title')}</ScreenTitle>
      <Text style={[s.sub, { fontFamily: f.body }]}>{t('onboarding_sports_sub')}</Text>

      <View style={s.chipWrap}>
        {SPORT_CONFIGS.map((sc) => (
          <Chip key={sc.id} label={t(sc.nameKey)} active={!!sports.find((sel) => sel.sport === sc.id)} onPress={() => toggleSport(sc.id)} />
        ))}
      </View>

      {sports.map((sel) => (
        <View key={sel.sport}>
          <Text style={[s.levelLabel, { fontFamily: f.bodyMed }]}>
            {t(SPORT_CONFIGS.find((c) => c.id === sel.sport)!.nameKey)} · {t('your_level_label')}
          </Text>
          <View style={s.chipWrap}>
            {LEVEL_SCALE.map((lvl) => (
              <Chip key={lvl} label={fmtNum(lvl, { minimumFractionDigits: 1 })} active={sel.level === lvl} onPress={() => setLevel(sel.sport, lvl)} />
            ))}
          </View>
        </View>
      ))}

      {showError ? <Text style={[s.error, { fontFamily: f.body }]}>{t('onboarding_sports_error')}</Text> : null}

      <View style={{ marginTop: space.lg }}>
        <Btn label={t('onboarding_next')} kind={sports.length ? 'court' : 'ghost'} onPress={onNext} />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  sub: { fontSize: 13.5, color: color.ink2, marginBottom: space.lg },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md },
  levelLabel: { fontSize: 12.5, color: color.ink2, marginBottom: space.sm },
  error: { fontSize: 12.5, color: color.loss, marginTop: space.sm },
});
