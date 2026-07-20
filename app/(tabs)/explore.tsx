import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen, ScreenTitle } from '@/components/ui';
import { color, fontsFor, radius } from '@/theme/tokens';
import { currentLocale } from '@/i18n';

export default function Discover() {
  const { t } = useTranslation();
  const f = fontsFor(currentLocale().script);
  return (
    <Screen>
      <ScreenTitle>{t('tab_discover')}</ScreenTitle>
      <View style={s.soon}>
        <Text style={[s.soonText, { fontFamily: f.bodyBold }]}>{t('coming_soon')}</Text>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  soon: {
    alignSelf: 'flex-start', backgroundColor: color.amberSoft,
    borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 14,
  },
  soonText: { color: color.amber, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.8 },
});
