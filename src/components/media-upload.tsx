/**
 * Reusable Instagram-style avatar/cover upload. Wraps the pick → crop
 * (ImageCropModal) → upload → busy/error flow that used to be duplicated,
 * near-verbatim, between app/settings/account.tsx and
 * app/(onboarding)/photo.tsx — both now just pass the current photoUrl and
 * the store's own uploadAvatar/uploadCoverPhoto action; everything else
 * (picking, cropping, the busy spinner, error alerts) lives here once.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Feather } from '@expo/vector-icons';
import { Avatar } from './ui';
import { ImageCropModal } from './ImageCropModal';
import { pickImage } from '@/lib/imagePicker';
import { ApiError } from '@/api/errors';
import { color, radius, space } from '@/theme/tokens';

type UploadFn = (uri: string, mimeType: string, fileName: string) => Promise<void>;

function usePickCropUpload(kind: 'avatar' | 'cover', upload: UploadFn, onUploaded?: () => void) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [cropSourceUri, setCropSourceUri] = useState<string | null>(null);

  const pickErrorMessage = (error: 'permission' | 'type' | 'size') =>
    error === 'permission' ? t('image_picker_permission_denied')
      : error === 'type' ? t('image_picker_invalid_type')
      : t('image_picker_too_large');

  const onPress = async () => {
    if (busy) return;
    const picked = await pickImage();
    if (!picked.ok) {
      if (picked.error !== 'cancelled') Alert.alert(t('upload_error_title'), pickErrorMessage(picked.error));
      return;
    }
    setCropSourceUri(picked.image.uri);
  };

  const onCropCancel = () => setCropSourceUri(null);

  const onCropConfirm = async (croppedUri: string) => {
    setCropSourceUri(null);
    setBusy(true);
    try {
      await upload(croppedUri, 'image/jpeg', `${kind}-${Date.now()}.jpg`);
      onUploaded?.();
    } catch (err) {
      Alert.alert(t('upload_error_title'), err instanceof ApiError ? err.message : t('upload_generic_error'));
    } finally {
      setBusy(false);
    }
  };

  return { busy, cropSourceUri, onPress, onCropCancel, onCropConfirm };
}

export interface AvatarUploadProps {
  photoUrl?: string | null;
  initials: string;
  tone?: string;
  size?: number;
  upload: UploadFn;
  /** Fires after a successful upload + store update — e.g. onboarding
   *  mirrors the fresh avatarUrl into its own draft store here. */
  onUploaded?: () => void;
  /** Corner the camera edit-badge renders in. Defaults to 'end'; onboarding
   *  passes 'start' since it already shows a Telegram-source badge at 'end'. */
  badgeCorner?: 'end' | 'start';
}

/** Circular avatar with a tappable camera badge — picks, crops (circular
 *  frame, pinch/pan/slider zoom), and uploads in one self-contained
 *  component. No external busy state or crop-modal wiring needed. */
export function AvatarUpload({ photoUrl, initials, tone, size = 84, upload, onUploaded, badgeCorner = 'end' }: AvatarUploadProps) {
  const { t } = useTranslation();
  const { busy, cropSourceUri, onPress, onCropCancel, onCropConfirm } = usePickCropUpload('avatar', upload, onUploaded);
  const badgeSize = Math.max(24, Math.round(size * 0.32));

  return (
    <View style={{ width: size, height: size }}>
      <Avatar initials={initials} tone={tone} size={size} photoUrl={photoUrl} />
      <Pressable
        onPress={onPress}
        disabled={busy}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('a11y_change_avatar')}
        style={[
          s.badge,
          { width: badgeSize, height: badgeSize, borderRadius: badgeSize / 2 },
          badgeCorner === 'end' ? { end: -2, bottom: -2 } : { start: -2, bottom: -2 },
        ]}
      >
        {busy
          ? <ActivityIndicator size="small" color={color.white} />
          : <Feather name="camera" size={Math.round(badgeSize * 0.5)} color={color.white} />}
      </Pressable>

      <ImageCropModal
        visible={cropSourceUri !== null}
        uri={cropSourceUri}
        shape="square"
        onCancel={onCropCancel}
        onConfirm={onCropConfirm}
      />
    </View>
  );
}

export interface CoverUploadProps {
  photoUrl?: string | null;
  upload: UploadFn;
  onUploaded?: () => void;
  height?: number;
}

/** Full-width cover strip with a tappable camera badge — picks, crops
 *  (rectangular frame, pinch/pan/slider zoom), and uploads in one
 *  self-contained component. Falls back to the same court-pattern
 *  placeholder as an unset cover if the current photoUrl fails to load. */
export function CoverUpload({ photoUrl, upload, onUploaded, height = 110 }: CoverUploadProps) {
  const { t } = useTranslation();
  const { busy, cropSourceUri, onPress, onCropCancel, onCropConfirm } = usePickCropUpload('cover', upload, onUploaded);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showPhoto = !!photoUrl && photoUrl !== failedUrl;

  return (
    <View style={[s.cover, { height }]}>
      {showPhoto
        ? <Image source={{ uri: photoUrl as string }} style={s.coverImage} onError={() => setFailedUrl(photoUrl as string)} />
        : <View style={s.coverPlaceholder} />}
      <Pressable
        onPress={onPress}
        disabled={busy}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('a11y_change_cover')}
        style={s.coverEditBtn}
      >
        {busy
          ? <ActivityIndicator size="small" color={color.court} />
          : <Feather name="camera" size={14} color={color.court} />}
      </Pressable>

      <ImageCropModal
        visible={cropSourceUri !== null}
        uri={cropSourceUri}
        shape="cover"
        onCancel={onCropCancel}
        onConfirm={onCropConfirm}
      />
    </View>
  );
}

const s = StyleSheet.create({
  badge: {
    position: 'absolute',
    backgroundColor: color.court,
    borderWidth: 2,
    borderColor: color.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cover: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: color.court },
  coverImage: { width: '100%', height: '100%' },
  coverPlaceholder: { flex: 1, backgroundColor: color.court },
  coverEditBtn: {
    position: 'absolute', bottom: space.sm, end: space.sm,
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: color.card, alignItems: 'center', justifyContent: 'center',
  },
});
