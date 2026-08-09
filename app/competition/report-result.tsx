/**
 * Report result — stage 8.9 item 2. The non-chat reporting surface the
 * competition detail screen's Fixtures list never had (only the ladder
 * chat flow could report a score, per the stage 8.8 resolution's
 * documented gap). Reuses the exact same generic, format-agnostic
 * backend endpoint the chat flow already calls
 * (POST /fixtures/:id/result) and the same ScoreEntryForm the chat
 * flow's own report-score.tsx now uses — no per-format score UI, no
 * duplicated engine logic.
 */
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Skeleton, StepHeader, useFonts2 } from '@/components/ui';
import { ScoreEntryForm, scoringHintFor } from '@/components/score-entry';
import { color, space } from '@/theme/tokens';
import { useAuthStore } from '@/store/auth';
import { useCompetitionsStore } from '@/store/competitions';

export default function ReportResult() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { competitionId, fixtureId, mode } = useLocalSearchParams<{ competitionId: string; fixtureId: string; mode?: string }>();
  const isOrganizerOverride = mode === 'organizer';
  const viewerUserId = useAuthStore((s) => s.user?.id);
  const competition = useCompetitionsStore((s) => s.byId[competitionId]);
  const submitFixtureResult = useCompetitionsStore((s) => s.submitFixtureResult);
  const organizerOverrideResult = useCompetitionsStore((s) => s.organizerOverrideResult);

  const context = useMemo(() => {
    if (!competition) return null;
    const fixture = competition.stages.flatMap((st) => st.fixtures).find((fx) => fx.id === fixtureId);
    if (!fixture) return null;
    const entries = competition.stages.flatMap((st) => st.entries);
    const nameFor = (id: string | null) => entries.find((e) => e.id === id)?.name ?? '—';
    if (isOrganizerOverride) {
      // Stage 8.9 item 2.4 — the organizer isn't a participant, so there's
      // no "you" side; both columns are labeled by entry name and the
      // sets submitted are already entryA/entryB-relative.
      return { fixture, youLabel: nameFor(fixture.entryAId), oppLabel: nameFor(fixture.entryBId) };
    }
    const youIsA = viewerUserId
      ? (entries.find((e) => e.id === fixture.entryAId)?.memberUserIds ?? []).includes(viewerUserId)
      : true;
    const oppId = youIsA ? fixture.entryBId : fixture.entryAId;
    return {
      fixture,
      youLabel: t('you_tag'),
      oppLabel: nameFor(oppId),
    };
  }, [competition, fixtureId, viewerUserId, isOrganizerOverride, t]);

  if (!context) {
    return (
      <View style={s.sheet}>
        <StepHeader onBack={() => router.back()} safeTop />
        <Skeleton width="70%" height={17} style={{ marginBottom: space.lg }} />
        <Skeleton width="100%" height={48} style={{ marginBottom: space.sm }} />
        <Skeleton width="100%" height={48} style={{ marginBottom: space.sm }} />
        <Skeleton width="100%" height={44} />
      </View>
    );
  }

  const onSubmit = async (sets: { you: number; opp: number }[]) => {
    try {
      if (isOrganizerOverride) {
        await organizerOverrideResult(context.fixture.id, sets.map((s) => ({ a: s.you, b: s.opp })));
      } else {
        await submitFixtureResult(context.fixture.id, sets);
      }
      router.back();
    } catch {
      // network/validation errors are already toasted by the api client
    }
  };

  return (
    <View style={s.sheet}>
      <StepHeader
        title={isOrganizerOverride
          ? t('override_result_title', { a: context.youLabel, b: context.oppLabel })
          : t('report_score_title', { name: context.oppLabel })}
        onBack={() => router.back()}
        safeTop
      />
      <ScoreEntryForm
        youLabel={context.youLabel}
        oppLabel={context.oppLabel}
        scoringHint={scoringHintFor(competition?.scoringFormatConfig, t)}
        scoringConfig={competition?.scoringFormatConfig}
        submitLabel={isOrganizerOverride ? t('override_result_btn') : t('submit_score')}
        onSubmit={onSubmit}
      />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg },
});
