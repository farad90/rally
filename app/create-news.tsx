/**
 * Post News — B9 (Roadmap V2). User-confirmed product decision: any
 * active manager of ANY community may post (same authorship bar as
 * Announcement, just not tied to one specific community — there's no
 * platform-admin role anywhere in this schema). No community picker here
 * at all, unlike the other 3 creation screens — News is genuinely
 * platform-wide. POSTs to POST /news (api/src/posts/news.controller.ts).
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { useCommunityStore } from '@/store/community';
import { apiFetch } from '@/api/client';
import { ApiError } from '@/api/errors';
import { color, space } from '@/theme/tokens';

export default function CreateNewsScreen() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const managed = useCommunityStore((s) => s.managed);
  const fetchManagedCommunities = useCommunityStore((s) => s.fetchManagedCommunities);

  const [managedLoaded, setManagedLoaded] = useState(false);
  useEffect(() => {
    fetchManagedCommunities().finally(() => setManagedLoaded(true));
  }, [fetchManagedCommunities]);

  const [headline, setHeadline] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = !submitting && headline.trim().length > 0;

  const onCreate = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/news', {
        method: 'POST',
        body: {
          headline: headline.trim(),
          body: body.trim() || undefined,
          url: url.trim() || undefined,
          imageUrl: imageUrl.trim() || undefined,
        },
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
        <StepHeader title={t('create_news')} onBack={() => router.back()} safeTop />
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
      <StepHeader title={t('create_news')} onBack={() => router.back()} safeTop />
      <TextField label={t('news_headline_label')} value={headline} onChangeText={setHeadline} placeholder={t('news_headline_placeholder')} />
      <TextField label={t('news_body_label')} value={body} onChangeText={setBody} multiline />
      <TextField label={t('news_url_label')} value={url} onChangeText={setUrl} keyboardType="default" autoCapitalize="none" />
      <TextField label={t('news_image_url_label')} value={imageUrl} onChangeText={setImageUrl} keyboardType="default" autoCapitalize="none" />
      {error ? <Text style={[s.error, { fontFamily: f.body }]}>{error}</Text> : null}
      <View style={{ marginTop: space.md }}>
        <Btn label={t('create_news_submit')} kind="court" onPress={canSubmit ? onCreate : undefined} />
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
