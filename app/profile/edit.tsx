/**
 * Rally UX/Product PRD Phase 4 — Edit Profile. Consolidates cover/avatar/
 * name/username/bio/sports out of Settings -> Account (which now keeps
 * only linked auth methods + social links) — a confirmed design decision,
 * not scope creep: this is the one screen a user reaches to edit anything
 * about how their profile LOOKS, Settings is for account/privacy
 * mechanics. Reuses AvatarUpload/CoverUpload (src/components/media-upload)
 * and setUsername's own 409-conflict handling (Phase 1) verbatim —
 * relocated here, not rebuilt.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Btn, Chip, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { AvatarUpload, CoverUpload } from '@/components/media-upload';
import { LEVEL_SCALE } from '@/components/onboarding';
import { SPORT_CONFIGS } from '@/components/explore';
import { useAuthStore } from '@/store/auth';
import { SportId } from '@/types/engine';
import { fmtNum } from '@/i18n';
import { color, space } from '@/theme/tokens';

export default function EditProfile() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const uploadAvatar = useAuthStore((s) => s.uploadAvatar);
  const uploadCoverPhoto = useAuthStore((s) => s.uploadCoverPhoto);
  const setUsername = useAuthStore((s) => s.setUsername);
  const updateProfileFields = useAuthStore((s) => s.updateProfileFields);

  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsernameInput] = useState(user?.username ?? '');
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [bio, setBio] = useState(user?.bio ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [sports, setSports] = useState<Array<{ sport: SportId; level: number }>>(user?.sports ?? []);
  const [busy, setBusy] = useState(false);

  const toggleSport = (sport: SportId) => {
    const exists = sports.find((s) => s.sport === sport);
    setSports(exists ? sports.filter((s) => s.sport !== sport) : [...sports, { sport, level: 3 }]);
  };
  const setLevel = (sport: SportId, level: number) => {
    setSports(sports.map((s) => (s.sport === sport ? { ...s, level } : s)));
  };

  const onSave = async () => {
    const normalizedUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(normalizedUsername)) {
      setUsernameError(t('username_invalid_error'));
      return;
    }
    setBusy(true);
    setUsernameError(null);
    try {
      if (normalizedUsername !== user?.username) {
        const result = await setUsername(normalizedUsername);
        if (result === 'taken') {
          setUsernameError(t('username_taken_error'));
          setBusy(false);
          return;
        }
      }
      await updateProfileFields({ name: name.trim(), bio: bio.trim(), city: city.trim(), sports });
      router.back();
    } catch {
      // network/validation errors are already toasted by the api client
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <StepHeader title={t('edit_profile_title')} onBack={() => router.back()} safeTop />

      <Text style={[s.section, { fontFamily: f.bodyBold, marginTop: 0 }]}>{t('account_cover_label')}</Text>
      <CoverUpload photoUrl={user?.coverPhotoUrl} upload={uploadCoverPhoto} />

      <View style={s.avatarRow}>
        <AvatarUpload
          initials={user?.initials ?? '?'}
          tone={user?.tone ?? 'a1'}
          size={64}
          photoUrl={user?.avatarUrl}
          upload={uploadAvatar}
        />
        <Text style={[s.avatarLabel, { fontFamily: f.bodyMed }]}>{t('account_avatar_label')}</Text>
      </View>

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('name_label')}</Text>
      <TextField value={name} onChangeText={setName} autoCapitalize="words" />

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('username_label')}</Text>
      <TextField
        value={username}
        onChangeText={(v) => { setUsernameInput(v.toLowerCase()); setUsernameError(null); }}
        autoCapitalize="none"
        error={usernameError ?? undefined}
      />

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('bio_label')}</Text>
      <TextField value={bio} onChangeText={setBio} multiline placeholder={t('onboarding_bio_placeholder')} />

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('city_label')}</Text>
      <TextField value={city} onChangeText={setCity} placeholder={t('onboarding_city_hint')} />

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('onboarding_sports_title')}</Text>
      <View style={s.chipWrap}>
        {SPORT_CONFIGS.map((sc) => (
          <Chip key={sc.id} label={t(sc.nameKey)} active={!!sports.find((sel) => sel.sport === sc.id)} onPress={() => toggleSport(sc.id)} />
        ))}
      </View>
      {sports.map((sel) => (
        <View key={sel.sport}>
          <Text style={[s.levelLabel, { fontFamily: f.bodyMed }]}>
            {t(SPORT_CONFIGS.find((c) => c.id === sel.sport)!.nameKey)} · {t('your_level_label')}
          </Text>
          <View style={s.chipWrap}>
            {LEVEL_SCALE.map((lvl) => (
              <Chip key={lvl} label={fmtNum(lvl, { minimumFractionDigits: 1 })} active={sel.level === lvl} onPress={() => setLevel(sel.sport, lvl)} />
            ))}
          </View>
        </View>
      ))}

      <View style={{ marginTop: space.lg, marginBottom: space.xl }}>
        <Btn label={busy ? '…' : t('save_btn')} kind="court" onPress={busy ? undefined : onSave} />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  avatarLabel: { fontSize: 14, color: color.ink },
  section: { fontSize: 13, color: color.ink2, marginTop: space.md, marginBottom: space.sm },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md },
  levelLabel: { fontSize: 12.5, color: color.ink2, marginBottom: space.sm },
});
