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
import { useFonts2 } from '@/components/ui';
import { ScoreEntryForm, scoringHintFor } from '@/components/score-entry';
import { color, space } from '@/theme/tokens';
import { useAuthStore } from '@/store/auth';
import { useCompetitionsStore } from '@/store/competitions';

export default function ReportResult() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { competitionId, fixtureId } = useLocalSearchParams<{ competitionId: string; fixtureId: string }>();
  const viewerUserId = useAuthStore((s) => s.user?.id);
  const competition = useCompetitionsStore((s) => s.byId[competitionId]);
  const submitFixtureResult = useCompetitionsStore((s) => s.submitFixtureResult);

  const context = useMemo(() => {
    if (!competition) return null;
    const fixture = competition.stages.flatMap((st) => st.fixtures).find((fx) => fx.id === fixtureId);
    if (!fixture) return null;
    const entries = competition.stages.flatMap((st) => st.entries);
    const nameFor = (id: string | null) => entries.find((e) => e.id === id)?.name ?? '—';
    const youIsA = viewerUserId
      ? (entries.find((e) => e.id === fixture.entryAId)?.memberUserIds ?? []).includes(viewerUserId)
      : true;
    const oppId = youIsA ? fixture.entryBId : fixture.entryAId;
    return {
      fixture,
      youLabel: t('you_tag'),
      oppLabel: nameFor(oppId),
    };
  }, [competition, fixtureId, viewerUserId, t]);

  if (!context) return null;

  const onSubmit = async (sets: { you: number; opp: number }[]) => {
    try {
      await submitFixtureResult(context.fixture.id, sets);
      router.back();
    } catch {
      // network/validation errors are already toasted by the api client
    }
  };

  return (
    <View style={s.sheet}>
      <View style={s.handle} />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('report_score_title', { name: context.oppLabel })}</Text>
      <ScoreEntryForm
        youLabel={context.youLabel}
        oppLabel={context.oppLabel}
        scoringHint={scoringHintFor(competition?.scoringFormatConfig, t)}
        submitLabel={t('submit_score')}
        onSubmit={onSubmit}
      />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  title: { fontSize: 17, color: color.ink, marginBottom: space.md },
});
