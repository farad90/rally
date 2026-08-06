/**
 * Post-match rating — Player Connection & Game Discovery v1 §11. Reached
 * from MatchResultCard's "Rate this match" action (src/components/
 * feed-cards.tsx), only ever shown to a real participant of that specific
 * card (winner/loser userId match), carrying the matchRefType/matchRef the
 * backend needs to re-verify eligibility server-side — this screen never
 * trusts its own route params for that, ReviewsService.create() does the
 * real check.
 *
 * "Already rated" isn't tracked client-side (Phase 1 built no
 * has-this-user-already-reviewed-this-match lookup, only the aggregate) —
 * a resubmission simply hits the backend's real unique-constraint 409 and
 * surfaces a translated toast, same as every other server-enforced
 * uniqueness in this app (e.g. Like's own idempotent-on-conflict handling).
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, SheetHandle, useFonts2 } from '@/components/ui';
import { ToggleRow } from '@/components/competition-forms';
import { color, space } from '@/theme/tokens';
import { ApiError } from '@/api/errors';
import { useToastStore } from '@/store/toast';
import { useCreateReviewMutation } from '@/queries/reviews';

type Category = 'sportsmanship' | 'communication' | 'punctuality' | 'overall';
const CATEGORIES: Array<{ key: Category; labelKey: string }> = [
  { key: 'sportsmanship', labelKey: 'rate_category_sportsmanship' },
  { key: 'communication', labelKey: 'rate_category_communication' },
  { key: 'punctuality', labelKey: 'rate_category_punctuality' },
  { key: 'overall', labelKey: 'rate_category_overall' },
];

function StarRow({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const { t } = useTranslation();
  return (
    <View style={s.starRow}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Pressable
          key={i}
          onPress={() => onChange(i)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`${label} — ${t('rate_star_label', { n: i })}`}
          accessibilityState={{ selected: i <= value }}
        >
          <Feather name="star" size={26} color={i <= value ? color.star : color.line} />
        </Pressable>
      ))}
    </View>
  );
}

export default function RateMatch() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { reviewedUserId, matchRef, matchRefType, name } = useLocalSearchParams<{
    reviewedUserId: string; matchRef: string; matchRefType: 'fixture' | 'activity'; name?: string;
  }>();
  const createReview = useCreateReviewMutation();

  const [ratings, setRatings] = useState<Record<Category, number>>({
    sportsmanship: 0, communication: 0, punctuality: 0, overall: 0,
  });
  const [wouldPlayAgain, setWouldPlayAgain] = useState(true);

  const allRated = CATEGORIES.every((c) => ratings[c.key] > 0);

  const onSubmit = async () => {
    if (!allRated || !reviewedUserId || !matchRef || !matchRefType) return;
    try {
      await createReview.mutateAsync({
        reviewedUserId, matchRef, matchRefType,
        sportsmanship: ratings.sportsmanship,
        communication: ratings.communication,
        punctuality: ratings.punctuality,
        overall: ratings.overall,
        wouldPlayAgain,
      });
      useToastStore.getState().show('review_submitted_toast', 'info');
      router.back();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        useToastStore.getState().show('review_already_submitted', 'error');
      } else if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        useToastStore.getState().show('review_not_eligible', 'error');
      }
      // network errors are already toasted by the api client
    }
  };

  return (
    <View style={s.sheet}>
      <SheetHandle />
      <Text style={[s.title, { fontFamily: f.display }]}>
        {t('match_rate_title', { name: name ?? '' })}
      </Text>

      {CATEGORIES.map((c) => (
        <View key={c.key} style={s.categoryRow}>
          <Text style={[s.categoryLabel, { fontFamily: f.bodyMed }]}>{t(c.labelKey)}</Text>
          <StarRow value={ratings[c.key]} onChange={(v) => setRatings((r) => ({ ...r, [c.key]: v }))} label={t(c.labelKey)} />
        </View>
      ))}

      <View style={{ marginTop: space.sm }}>
        <ToggleRow label={t('rate_would_play_again_label')} value={wouldPlayAgain} onChange={setWouldPlayAgain} />
      </View>

      <View style={{ marginTop: space.lg }}>
        <Btn
          label={createReview.isPending ? '…' : t('rate_submit_btn')}
          kind="court"
          onPress={allRated && !createReview.isPending ? onSubmit : undefined}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  title: { fontSize: 18, color: color.ink, marginBottom: space.md },
  categoryRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: color.line,
  },
  categoryLabel: { fontSize: 14, color: color.ink },
  starRow: { flexDirection: 'row', gap: 6 },
});
