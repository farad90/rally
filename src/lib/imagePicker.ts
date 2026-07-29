/**
 * Phase 1 — shared pick+validate helper behind account.tsx's avatar/cover
 * edits and onboarding's photo step, replacing the old `// MOCK — no real
 * image picker wired yet` stand-ins. Mirrors the backend's own whitelist/
 * size limit (api/src/media/multer.config.ts) so a bad pick fails fast,
 * client-side, with a translated message instead of round-tripping to the
 * server first.
 */
import * as ImagePicker from 'expo-image-picker';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export interface PickedImage {
  uri: string;
  mimeType: string;
  fileName: string;
}

export type PickImageResult =
  | { ok: true; image: PickedImage }
  | { ok: false; error: 'permission' | 'type' | 'size' | 'cancelled' };

export async function pickImage(): Promise<PickImageResult> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { ok: false, error: 'permission' };

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
  });
  if (result.canceled || !result.assets?.[0]) return { ok: false, error: 'cancelled' };

  const asset = result.assets[0];
  const mimeType = asset.mimeType ?? 'image/jpeg';
  if (!ALLOWED_MIME_TYPES.includes(mimeType)) return { ok: false, error: 'type' };
  if (asset.fileSize && asset.fileSize > MAX_FILE_SIZE_BYTES) return { ok: false, error: 'size' };

  return {
    ok: true,
    image: { uri: asset.uri, mimeType, fileName: asset.fileName ?? `photo-${Date.now()}.jpg` },
  };
}
