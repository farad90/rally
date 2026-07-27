/**
 * Language confirmation — the very first screen, before any auth UI
 * (i18n doc §3, CLAUDE.md Stage 6 deliverable 2). i18n already boots with
 * the detected device locale (src/i18n/index.ts `lng: detectInitialLocale()`),
 * so every string on this screen already renders in that language with no
 * extra plumbing. Shown once — app/_layout.tsx gates this screen on
 * `hasSeenLanguageScreen`, cleared by markLanguageScreenSeen(). Afterwards,
 * language can still be changed quickly from anywhere via the inline
 * LanguageSwitcher popover (src/components/ui.tsx) — no need to route back
 * to this full screen.
 */
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Btn, useFonts2 } from '@/components/ui';
import { color, radius, shadow, space } from '@/theme/tokens';
import { detectInitialLocale, LOCALES, LocaleId, setLocale } from '@/i18n';
import { useAuthStore } from '@/store/auth';

export default function LangConfirm() {
  const { t, i18n } = useTranslation();
  const f = useFonts2();
  const insets = useSafeAreaInsets();
  const markSeen = useAuthStore((s) => s.markLanguageScreenSeen);

  const activeId = (i18n.language as LocaleId) in LOCALES ? (i18n.language as LocaleId) : detectInitialLocale();
  const [selected, setSelected] = useState<LocaleId>(activeId);

  const choose = async (id: LocaleId) => {
    setSelected(id);
    const needsReload = await setLocale(id);
    if (needsReload) {
      Alert.alert('Rally', t('restart_needed'));
    }
  };

  return (
    <View style={[s.wrap, { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xl }]}>
      <View style={{ flex: 1 }} />

      <View style={s.wordmarkRow}>
        <Text style={s.wordmark}>Rally</Text>
        <View style={s.ballDot} />
      </View>

      <Text style={[s.big, { fontFamily: f.display }]}>{LOCALES[selected].label}</Text>

      <View style={{ flex: 1 }} />

      <View style={[s.list, shadow.card]}>
        {(Object.keys(LOCALES) as LocaleId[]).map((id, i) => {
          const L = LOCALES[id];
          const on = id === selected;
          return (
            <Pressable key={id} onPress={() => choose(id)} style={[s.row, i > 0 && s.rowDivider]}>
              <View style={s.rowMain}>
                <Text style={[s.rowCode, on && s.rowCodeOn]}>{L.code}</Text>
                <Text
                  style={[
                    s.rowLabel,
                    { fontFamily: on ? f.bodyBold : f.body, writingDirection: L.dir },
                    on && s.rowLabelOn,
                  ]}
                  numberOfLines={1}
                >
                  {L.label}
                </Text>
              </View>
              {on ? <Feather name="check" size={18} color={color.court} /> : null}
            </Pressable>
          );
        })}
      </View>

      <Btn label={t('lang_confirm_continue', { language: LOCALES[selected].label })} onPress={markSeen} />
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
  list: {
    backgroundColor: color.card, borderRadius: radius.card, borderWidth: 1, borderColor: color.line,
    overflow: 'hidden', marginBottom: space.lg,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 14, paddingHorizontal: space.md,
  },
  rowDivider: { borderTopWidth: 1, borderTopColor: color.line },
  rowMain: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowCode: {
    fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 11, color: color.ink3, letterSpacing: 0.5, minWidth: 26,
  },
  rowCodeOn: { color: color.court },
  rowLabel: { fontSize: 15, color: color.ink2 },
  rowLabelOn: { color: color.ink },
});
