/**
 * Settings -> Account. Name edit, avatar edit (mock — no image picker
 * wired yet), and the three linked-method rows (Email/Mobile/Telegram),
 * each Link/Unlink calling the src/store/auth.ts actions. At least one
 * method must stay linked — unlinkAuthMethod() returns false and this
 * screen surfaces account_unlink_last_error instead of removing it.
 */
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Avatar, Btn, Card, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { AuthMethodType, useAuthStore } from '@/store/auth';
import { color, space } from '@/theme/tokens';

const METHODS: AuthMethodType[] = ['email', 'mobile', 'telegram'];

export default function SettingsAccount() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const updateName = useAuthStore((s) => s.updateName);
  const updateAvatar = useAuthStore((s) => s.updateAvatar);
  const unlinkAuthMethod = useAuthStore((s) => s.unlinkAuthMethod);

  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(user?.name ?? '');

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

  const onChangeAvatar = () => {
    // MOCK — no real image picker in this stage; cycles back to initials
    // so "avatar (edit, overrides avatarSource)" is demonstrably possible.
    updateAvatar('initials', null);
  };

  const onSaveName = () => {
    if (name.trim()) updateName(name.trim());
    setEditingName(false);
  };

  return (
    <Screen>
      <StepHeader title={t('settings_section_account')} onBack={() => router.back()} />

      <View style={s.avatarRow}>
        <Avatar initials={user?.initials ?? '?'} tone={user?.tone ?? 'a1'} size={64} />
        <Pressable onPress={onChangeAvatar} hitSlop={10}>
          <Text style={[s.avatarEdit, { fontFamily: f.bodyMed }]}>{t('account_avatar_label')} · {t('account_edit_name')}</Text>
        </Pressable>
      </View>

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('name_label')}</Text>
      <Card>
        {editingName ? (
          <View style={s.editWrap}>
            <TextField value={name} onChangeText={setName} autoCapitalize="words" />
            <Btn label={t('identifier_continue')} kind={name.trim() ? 'court' : 'ghost'} onPress={onSaveName} />
          </View>
        ) : (
          <Pressable style={s.row} onPress={() => setEditingName(true)} hitSlop={4}>
            <Text style={[s.rowLabel, { fontFamily: f.body }]}>{user?.name}</Text>
            <Text style={[s.rowAction, { fontFamily: f.bodyMed }]}>{t('account_edit_name')}</Text>
          </Pressable>
        )}
      </Card>

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('account_linked_methods')}</Text>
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
    </Screen>
  );
}

const s = StyleSheet.create({
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  avatarEdit: { fontSize: 13, color: color.court },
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
