/**
 * Me — Stage 1 ships the real language switcher (the feature of this stage).
 * Profile identity, stats, roles arrive in Stage 3.
 */
import React, { useState } from 'react';
import { Alert, DevSettings, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen, ScreenTitle, StagePlaceholder } from '@/components/ui';
import { ProfileScreen } from '@/components/profile';
import { color, fontsFor, radius, shadow } from '@/theme/tokens';
import { LOCALES, LocaleId, currentLocale, setLocale } from '@/i18n';

export default function Me() {
  const { t, i18n } = useTranslation();
  const [, force] = useState(0);
  const f = fontsFor(currentLocale().script);

  const pick = async (id: LocaleId) => {
    const needsReload = await setLocale(id);
    force((n) => n + 1);
    if (needsReload) {
      // Dev: DevSettings.reload() applies the RTL flip immediately.
      // Production builds: the flip applies on next app launch (standard RN behavior);
      // when OTA updates are added later, swap this for expo-updates reloadAsync().
      Alert.alert('Rally', t('restart_needed'), [
        { text: 'OK', onPress: () => { try { DevSettings.reload(); } catch {} } },
      ]);
    }
  };

  return (
    <Screen>
      <ScreenTitle>{t('tab_me')}</ScreenTitle>
      <ProfileScreen />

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

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('me_settings')}</Text>
      <StagePlaceholder />
    </Screen>
  );
}

const s = StyleSheet.create({
  section: { fontSize: 13, color: color.ink2, marginTop: 16, marginBottom: 10 },
  langWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
