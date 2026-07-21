/**
 * Settings -> Language & Region. The 5-language picker relocated from
 * Me (Stage 1) per FRONTEND-DONE.md, plus the calendar-system override
 * (i18n doc §3/§5) wired into fmtDate's -u-ca- extension via
 * setCalendarSystemPref() — not just a display toggle.
 */
import React, { useState } from 'react';
import { Alert, DevSettings, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Card, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { LOCALES, LocaleId, setLocale } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { color, radius, shadow, space } from '@/theme/tokens';

export default function SettingsLanguage() {
  const { t, i18n } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const [, force] = useState(0);
  const user = useAuthStore((s) => s.user);
  const setUserLocale = useAuthStore((s) => s.setUserLocale);
  const setCalendarSystemPref = useAuthStore((s) => s.setCalendarSystemPref);

  const pick = async (id: LocaleId) => {
    const needsReload = await setLocale(id);
    setUserLocale(id);
    force((n) => n + 1);
    if (needsReload) {
      Alert.alert('Rally', t('restart_needed'), [
        { text: 'OK', onPress: () => { try { DevSettings.reload(); } catch {} } },
      ]);
    }
  };

  const jalali = user?.calendarSystem === 'jalali';

  return (
    <Screen>
      <StepHeader title={t('settings_section_language')} onBack={() => router.back()} />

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

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('settings_calendar_title')}</Text>
      <Card>
        <Pressable style={s.calRow} onPress={() => setCalendarSystemPref('gregorian')} hitSlop={4}>
          <Text style={[s.calLabel, { fontFamily: f.body }, !jalali && s.calLabelOn]}>{t('settings_calendar_gregorian')}</Text>
          {!jalali ? <Feather name="check" size={16} color={color.court} /> : null}
        </Pressable>
        <Pressable style={[s.calRow, s.calRowDivider]} onPress={() => setCalendarSystemPref('jalali')} hitSlop={4}>
          <Text style={[s.calLabel, { fontFamily: f.body }, jalali && s.calLabelOn]}>{t('settings_calendar_jalali')}</Text>
          {jalali ? <Feather name="check" size={16} color={color.court} /> : null}
        </Pressable>
      </Card>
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
  calRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, paddingVertical: 14 },
  calRowDivider: { borderTopWidth: 1, borderTopColor: color.line },
  calLabel: { fontSize: 14, color: color.ink2 },
  calLabelOn: { color: color.ink },
});
