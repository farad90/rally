/**
 * Match detail page — Rally UX/Product PRD §8 ("Every Match must have its
 * own dedicated Match Page"). `id` is the matchResult Activity's own id
 * (EVT-XXXX) — the same one MatchResultCard's own `data.activityId`
 * already carries in the feed — not a raw Fixture id, since it needs to
 * cover both a Fixture-backed result and an ad-hoc Friendly Match through
 * one id space (see CompetitionsService.getMatchDetail).
 *
 * Privacy is fully server-enforced (never re-derived client-side, per
 * this file's own "never bypass authorization through UI navigation"
 * rule) — a 403/404 renders InaccessibleState, not a crash and not a
 * partial view.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, InaccessibleState, LtrRow, Screen, Skeleton, StepHeader, useFonts2 } from '@/components/ui';
import { ActivityEngagement, relFromIso } from '@/components/feed-cards';
import { color, space } from '@/theme/tokens';
import { fmtNum } from '@/i18n';
import { ApiError } from '@/api/errors';
import { ActivityCardData } from '@/api/types';
import { useMatchDetailQuery } from '@/queries/matches';

function MatchDetailBody({ data }: { data: ActivityCardData }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const winner = data.winner;
  const loser = data.loser;
  if (!winner || !loser) return null; // not a matchResult card — shouldn't happen, backend already 404s otherwise

  const goTo = (userId?: string) =>
    userId && router.push({ pathname: '/profile/[userId]', params: { userId } });
  const meta = [data.createdAt ? relFromIso(data.createdAt) : null, data.competitionName]
    .filter(Boolean).join(' · ');

  return (
    <View>
      {meta ? <Text style={[s.meta, { fontFamily: f.body }]}>{meta}</Text> : null}
      <View style={s.playersRow}>
        <Pressable style={s.side} onPress={() => goTo(winner.userId)}>
          <Avatar initials={winner.initials} tone={winner.tone} photoUrl={winner.avatarUrl} size={64} ring="win" />
          <Text style={[s.pname, { fontFamily: f.bodyBold }]} numberOfLines={1}>{winner.name}</Text>
          {winner.username ? <Text style={[s.pusername, { fontFamily: f.body }]}>{`@${winner.username}`}</Text> : null}
          <View style={[s.tag, { backgroundColor: color.win }]}>
            <Text style={[s.tagText, { color: color.white, fontFamily: f.bodyBold }]}>{t('winner')}</Text>
          </View>
        </Pressable>
        <Text style={[s.vs, { fontFamily: f.display }]}>{t('vs')}</Text>
        <Pressable style={s.side} onPress={() => goTo(loser.userId)}>
          <Avatar initials={loser.initials} tone={loser.tone} photoUrl={loser.avatarUrl} size={64} />
          <Text style={[s.pname, { fontFamily: f.bodyBold }]} numberOfLines={1}>{loser.name}</Text>
          {loser.username ? <Text style={[s.pusername, { fontFamily: f.body }]}>{`@${loser.username}`}</Text> : null}
          <View style={[s.tag, { backgroundColor: color.lossSoft }]}>
            <Text style={[s.tagText, { color: color.loss, fontFamily: f.bodyBold }]}>{t('defeated')}</Text>
          </View>
        </Pressable>
      </View>

      <LtrRow style={{ justifyContent: 'center', gap: 8, marginTop: space.lg }}>
        {(data.sets ?? []).map((set, i) => (
          <View key={i} style={s.set}>
            <Text style={[s.setNum, { color: set.a > set.b ? color.win : color.ink }]}>{fmtNum(set.a)}</Text>
            <Text style={[s.setNum, { color: color.ink3 }]}>{fmtNum(set.b)}</Text>
          </View>
        ))}
      </LtrRow>

      <View style={s.engagementWrap}>
        <ActivityEngagement
          activityId={data.id}
          initialLikes={data.likesCount}
          initialComments={data.commentsCount}
          initialLikedByMe={data.likedByMe}
        />
      </View>
    </View>
  );
}

export default function MatchDetail() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useMatchDetailQuery(id);
  const inaccessible = error instanceof ApiError && (error.status === 403 || error.status === 404);

  return (
    <Screen>
      <StepHeader title={t('match_detail_title')} onBack={() => router.back()} safeTop />
      {inaccessible ? (
        <InaccessibleState title={t('match_inaccessible_title')} body={t('match_inaccessible_body')} />
      ) : data ? (
        <MatchDetailBody data={data} />
      ) : (
        <View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginBottom: space.lg }}>
            <Skeleton width={64} height={64} radius={32} />
            <Skeleton width={64} height={64} radius={32} />
          </View>
          <Skeleton width="100%" height={40} style={{ marginBottom: space.md }} />
          <Skeleton width="100%" height={80} />
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  meta: { fontSize: 12.5, color: color.ink2, textAlign: 'center', marginBottom: space.md },
  playersRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.lg },
  side: { alignItems: 'center', gap: 6, width: 120 },
  pname: { fontSize: 14, color: color.ink, textAlign: 'center' },
  pusername: { fontSize: 12, color: color.ink3, marginTop: -4 },
  tag: { borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10, marginTop: 2 },
  tagText: { fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.3 },
  vs: { fontSize: 15, color: color.ink3 },
  set: {
    width: 34, height: 44, borderRadius: 8, backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    alignItems: 'center', justifyContent: 'center',
  },
  setNum: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 15, lineHeight: 19 },
  engagementWrap: { marginTop: space.lg, borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.md },
});
