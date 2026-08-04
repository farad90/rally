/**
 * Settings -> Account. Name edit, real avatar/cover-photo upload (Phase 1
 * — replaces the old `// MOCK — no image picker wired yet` stand-in via
 * src/lib/imagePicker.ts + the store's uploadAvatar/uploadCoverPhoto),
 * social links, and the three linked-method rows (Email/Mobile/Telegram),
 * each Link/Unlink calling the src/store/auth.ts actions. At least one
 * method must stay linked — unlinkAuthMethod() returns false and this
 * screen surfaces account_unlink_last_error instead of removing it.
 */
import React, { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Avatar, Btn, Card, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { ImageCropModal } from '@/components/ImageCropModal';
import { AuthMethodType, useAuthStore } from '@/store/auth';
import { ApiError } from '@/api/errors';
import { pickImage } from '@/lib/imagePicker';
import { color, radius, space } from '@/theme/tokens';

// Mobile deferred to v2 (see src/components/auth.tsx's AuthMethodButtons
// doc comment) — not offered as a linkable method here either, so a user
// can't end up with a mobile AuthMethod whose OTP silently never arrives.
const METHODS: AuthMethodType[] = ['email', 'telegram'];

export default function SettingsAccount() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const updateName = useAuthStore((s) => s.updateName);
  const uploadAvatar = useAuthStore((s) => s.uploadAvatar);
  const uploadCoverPhoto = useAuthStore((s) => s.uploadCoverPhoto);
  const setSocialLinks = useAuthStore((s) => s.setSocialLinks);
  const unlinkAuthMethod = useAuthStore((s) => s.unlinkAuthMethod);

  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [cropTarget, setCropTarget] = useState<'avatar' | 'cover' | null>(null);
  const [cropSourceUri, setCropSourceUri] = useState<string | null>(null);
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

  const pickErrorMessage = (error: 'permission' | 'type' | 'size') =>
    error === 'permission' ? t('image_picker_permission_denied')
      : error === 'type' ? t('image_picker_invalid_type')
      : t('image_picker_too_large');

  const onChangeAvatar = async () => {
    const picked = await pickImage();
    if (!picked.ok) {
      if (picked.error !== 'cancelled') Alert.alert(t('upload_error_title'), pickErrorMessage(picked.error));
      return;
    }
    setCropTarget('avatar');
    setCropSourceUri(picked.image.uri);
  };

  const onChangeCover = async () => {
    const picked = await pickImage();
    if (!picked.ok) {
      if (picked.error !== 'cancelled') Alert.alert(t('upload_error_title'), pickErrorMessage(picked.error));
      return;
    }
    setCropTarget('cover');
    setCropSourceUri(picked.image.uri);
  };

  const onCropCancel = () => {
    setCropTarget(null);
    setCropSourceUri(null);
  };

  const onCropConfirm = async (croppedUri: string) => {
    const target = cropTarget;
    setCropTarget(null);
    setCropSourceUri(null);
    if (!target) return;
    const setBusy = target === 'avatar' ? setAvatarBusy : setCoverBusy;
    const upload = target === 'avatar' ? uploadAvatar : uploadCoverPhoto;
    setBusy(true);
    try {
      await upload(croppedUri, 'image/jpeg', `${target}-${Date.now()}.jpg`);
    } catch (err) {
      Alert.alert(t('upload_error_title'), err instanceof ApiError ? err.message : t('upload_generic_error'));
    } finally {
      setBusy(false);
    }
  };

  const onSaveName = () => {
    if (name.trim()) updateName(name.trim());
    setEditingName(false);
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
      <StepHeader title={t('settings_section_account')} onBack={() => router.back()} />

      <View style={s.coverPreview}>
        {user?.coverPhotoUrl ? <Image source={{ uri: user.coverPhotoUrl }} style={s.coverImage} /> : <View style={s.coverPlaceholder} />}
        <Pressable onPress={coverBusy ? undefined : onChangeCover} hitSlop={10} style={s.coverEditBtn}>
          <Text style={[s.coverEditText, { fontFamily: f.bodyMed }]}>{coverBusy ? '…' : t('account_cover_label')}</Text>
        </Pressable>
      </View>

      <View style={s.avatarRow}>
        <Avatar initials={user?.initials ?? '?'} tone={user?.tone ?? 'a1'} size={64} photoUrl={user?.avatarUrl} />
        <Pressable onPress={avatarBusy ? undefined : onChangeAvatar} hitSlop={10}>
          <Text style={[s.avatarEdit, { fontFamily: f.bodyMed }]}>{avatarBusy ? '…' : `${t('account_avatar_label')} · ${t('account_edit_name')}`}</Text>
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

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('settings_social_title')}</Text>
      <Card>
        <View style={s.editWrap}>
          <TextField value={instagramHandle} onChangeText={setInstagramHandle} placeholder={t('social_instagram_label')} autoCapitalize="none" />
          <TextField value={whatsappNumber} onChangeText={setWhatsappNumber} placeholder={t('social_whatsapp_label')} keyboardType="phone-pad" />
          <TextField value={telegramUsername} onChangeText={setTelegramUsername} placeholder={t('social_telegram_label')} autoCapitalize="none" />
          <Btn label={socialBusy ? '…' : t('confirm_dialog_confirm')} kind="court" onPress={socialBusy ? undefined : onSaveSocialLinks} />
        </View>
      </Card>

      <ImageCropModal
        visible={cropTarget !== null}
        uri={cropSourceUri}
        shape={cropTarget === 'cover' ? 'cover' : 'square'}
        onCancel={onCropCancel}
        onConfirm={onCropConfirm}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  coverPreview: { height: 110, borderRadius: radius.card, overflow: 'hidden', marginBottom: space.md, backgroundColor: color.court },
  coverImage: { width: '100%', height: '100%' },
  coverPlaceholder: { flex: 1, backgroundColor: color.court },
  coverEditBtn: { position: 'absolute', bottom: space.sm, end: space.sm, backgroundColor: color.card, borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 12 },
  coverEditText: { fontSize: 12.5, color: color.court },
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
