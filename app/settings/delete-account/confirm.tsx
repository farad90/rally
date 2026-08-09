/**
 * Delete-account wizard, step 4/5 — only reached for the full-delete path.
 * Requires typing the account's exact `name` (Rally has no separate
 * username field — see api's AccountDeletionService, ANONYMIZED_NAME
 * comment) to arm the final destructive button. Submits feedback +
 * request-deletion together, then hands off to done.tsx.
 */
import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Btn, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { useDeleteAccountDraft } from '@/components/delete-account';
import { useAuthStore } from '@/store/auth';
import { ApiError } from '@/api/errors';
import { color, space } from '@/theme/tokens';

export default function DeleteAccountConfirm() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const submitDeletionFeedback = useAuthStore((s) => s.submitDeletionFeedback);
  const requestAccountDeletion = useAuthStore((s) => s.requestAccountDeletion);
  const reasonCode = useDeleteAccountDraft((s) => s.reasonCode);
  const reasonText = useDeleteAccountDraft((s) => s.reasonText);
  const resetDraft = useDeleteAccountDraft((s) => s.reset);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const matches = user?.name != null && text === user.name;

  const onDelete = async () => {
    if (!matches || busy) return;
    setBusy(true);
    try {
      if (reasonCode) {
        await submitDeletionFeedback({ reasonCode, reasonText: reasonText || undefined, action: 'full_delete' });
      }
      await requestAccountDeletion(text);
      resetDraft();
      router.replace('/settings/delete-account/done');
    } catch (err) {
      Alert.alert(t('upload_error_title'), err instanceof ApiError ? err.message : t('upload_generic_error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <StepHeader title={t('delete_account_confirm_title')} onBack={() => router.back()} safeTop />

      <Text style={[s.body, { fontFamily: f.body }]}>
        {t('delete_account_confirm_instruction', { name: user?.name ?? '' })}
      </Text>

      <View style={s.fieldWrap}>
        <TextField value={text} onChangeText={setText} autoCapitalize="none" />
      </View>

      <Btn
        label={busy ? '…' : t('delete_account_confirm_action')}
        kind={matches && !busy ? 'danger' : 'ghost'}
        onPress={matches && !busy ? onDelete : undefined}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  body: { fontSize: 14, color: color.ink, lineHeight: 21, marginTop: space.lg, marginBottom: space.md },
  fieldWrap: { marginBottom: space.xl },
});
