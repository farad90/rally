/**
 * Generic tour-step overlay — highlight-free by design (see tours.config.ts's
 * `TourStepPlacement` doc comment for why: no pixel-measured spotlight
 * cutout, an anchored tooltip card near the named UI region instead).
 * Rendered by TourProvider.tsx, one instance at a time, for whichever tour
 * is currently active.
 *
 * RTL: uses only logical layout (no left/right, no manual row-reversal for
 * the Skip/Next action row — plain `flexDirection: 'row'` auto-mirrors the
 * same way ui.tsx's ListRow/Checkbox already document). The step icon +
 * title/body text are ordinary UGC-free localized strings, so they follow
 * normal reading-direction mirroring, not the LtrRow scoreboard convention.
 */
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { color, radius, shadow, space } from '@/theme/tokens';
import { StepDots, useFonts2 } from '@/components/ui';
import type { TourStepDef } from './tours.config';

export function TourStepOverlay({ step, stepIndex, totalSteps, onNext, onSkip }: {
  step: TourStepDef;
  stepIndex: number;
  totalSteps: number;
  onNext: () => void;
  onSkip: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const insets = useSafeAreaInsets();
  const isLast = stepIndex === totalSteps - 1;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onSkip}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            shadow.lift,
            step.placement === 'top' && { top: insets.top + space.lg },
            step.placement === 'bottom' && { bottom: insets.bottom + 84 },
            step.placement === 'center' && styles.cardCenter,
          ]}
        >
          {step.icon ? (
            <View style={styles.iconWrap}>
              <Feather name={step.icon} size={18} color={color.court} />
            </View>
          ) : null}
          <Text style={[styles.title, { fontFamily: f.bodyBold }]}>{t(step.titleKey)}</Text>
          <Text style={[styles.body, { fontFamily: f.body }]}>{t(step.bodyKey)}</Text>
          {totalSteps > 1 ? (
            <View style={styles.dotsWrap}>
              <StepDots count={totalSteps} active={stepIndex} />
            </View>
          ) : null}
          <View style={styles.actions}>
            <Pressable onPress={onSkip} hitSlop={8} style={styles.skipBtn}>
              <Text style={[styles.skipText, { fontFamily: f.bodyMed }]}>{t('tour_skip_btn')}</Text>
            </Pressable>
            <Pressable onPress={onNext} style={styles.nextBtn} hitSlop={4}>
              <Text style={[styles.nextText, { fontFamily: f.bodyBold }]}>
                {isLast ? t('tour_done_btn') : t('tour_next_btn')}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,26,31,0.55)' },
  card: {
    position: 'absolute', start: space.lg, end: space.lg,
    backgroundColor: color.card, borderRadius: radius.card, padding: space.lg,
  },
  cardCenter: { top: '40%' },
  iconWrap: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: color.courtSoft,
    alignItems: 'center', justifyContent: 'center', marginBottom: space.sm,
  },
  title: { fontSize: 16, color: color.ink, marginBottom: space.xs },
  body: { fontSize: 13.5, color: color.ink2, lineHeight: 20 },
  dotsWrap: { marginTop: space.md },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: space.lg, gap: space.sm },
  skipBtn: { paddingVertical: 10, paddingHorizontal: 6 },
  skipText: { fontSize: 13, color: color.ink3 },
  nextBtn: {
    flex: 1, backgroundColor: color.court, borderRadius: radius.btn,
    paddingVertical: 12, alignItems: 'center', justifyContent: 'center', minHeight: 44,
  },
  nextText: { fontSize: 14, color: color.white },
});
