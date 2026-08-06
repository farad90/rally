/**
 * Other-user profile — Stage 7.5 deliverable 5b. The open follow-up
 * carried forward from FRONTEND-DONE.md → AUTH-DONE.md: "no route exists
 * yet for any profile but your own (Me) and a coach's." Modeled on
 * app/coach/[id].tsx's sheet layout (handle bar, avatar/name header, no
 * Screen/StepHeader chrome) since that's this app's only existing
 * precedent for "view someone else."
 *
 * Renders the tiers `GET /users/:id/profile` returns (v2.3 §1.3,
 * single-tier as of Phase 5 — see CLAUDE.md's Phase 5 section) — `none`
 * shows basics only, `public`/`follow` both show the full tier
 * (bio/city/achievements/recentActivity). Follow is the only relationship
 * button here now — Connect/`requestConnection` was removed Phase 5
 * (Connection is no longer a creatable feature); Follow's own state is
 * cross-referenced from the caller's own following list (see
 * src/store/social.ts's header comment for why that cross-reference is
 * needed).
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Avatar, Btn, SheetHandle, useFonts2 } from '@/components/ui';
import { color, radius, space } from '@/theme/tokens';
import { fmtNum } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { useChatStore } from '@/store/chat';
import {
  useFollowingQuery,
  useFollowMutation,
  useProfileQuery,
  useUnfollowMutation,
} from '@/queries/social';
import { useReviewAggregateQuery } from '@/queries/reviews';

export default function OtherUserProfile() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const myId = useAuthStore((s) => s.user?.id);
  const { data: profile } = useProfileQuery(userId);
  const { data: following = [] } = useFollowingQuery();
  const { data: aggregate } = useReviewAggregateQuery(userId);
  const followMutation = useFollowMutation();
  const unfollowMutation = useUnfollowMutation();
  const openOrCreateDm = useChatStore((s) => s.openOrCreateDm);
  const [busy, setBusy] = useState<'follow' | 'message' | null>(null);

  if (!profile) return null;

  const onMessage = async () => {
    setBusy('message');
    try {
      const conversationId = await openOrCreateDm({
        id: userId, name: profile.name, initials: profile.initials, tone: profile.tone, avatarUrl: profile.avatarUrl,
      });
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch {
      // network/validation errors are already toasted by the api client
    } finally {
      setBusy(null);
    }
  };

  const myFollow = following.find((flw) => flw.followeeType === 'user' && flw.followeeUserId === userId);

  const onFollow = async () => {
    setBusy('follow');
    try {
      if (myFollow) await unfollowMutation.mutateAsync(myFollow.id);
      else await followMutation.mutateAsync(userId);
    } catch {
      // network/validation errors are already toasted by the api client
    } finally {
      setBusy(null);
    }
  };

  const followLabel = myFollow?.status === 'active' ? t('following_btn') : myFollow?.status === 'pending' ? t('follow_requested_btn') : t('follow_btn');

  const showFull = profile.tier === 'public' || profile.tier === 'follow';

  return (
    <ScrollView style={s.sheet} contentContainerStyle={{ paddingBottom: space.xl }}>
      <SheetHandle />

      <View style={s.header}>
        <Avatar initials={profile.initials} tone={profile.tone} photoUrl={profile.avatarUrl} size={72} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[s.name, { fontFamily: f.display }]}>{profile.name}</Text>
          {showFull && profile.city ? <Text style={[s.city, { fontFamily: f.body }]}>{profile.city}</Text> : null}
        </View>
      </View>

      {/* Player Connection & Game Discovery v1 §11 — public regardless of
          profile tier, per ReviewsController's own doc comment. */}
      <View style={s.ratingRow}>
        <Feather name="star" size={13} color={color.star} />
        {aggregate && aggregate.reviewCount > 0 ? (
          <>
            <Text style={[s.ratingNum, { fontFamily: f.bodyBold }]}>
              {fmtNum(aggregate.averageOverall ?? 0, { maximumFractionDigits: 1 })}
            </Text>
            <Text style={[s.ratingMeta, { fontFamily: f.body }]}>
              · {t('reviews_count_label', { n: fmtNum(aggregate.reviewCount) })}
            </Text>
            {aggregate.wouldPlayAgainPercent != null ? (
              <Text style={[s.ratingMeta, { fontFamily: f.body }]}>
                · {t('would_play_again_pct', { pct: fmtNum(aggregate.wouldPlayAgainPercent) })}
              </Text>
            ) : null}
          </>
        ) : (
          <Text style={[s.ratingMeta, { fontFamily: f.body }]}>{t('no_reviews_yet')}</Text>
        )}
      </View>

      {myId !== userId ? (
        <View style={s.actionsRow}>
          <View style={{ flex: 1 }}>
            <Btn label={busy === 'follow' ? '…' : followLabel} kind={myFollow?.status === 'active' ? 'ghost' : 'court'} onPress={busy ? undefined : onFollow} />
          </View>
          <View style={{ flex: 1 }}>
            <Btn label={busy === 'message' ? '…' : t('contact_btn')} kind="ghost" onPress={busy ? undefined : onMessage} />
          </View>
          {/* Player Connection & Game Discovery v1 §8.1/§13 — a single
              "Challenge" button, scoped to Friendly Match only in v1.
              Ladder Match deliberately isn't offered here — it keeps its
              own existing entry point (a real shared ladder Stage's
              Rankings rows, src/components/ladder.tsx), which this screen
              has no Stage/Entry context to detect. */}
          <View style={{ flex: 1 }}>
            <Btn
              label={t('challenge_btn')}
              kind="ghost"
              onPress={() => router.push({ pathname: '/challenge/friendly-match', params: { targetUserId: userId } })}
            />
          </View>
        </View>
      ) : null}

      {profile.sports.length > 0 ? (
        <View style={s.sportsRow}>
          {profile.sports.map((sp) => (
            <View key={sp.sport} style={s.sportChip}>
              <Text style={[s.sportChipText, { fontFamily: f.bodyMed }]}>{t(`sport_${sp.sport}`)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {profile.communities.length > 0 ? (
        <>
          <Text style={[s.sectionLabel, { fontFamily: f.bodyBold }]}>{t('profile_communities_label')}</Text>
          {profile.communities.map((c) => (
            <View key={c.id} style={s.metaItem}>
              <Feather name="users" size={13} color={color.ink2} />
              <Text style={[s.metaText, { fontFamily: f.body }]}>{c.name}</Text>
            </View>
          ))}
        </>
      ) : null}

      {showFull ? (
        <>
          {profile.bio ? <Text style={[s.bio, { fontFamily: f.body }]}>{profile.bio}</Text> : null}
          {profile.achievements && profile.achievements.length > 0 ? (
            <>
              <Text style={[s.sectionLabel, { fontFamily: f.bodyBold }]}>{t('profile_achievements_label')}</Text>
              <Text style={[s.metaText, { fontFamily: f.body }]}>{profile.achievements.length}</Text>
            </>
          ) : null}
        </>
      ) : (
        <Text style={[s.privateHint, { fontFamily: f.body }]}>{t('profile_private_hint')}</Text>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  name: { fontSize: 19, color: color.ink },
  city: { fontSize: 13, color: color.ink2, marginTop: 2 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: space.md },
  ratingNum: { fontSize: 13.5, color: color.ink },
  ratingMeta: { fontSize: 12.5, color: color.ink2 },
  actionsRow: { flexDirection: 'row', gap: space.sm, marginBottom: space.md },
  sportsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md },
  sportChip: { backgroundColor: color.courtSoft, borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 12 },
  sportChipText: { fontSize: 12.5, color: color.court },
  sectionLabel: { fontSize: 12, color: color.ink2, marginTop: space.md, marginBottom: space.sm },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: space.xs },
  metaText: { fontSize: 12.5, color: color.ink2 },
  bio: { fontSize: 13.5, color: color.ink, lineHeight: 20, marginTop: space.sm },
  privateHint: { fontSize: 12.5, color: color.ink3, marginTop: space.lg, textAlign: 'center' },
});
