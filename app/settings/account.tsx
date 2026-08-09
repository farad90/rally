/**
 * Settings -> Account. Linked-method rows (Email/Mobile/Telegram, each
 * Link/Unlink calling the src/store/auth.ts actions — at least one method
 * must stay linked, unlinkAuthMethod() returns false and this screen
 * surfaces account_unlink_last_error instead of removing it) and social
 * links. Name/username/avatar/cover/bio/sports moved to the new
 * app/profile/edit.tsx (Rally UX/Product PRD Phase 4 — Edit Profile
 * consolidates everything about how the profile LOOKS into one screen;
 * this one stays for account/privacy mechanics).
 */
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Btn, Card, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { AuthMethodType, useAuthStore } from '@/store/auth';
import { color, space } from '@/theme/tokens';

// Mobile deferred to v2 (see src/components/auth.tsx's AuthMethodButtons
// doc comment) — not offered as a linkable method here either, so a user
// can't end up with a mobile AuthMethod whose OTP silently never arrives.
const METHODS: AuthMethodType[] = ['email', 'telegram'];

export default function SettingsAccount() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const setSocialLinks = useAuthStore((s) => s.setSocialLinks);
  const unlinkAuthMethod = useAuthStore((s) => s.unlinkAuthMethod);

  const [instagramHandle, setInstagramHandle] = useState(user?.instagramHandle ?? '');
  const [whatsappNumber, setWhatsappNumber] = useState(user?.whatsappNumber ?? '');
  const [telegramUsername, setTelegramUsername] = useState(user?.telegramUsername ?? '');
  const [socialBusy, setSocialBusy] = useState(false);

  const methodLabel = (type: AuthMethodType) =>
    type === 'email' ? t('account_method_email') : type === 'mobile' ? t('account_method_mobile') : t('account_method_telegram');

  const onLink = (type: AuthMethodType) => {
    if (type === 'telegram') router.push({ pathname: '/telegram-connect', params: { mode: 'link' } });
    else router.push({ pathname: '/identifier', params: { mode: 'link', method: type } });
  };

  const onUnlink = async (type: AuthMethodType) => {
    try {
      const ok = await unlinkAuthMethod(type);
      if (!ok) Alert.alert(t('account_unlink_last_error'));
    } catch {
      // network errors are already toasted by the api client
    }
  };

  const onSaveSocialLinks = async () => {
    setSocialBusy(true);
    try {
      await setSocialLinks({
        instagramHandle: instagramHandle.trim(),
        whatsappNumber: whatsappNumber.trim(),
        telegramUsername: telegramUsername.trim(),
      });
    } finally {
      setSocialBusy(false);
    }
  };

  return (
    <Screen>
      <StepHeader title={t('settings_section_account')} onBack={() => router.back()} safeTop />

      <Text style={[s.section, { fontFamily: f.bodyBold, marginTop: 0 }]}>{t('account_linked_methods')}</Text>
      <Card>
        {METHODS.map((type, i) => {
          const linked = user?.authMethods.find((m) => m.type === type);
          return (
            <View key={type} style={[s.row, i > 0 && s.rowDivider]}>
              <View style={{ flex: 1 }}>
                <Text style={[s.rowLabel, { fontFamily: f.body }]}>{methodLabel(type)}</Text>
                <Text style={[s.rowValue, { fontFamily: f.body }]}>{linked ? linked.identifier : t('account_not_linked')}</Text>
              </View>
              <Pressable onPress={() => (linked ? onUnlink(type) : onLink(type))} hitSlop={10}>
                <Text style={[s.rowAction, { fontFamily: f.bodyMed }, linked && s.rowActionDanger]}>
                  {linked ? t('account_unlink_btn') : t('account_link_btn')}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </Card>

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('settings_social_title')}</Text>
      <Card>
        <View style={s.editWrap}>
          <TextField value={instagramHandle} onChangeText={setInstagramHandle} placeholder={t('social_instagram_label')} autoCapitalize="none" />
          <TextField value={whatsappNumber} onChangeText={setWhatsappNumber} placeholder={t('social_whatsapp_label')} keyboardType="phone-pad" />
          <TextField value={telegramUsername} onChangeText={setTelegramUsername} placeholder={t('social_telegram_label')} autoCapitalize="none" />
          <Btn label={socialBusy ? '…' : t('confirm_dialog_confirm')} kind="court" onPress={socialBusy ? undefined : onSaveSocialLinks} />
        </View>
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  section: { fontSize: 13, color: color.ink2, marginTop: space.md, marginBottom: space.sm },
  editWrap: { padding: space.md, gap: space.sm },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: space.md, paddingVertical: 14,
  },
  rowDivider: { borderTopWidth: 1, borderTopColor: color.line },
  rowLabel: { fontSize: 14, color: color.ink },
  rowValue: { fontSize: 12.5, color: color.ink3, marginTop: 2 },
  rowAction: { fontSize: 13, color: color.court },
  rowActionDanger: { color: color.loss },
});
