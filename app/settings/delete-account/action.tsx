/**
 * Delete-account wizard, step 3/5 — choose Deactivate (reversible, no grace
 * period, logs out immediately — reactivates automatically on next login,
 * see api's AuthService.login) vs Full Delete (10-day grace period, goes
 * to confirm.tsx to type the account name). Deactivate commits right here
 * (feedback + the action itself) since there's nothing left to confirm.
 */
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { DeletionAction, useDeleteAccountDraft } from '@/components/delete-account';
import { useAuthStore } from '@/store/auth';
import { ApiError } from '@/api/errors';
import { color, radius, space } from '@/theme/tokens';

export default function DeleteAccountAction() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const action = useDeleteAccountDraft((s) => s.action);
  const setAction = useDeleteAccountDraft((s) => s.setAction);
  const reasonCode = useDeleteAccountDraft((s) => s.reasonCode);
  const reasonText = useDeleteAccountDraft((s) => s.reasonText);
  const resetDraft = useDeleteAccountDraft((s) => s.reset);
  const submitDeletionFeedback = useAuthStore((s) => s.submitDeletionFeedback);
  const deactivateAccount = useAuthStore((s) => s.deactivateAccount);
  const [busy, setBusy] = useState(false);

  const options: Array<{ id: DeletionAction; icon: keyof typeof Feather.glyphMap; titleKey: string; bodyKey: string }> = [
    { id: 'deactivate', icon: 'pause-circle', titleKey: 'delete_account_action_deactivate_title', bodyKey: 'delete_account_action_deactivate_body' },
    { id: 'full_delete', icon: 'trash-2', titleKey: 'delete_account_action_full_delete_title', bodyKey: 'delete_account_action_full_delete_body' },
  ];

  const onDeactivate = () => {
    Alert.alert(t('delete_account_deactivate_confirm_title'), t('delete_account_deactivate_confirm_body'), [
      { text: t('danger_cancel'), style: 'cancel' },
      {
        text: t('delete_account_action_deactivate_title'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            if (reasonCode) {
              await submitDeletionFeedback({ reasonCode, reasonText: reasonText || undefined, action: 'deactivate' });
            }
            await deactivateAccount();
            resetDraft();
          } catch (err) {
            Alert.alert(t('upload_error_title'), err instanceof ApiError ? err.message : t('upload_generic_error'));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const onContinue = () => {
    if (!action || busy) return;
    if (action === 'deactivate') onDeactivate();
    else router.push('/settings/delete-account/confirm');
  };

  return (
    <Screen>
      <StepHeader title={t('delete_account_action_title')} onBack={() => router.back()} safeTop />

      <View style={s.optionsWrap}>
        {options.map((opt) => {
          const on = action === opt.id;
          return (
            <Pressable key={opt.id} style={[s.option, on && s.optionOn]} onPress={() => setAction(opt.id)}>
              <View style={s.optionHead}>
                <Feather name={opt.icon} size={18} color={on ? color.court : color.ink2} />
                <Text style={[s.optionTitle, { fontFamily: f.bodyBold }, on && s.optionTitleOn]}>{t(opt.titleKey)}</Text>
                {on ? <Feather name="check-circle" size={16} color={color.court} /> : null}
              </View>
              <Text style={[s.optionBody, { fontFamily: f.body }]}>{t(opt.bodyKey)}</Text>
            </Pressable>
          );
        })}
      </View>

      <Btn
        label={busy ? '…' : t('identifier_continue')}
        kind={action && !busy ? 'ink' : 'ghost'}
        onPress={action && !busy ? onContinue : undefined}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  optionsWrap: { gap: space.sm, marginTop: space.lg, marginBottom: space.xl },
  option: {
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.card, padding: space.md, gap: 6,
  },
  optionOn: { borderColor: color.court },
  optionHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  optionTitle: { fontSize: 14.5, color: color.ink, flex: 1 },
  optionTitleOn: { color: color.court },
  optionBody: { fontSize: 12.5, color: color.ink2, lineHeight: 18 },
});
