/**
 * Post an Announcement — B9 (Roadmap V2). Single-screen form, same
 * community-manager gate as create-event.tsx. POSTs to
 * POST /communities/:communityId/announcements
 * (api/src/posts/announcements.controller.ts).
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { SelectRow } from '@/components/competition-forms';
import { useCommunityStore } from '@/store/community';
import { apiFetch } from '@/api/client';
import { ApiError } from '@/api/errors';
import { color, space } from '@/theme/tokens';

export default function CreateAnnouncementScreen() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const managed = useCommunityStore((s) => s.managed);
  const fetchManagedCommunities = useCommunityStore((s) => s.fetchManagedCommunities);

  const [managedLoaded, setManagedLoaded] = useState(false);
  useEffect(() => {
    fetchManagedCommunities().finally(() => setManagedLoaded(true));
  }, [fetchManagedCommunities]);

  const [communityId, setCommunityId] = useState<string | undefined>();
  useEffect(() => {
    if (!communityId && managed.length === 1) setCommunityId(managed[0].id);
  }, [managed, communityId]);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = !submitting && !!communityId && body.trim().length > 0;

  const onCreate = async () => {
    if (!canSubmit || !communityId) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/communities/${communityId}/announcements`, {
        method: 'POST',
        body: { title: title.trim() || undefined, body: body.trim() },
      });
      router.back();
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (managedLoaded && managed.length === 0) {
    return (
      <Screen>
        <StepHeader title={t('create_announcement')} onBack={() => router.back()} safeTop />
        <View style={s.gateWrap}>
          <Feather name="shield" size={28} color={color.ink3} />
          <Text style={[s.gateTitle, { fontFamily: f.bodyBold }]}>{t('create_no_managed_community_title')}</Text>
          <Text style={[s.gateBody, { fontFamily: f.body }]}>{t('create_no_managed_community_body')}</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <StepHeader title={t('create_announcement')} onBack={() => router.back()} safeTop />
      {managed.length > 1 ? (
        <SelectRow
          label={t('community_label')}
          value={communityId ?? ''}
          options={managed.map((c) => ({ value: c.id, label: c.name }))}
          onChange={setCommunityId}
        />
      ) : null}
      <TextField label={t('announcement_title_label')} value={title} onChangeText={setTitle} placeholder={t('announcement_title_placeholder')} />
      <TextField label={t('announcement_body_label')} value={body} onChangeText={setBody} placeholder={t('announcement_body_placeholder')} multiline />
      {error ? <Text style={[s.error, { fontFamily: f.body }]}>{error}</Text> : null}
      <View style={{ marginTop: space.md }}>
        <Btn label={t('create_announcement_submit')} kind="court" onPress={canSubmit ? onCreate : undefined} />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  gateWrap: { alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.xxl, gap: space.md },
  gateTitle: { fontSize: 16, color: color.ink, textAlign: 'center' },
  gateBody: { fontSize: 13.5, color: color.ink2, textAlign: 'center', lineHeight: 19 },
  error: { color: color.loss, fontSize: 13, marginTop: space.sm },
});
