/**
 * Settings -> Language & Region. The 5-language picker relocated from
 * Me (Stage 1) per FRONTEND-DONE.md. Phase 1 — the calendar system is no
 * longer a separate user-facing toggle here: it's derived from locale
 * (getCalendarForLocale, mirrored in api/src/common/user-derived.ts and
 * src/i18n/index.ts) and applied instantly on every language pick, ahead
 * of the PATCH /me round trip which returns the authoritative value.
 */
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Screen, StepHeader, useFonts2 } from '@/components/ui';
import { getCalendarForLocale, LOCALES, LocaleId, setCalendarSystem, setLocale } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { color, radius, shadow, space } from '@/theme/tokens';

export default function SettingsLanguage() {
  const { t, i18n } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const [, force] = useState(0);
  const setUserLocale = useAuthStore((s) => s.setUserLocale);

  const pick = async (id: LocaleId) => {
    const needsReload = await setLocale(id);
    setCalendarSystem(getCalendarForLocale(id));
    setUserLocale(id);
    force((n) => n + 1);
    if (needsReload) {
      Alert.alert('Rally', t('restart_needed'));
    }
  };

  return (
    <Screen>
      <StepHeader title={t('settings_section_language')} onBack={() => router.back()} safeTop />

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('language')}</Text>
      <View style={s.langWrap}>
        {(Object.keys(LOCALES) as LocaleId[]).map((id) => {
          const L = LOCALES[id];
          const on = i18n.language === id;
          return (
            <Pressable key={id} onPress={() => pick(id)} style={[s.lang, shadow.card, on && s.langOn]}>
              <Text style={[s.langCode, on && s.langCodeOn]}>{L.code}</Text>
              <Text style={[s.langLabel, on && s.langLabelOn]}>{L.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  section: { fontSize: 13, color: color.ink2, marginTop: space.lg, marginBottom: space.sm },
  langWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  lang: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.chip, paddingVertical: 8, paddingHorizontal: 14,
  },
  langOn: { backgroundColor: color.ink, borderColor: color.ink },
  langCode: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 10, color: color.ink3, letterSpacing: 0.5 },
  langCodeOn: { color: color.ball },
  langLabel: { fontSize: 13, color: color.ink2 },
  langLabelOn: { color: color.white },
});
