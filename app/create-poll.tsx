/**
 * Post a Poll — B9 (Roadmap V2). Single-screen form, same community-
 * manager gate as create-event.tsx. POSTs to
 * POST /communities/:communityId/polls (api/src/posts/polls.controller.ts).
 * Options are simple text rows (2-6) — no drag-reorder, matching this
 * task's stated small scope for the creation UI.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { NumberRow, SelectRow } from '@/components/competition-forms';
import { useCommunityStore } from '@/store/community';
import { apiFetch } from '@/api/client';
import { ApiError } from '@/api/errors';
import { color, space } from '@/theme/tokens';

const MAX_OPTIONS = 6;

export default function CreatePollScreen() {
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

  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [endsAtHours, setEndsAtHours] = useState(48);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
  const canSubmit = !submitting && !!communityId && question.trim().length > 0 && cleanOptions.length >= 2;

  const setOption = (i: number, value: string) => {
    setOptions((prev) => prev.map((o, idx) => (idx === i ? value : o)));
  };
  const addOption = () => {
    if (options.length >= MAX_OPTIONS) return;
    setOptions((prev) => [...prev, '']);
  };
  const removeOption = (i: number) => {
    setOptions((prev) => (prev.length > 2 ? prev.filter((_, idx) => idx !== i) : prev));
  };

  const onCreate = async () => {
    if (!canSubmit || !communityId) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/communities/${communityId}/polls`, {
        method: 'POST',
        body: { question: question.trim(), options: cleanOptions, endsAtHours },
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
        <StepHeader title={t('create_poll')} onBack={() => router.back()} safeTop />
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
      <StepHeader title={t('create_poll')} onBack={() => router.back()} safeTop />
      {managed.length > 1 ? (
        <SelectRow
          label={t('community_label')}
          value={communityId ?? ''}
          options={managed.map((c) => ({ value: c.id, label: c.name }))}
          onChange={setCommunityId}
        />
      ) : null}
      <TextField label={t('poll_question_label')} value={question} onChangeText={setQuestion} placeholder={t('poll_question_placeholder')} />
      {options.map((opt, i) => (
        <View key={i} style={s.optionRow}>
          <View style={{ flex: 1 }}>
            <TextField
              label={t('poll_option_label', { n: i + 1 })}
              value={opt}
              onChangeText={(v) => setOption(i, v)}
            />
          </View>
          {options.length > 2 ? (
            <Pressable onPress={() => removeOption(i)} hitSlop={8} style={s.removeBtn}
              accessibilityRole="button" accessibilityLabel={t('poll_remove_option')}>
              <Feather name="x" size={16} color={color.ink3} />
            </Pressable>
          ) : null}
        </View>
      ))}
      {options.length < MAX_OPTIONS ? (
        <Pressable onPress={addOption} style={s.addOption}>
          <Feather name="plus" size={14} color={color.court} />
          <Text style={[s.addOptionText, { fontFamily: f.bodyBold }]}>{t('poll_add_option')}</Text>
        </Pressable>
      ) : null}
      <NumberRow label={t('poll_ends_hours_label')} value={endsAtHours} onChange={setEndsAtHours} />
      {error ? <Text style={[s.error, { fontFamily: f.body }]}>{error}</Text> : null}
      <View style={{ marginTop: space.md }}>
        <Btn label={t('create_poll_submit')} kind="court" onPress={canSubmit ? onCreate : undefined} />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  gateWrap: { alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.xxl, gap: space.md },
  gateTitle: { fontSize: 16, color: color.ink, textAlign: 'center' },
  gateBody: { fontSize: 13.5, color: color.ink2, textAlign: 'center', lineHeight: 19 },
  error: { color: color.loss, fontSize: 13, marginTop: space.sm },
  optionRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  removeBtn: { paddingBottom: space.sm },
  addOption: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, marginBottom: space.sm },
  addOptionText: { color: color.court, fontSize: 13 },
});
