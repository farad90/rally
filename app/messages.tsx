/**
 * Messages — v2 IA stub. Full inbox/dm/competition-chat system ships in
 * Stage 4 (src/components/chat.tsx); this is just the modal entry point
 * the TopBar's Messages icon needs to route to today.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { StagePlaceholder, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';

export default function Messages() {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View style={s.sheet}>
      <View style={s.handle} />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('messages_title')}</Text>
      <StagePlaceholder />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  title: { fontSize: 19, color: color.ink, marginBottom: space.md },
});
