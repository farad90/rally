/**
 * Language confirmation — the very first screen, before any auth UI
 * (i18n doc §3, CLAUDE.md Stage 6 deliverable 2). i18n already boots with
 * the detected device locale (src/i18n/index.ts `lng: detectInitialLocale()`),
 * so every string on this screen already renders in that language with no
 * extra plumbing. Shown once — app/_layout.tsx gates this screen on
 * `hasSeenLanguageScreen`, cleared by markLanguageScreenSeen().
 */
import React, { useState } from 'react';
import { Alert, DevSettings, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, useFonts2 } from '@/components/ui';
import { color, shadow, space } from '@/theme/tokens';
import { detectInitialLocale, LOCALES, LocaleId, setLocale } from '@/i18n';
import { useAuthStore } from '@/store/auth';

export default function LangConfirm() {
  const { t } = useTranslation();
  const f = useFonts2();
  const insets = useSafeAreaInsets();
  const markSeen = useAuthStore((s) => s.markLanguageScreenSeen);
  const [showPicker, setShowPicker] = useState(false);
  const detected = LOCALES[detectInitialLocale()];

  // app/_layout.tsx's own effect re-resolves the active screen whenever the
  // active Stack.Protected group changes (see its comment for the full
  // story) — this screen only needs to flip the flag.
  const pick = async (id: LocaleId) => {
    const needsReload = await setLocale(id);
    if (needsReload) {
      Alert.alert('Rally', t('restart_needed'), [
        { text: 'OK', onPress: () => { try { DevSettings.reload(); } catch {} finally { markSeen(); } } },
      ]);
      return;
    }
    markSeen();
  };

  return (
    <View style={[s.wrap, { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xl }]}>
      <View style={{ flex: 1 }} />

      <View style={s.wordmarkRow}>
        <Text style={s.wordmark}>Rally</Text>
        <View style={s.ballDot} />
      </View>

      <Text style={[s.big, { fontFamily: f.display }]}>{detected.label}</Text>

      <View style={{ flex: 1 }} />

      {showPicker ? (
        <View style={s.langWrap}>
          {(Object.keys(LOCALES) as LocaleId[]).map((id) => {
            const L = LOCALES[id];
            return (
              <Pressable key={id} onPress={() => pick(id)} style={[s.langChip, shadow.card]}>
                <Text style={[s.langCode]}>{L.code}</Text>
                <Text style={[s.langLabel, { fontFamily: f.body }]}>{L.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <>
          <Btn label={t('lang_confirm_continue', { language: detected.label })} onPress={() => pick(detected.id)} />
          <Pressable onPress={() => setShowPicker(true)} style={s.linkBtn} hitSlop={10}>
            <Text style={[s.link, { fontFamily: f.bodyMed }]}>{t('lang_confirm_other')}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.xl },
  wordmarkRow: { flexDirection: 'row', alignItems: 'flex-end', alignSelf: 'center', marginBottom: space.xxl },
  wordmark: { fontFamily: 'Archivo_800ExtraBold', fontSize: 28, color: color.ink, letterSpacing: -0.5 },
  ballDot: {
    width: 12, height: 12, borderRadius: 6, backgroundColor: color.ball,
    borderWidth: 2, borderColor: color.ink, marginStart: 4, marginBottom: 5,
  },
  big: { fontSize: 34, color: color.ink, textAlign: 'center', letterSpacing: -0.6 },
  linkBtn: { alignSelf: 'center', marginTop: space.lg, padding: space.sm },
  link: { fontSize: 13.5, color: color.ink2, textDecorationLine: 'underline' },
  langWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' },
  langChip: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16,
  },
  langCode: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 10.5, color: color.ink3, letterSpacing: 0.5 },
  langLabel: { fontSize: 14, color: color.ink },
});
