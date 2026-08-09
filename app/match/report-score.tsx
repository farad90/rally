/**
 * Report score — the ladder chat flow's reporting screen. The keypad UI
 * itself now lives in src/components/score-entry.tsx's ScoreEntryForm
 * (stage 8.9 extracted it so the new non-chat Fixtures-list reporting
 * surface, app/competition/report-result.tsx, could reuse it without a
 * second implementation) — this screen's own behavior is unchanged, per
 * the stage brief's scope guard on the ladder chat flow.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Skeleton, StepHeader, useFonts2 } from '@/components/ui';
import { ScoreEntryForm } from '@/components/score-entry';
import { color, space } from '@/theme/tokens';
import { Contact, resolveContact, useChatStore } from '@/store/chat';

export default function ReportScore() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { conversationId, opponentId } = useLocalSearchParams<{ conversationId?: string; opponentId?: string }>();
  const conversation = useChatStore((s) => (conversationId ? s.conversations.find((c) => c.id === conversationId) : undefined));
  const postScore = useChatStore((s) => s.postScore);
  const reportAdHocMatch = useChatStore((s) => s.reportAdHocMatch);
  const resolvedOpponentId = conversation?.opponentId ?? opponentId;
  const [opponent, setOpponent] = useState<Contact | undefined>(undefined);

  // Stage 8 deliverable 6 — resolvedOpponentId now comes from a real
  // GET /users/search pick (app/challenge/pick-opponent.tsx), not just
  // the mock OPPONENTS array, so resolving it needs the real
  // GET /users/:id/profile fallback resolveContact() already provides.
  React.useEffect(() => {
    if (!resolvedOpponentId) return;
    let cancelled = false;
    resolveContact(resolvedOpponentId).then((c) => { if (!cancelled) setOpponent(c); });
    return () => { cancelled = true; };
  }, [resolvedOpponentId]);

  if (!opponent) {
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

  const onSubmit = async (parsed: { you: number; opp: number }[]) => {
    try {
      if (conversationId) {
        await postScore(conversationId, parsed);
        router.dismissTo({ pathname: '/chat/[id]', params: { id: conversationId } });
      } else if (opponentId && opponent) {
        const newConversationId = await reportAdHocMatch(opponent, parsed);
        router.dismissTo({ pathname: '/chat/[id]', params: { id: newConversationId } });
      }
    } catch {
      // network/validation errors are already toasted by the api client
    }
  };

  return (
    <View style={s.sheet}>
      <StepHeader title={t('report_score_title', { name: opponent.name })} onBack={() => router.back()} safeTop />
      <ScoreEntryForm
        youLabel={t('you_tag')}
        oppLabel={opponent.name}
        submitLabel={t('submit_score')}
        onSubmit={onSubmit}
      />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg },
});
