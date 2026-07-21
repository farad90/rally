/**
 * Other-user profile — Stage 7.5 deliverable 5b. The open follow-up
 * carried forward from FRONTEND-DONE.md → AUTH-DONE.md: "no route exists
 * yet for any profile but your own (Me) and a coach's." Modeled on
 * app/coach/[id].tsx's sheet layout (handle bar, avatar/name header, no
 * Screen/StepHeader chrome) since that's this app's only existing
 * precedent for "view someone else."
 *
 * Renders exactly the four tiers `GET /users/:id/profile` returns (v2.3
 * §1.3) — `none`/`follow` show basics only (+ recentActivity once the
 * Activity Engine populates it, currently always empty per
 * BACKEND-PROGRESS.md), `public`/`connection` show the full tier
 * (bio/city/achievements). Follow and Connect are independent buttons,
 * each reflecting real state cross-referenced from the caller's own
 * following/connections lists (see src/store/social.ts's header comment
 * for why that cross-reference is needed).
 */
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Avatar, Btn, useFonts2 } from '@/components/ui';
import { color, radius, space } from '@/theme/tokens';
import { useAuthStore } from '@/store/auth';
import { useSocialStore } from '@/store/social';

export default function OtherUserProfile() {
  const { t } = useTranslation();
  const f = useFonts2();
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const myId = useAuthStore((s) => s.user?.id);
  const profile = useSocialStore((s) => s.profiles[userId]);
  const following = useSocialStore((s) => s.following);
  const connections = useSocialStore((s) => s.connections);
  const fetchProfile = useSocialStore((s) => s.fetchProfile);
  const fetchFollowing = useSocialStore((s) => s.fetchFollowing);
  const fetchConnections = useSocialStore((s) => s.fetchConnections);
  const followAction = useSocialStore((s) => s.follow);
  const unfollowAction = useSocialStore((s) => s.unfollow);
  const requestConnectionAction = useSocialStore((s) => s.requestConnection);
  const [busy, setBusy] = useState<'follow' | 'connect' | null>(null);

  useEffect(() => {
    if (!userId) return;
    fetchProfile(userId).catch(() => {});
    fetchFollowing().catch(() => {});
    fetchConnections().catch(() => {});
  }, [userId, fetchProfile, fetchFollowing, fetchConnections]);

  if (!profile) return null;

  const myFollow = following.find((flw) => flw.followeeType === 'user' && flw.followeeUserId === userId);
  const myConnection = connections.find(
    (rel) => (rel.partyAId === userId || rel.partyBId === userId) && (rel.status === 'active' || rel.status === 'requested'),
  );

  const onFollow = async () => {
    setBusy('follow');
    try {
      if (myFollow) await unfollowAction(myFollow.id);
      else await followAction(userId);
    } catch {
      // network/validation errors are already toasted by the api client
    } finally {
      setBusy(null);
    }
  };

  const onConnect = async () => {
    if (myConnection) return; // requested/active — no cancel action wired this stage
    setBusy('connect');
    try {
      await requestConnectionAction(userId);
    } catch {
      // network/validation errors are already toasted by the api client
    } finally {
      setBusy(null);
    }
  };

  const followLabel = myFollow?.status === 'active' ? t('following_btn') : myFollow?.status === 'pending' ? t('follow_requested_btn') : t('follow_btn');
  const connectLabel = myConnection?.status === 'active' ? t('connected_btn') : myConnection?.status === 'requested' ? t('connect_requested_btn') : t('connect_btn');

  const showFull = profile.tier === 'public' || profile.tier === 'connection';

  return (
    <ScrollView style={s.sheet} contentContainerStyle={{ paddingBottom: space.xl }}>
      <View style={s.handle} />

      <View style={s.header}>
        <Avatar initials={profile.initials} tone={profile.tone} size={72} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[s.name, { fontFamily: f.display }]}>{profile.name}</Text>
          {showFull && profile.city ? <Text style={[s.city, { fontFamily: f.body }]}>{profile.city}</Text> : null}
        </View>
      </View>

      {myId !== userId ? (
        <View style={s.actionsRow}>
          <View style={{ flex: 1 }}>
            <Btn label={busy === 'follow' ? '…' : followLabel} kind={myFollow?.status === 'active' ? 'ghost' : 'court'} onPress={busy ? undefined : onFollow} />
          </View>
          <View style={{ flex: 1 }}>
            <Btn label={busy === 'connect' ? '…' : connectLabel} kind={myConnection ? 'ghost' : 'ink'} onPress={busy || myConnection ? undefined : onConnect} />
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
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  name: { fontSize: 19, color: color.ink },
  city: { fontSize: 13, color: color.ink2, marginTop: 2 },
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
