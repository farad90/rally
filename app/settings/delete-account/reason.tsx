/**
 * Delete-account wizard, step 2/5 — reason picker + optional free-text.
 * Writes into the shared draft (src/components/delete-account.tsx); nothing
 * is sent to the server yet — submitDeletionFeedback fires once the user
 * actually commits, on action.tsx (deactivate) or confirm.tsx (full delete).
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Card, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { DELETION_REASON_CODES, DeletionReasonCode, useDeleteAccountDraft } from '@/components/delete-account';
import { color, space } from '@/theme/tokens';

export default function DeleteAccountReason() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const reasonCode = useDeleteAccountDraft((s) => s.reasonCode);
  const reasonText = useDeleteAccountDraft((s) => s.reasonText);
  const setReasonCode = useDeleteAccountDraft((s) => s.setReasonCode);
  const setReasonText = useDeleteAccountDraft((s) => s.setReasonText);

  const reasonLabel = (code: DeletionReasonCode) => t(`delete_account_reason_${code}`);

  return (
    <Screen>
      <StepHeader title={t('delete_account_reason_title')} onBack={() => router.back()} safeTop />

      <Card>
        {DELETION_REASON_CODES.map((code, i) => {
          const on = reasonCode === code;
          return (
            <Pressable
              key={code}
              style={[s.row, i > 0 && s.rowDivider]}
              onPress={() => setReasonCode(code)}
              hitSlop={4}
            >
              <Text style={[s.rowLabel, { fontFamily: f.body }, on && s.rowLabelOn]}>{reasonLabel(code)}</Text>
              {on ? <Feather name="check" size={16} color={color.court} /> : null}
            </Pressable>
          );
        })}
      </Card>

      {reasonCode === 'other' ? (
        <View style={s.textWrap}>
          <TextField
            value={reasonText}
            onChangeText={setReasonText}
            placeholder={t('delete_account_reason_text_placeholder')}
            multiline
          />
        </View>
      ) : null}

      <Btn
        label={t('identifier_continue')}
        kind={reasonCode ? 'ink' : 'ghost'}
        onPress={reasonCode ? () => router.push('/settings/delete-account/action') : undefined}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: space.md, paddingVertical: 14,
  },
  rowDivider: { borderTopWidth: 1, borderTopColor: color.line },
  rowLabel: { fontSize: 14, color: color.ink2, flexShrink: 1 },
  rowLabelOn: { color: color.ink },
  textWrap: { marginTop: space.md },
});
