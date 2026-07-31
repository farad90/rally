/**
 * Cross-platform confirm dialog — stage 8.9. `Alert.alert`'s confirmation
 * step (used by the box-league close-cycle, community-leave, and ladder
 * challenge-confirm flows) doesn't fire on React Native Web, a
 * pre-existing, documented, app-wide gap with no prior workaround
 * anywhere in the codebase. This is the first surface that genuinely
 * needs a working confirm on web too, so it's a plain RN `Modal`
 * (renders correctly on web, unlike `Alert.alert`) instead. Scoped to
 * this stage's new surfaces only (registration leave/withdraw, dispute,
 * organizer override) — the three pre-existing `Alert.alert` call sites
 * are left untouched, per the stage brief's scope guard.
 */
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFonts2 } from './ui';
import { color, radius, space } from '@/theme/tokens';

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  destructive,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={cd.backdrop} onPress={onCancel}>
        <Pressable style={cd.card} onPress={(e) => e.stopPropagation()} accessibilityViewIsModal accessibilityRole="none">
          <Text style={[cd.title, { fontFamily: f.display }]} accessibilityRole="header">{title}</Text>
          {message ? <Text style={[cd.message, { fontFamily: f.body }]}>{message}</Text> : null}
          <View style={cd.row}>
            <Pressable
              style={[cd.btn, cd.btnGhost]}
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel={t('danger_cancel')}
            >
              <Text style={[cd.btnText, { fontFamily: f.bodyBold, color: color.ink }]}>{t('danger_cancel')}</Text>
            </Pressable>
            <Pressable
              style={[cd.btn, { backgroundColor: destructive ? color.loss : color.court }]}
              onPress={onConfirm}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel ?? t('confirm_dialog_confirm')}
            >
              <Text style={[cd.btnText, { fontFamily: f.bodyBold, color: color.white }]}>
                {confirmLabel ?? t('confirm_dialog_confirm')}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const cd = StyleSheet.create({
  backdrop: {
    flex: 1, backgroundColor: 'rgba(16,22,27,0.5)',
    alignItems: 'center', justifyContent: 'center', padding: space.lg,
  },
  card: {
    width: '100%', maxWidth: 360, backgroundColor: color.paper,
    borderRadius: radius.card, padding: space.lg,
  },
  title: { fontSize: 17, color: color.ink, marginBottom: space.xs },
  message: { fontSize: 13, color: color.ink2, marginBottom: space.md },
  row: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  btn: { flex: 1, borderRadius: radius.btn, paddingVertical: 12, alignItems: 'center' },
  btnGhost: { backgroundColor: color.card, borderWidth: 1, borderColor: color.line },
  btnText: { fontSize: 13.5 },
});
