/**
 * Community page — Stage 7.5 deliverable 5c. The other open follow-up
 * carried forward since AUTH-DONE.md: "still no Community/Membership
 * screens exist; clubs remain search-result/shelf cards only." Join
 * button reflects the real `joinPolicy` (open/request_approval/
 * invite_only); member list is real once you can see it (member list
 * itself is public regardless of your own membership, per the backend).
 */
import React, { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Btn, initialsFromName, toneFromSeed, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';
import { useAuthStore } from '@/store/auth';
import { useCommunityStore } from '@/store/community';
import { ApiError } from '@/api/errors';

export default function CommunityDetail() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAuthStore((s) => s.user?.id);
  const community = useCommunityStore((s) => s.byId[id]);
  const activeMembers = useCommunityStore((s) => s.activeMembers[id] ?? []);
  const requestedMembers = useCommunityStore((s) => s.requestedMembers[id] ?? []);
  const fetchCommunity = useCommunityStore((s) => s.fetchCommunity);
  const fetchMembers = useCommunityStore((s) => s.fetchMembers);
  const joinAction = useCommunityStore((s) => s.join);
  const leaveAction = useCommunityStore((s) => s.leave);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    if (!id) return;
    fetchCommunity(id).catch(() => {});
    fetchMembers(id).catch(() => {});
  }, [id, fetchCommunity, fetchMembers]);

  if (!community) return null;

  const isActive = activeMembers.some((m) => m.userId === myId);
  const isRequested = !isActive && requestedMembers.some((m) => m.userId === myId);

  const joinLabel = isActive
    ? t('community_member_label')
    : isRequested
      ? t('community_requested_label')
      : community.joinPolicy === 'invite_only'
        ? t('community_invite_only_label')
        : community.joinPolicy === 'request_approval'
          ? t('community_request_join_btn')
          : t('community_join_btn');
  const joinDisabled = isActive || isRequested || community.joinPolicy === 'invite_only';

  const onJoin = async () => {
    if (joinDisabled || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await joinAction(id);
      await fetchMembers(id);
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onLeave = () => {
    Alert.alert(t('community_leave_confirm_title'), undefined, [
      { text: t('danger_cancel'), style: 'cancel' },
      {
        text: t('community_leave_btn'), style: 'destructive',
        onPress: async () => {
          try {
            await leaveAction(id);
            await fetchMembers(id);
          } catch {
            // network errors are already toasted by the api client
          }
        },
      },
    ]);
  };

  return (
    <ScrollView style={s.sheet} contentContainerStyle={{ paddingBottom: space.xl }}>
      <View style={s.handle} />

      <Text numberOfLines={2} style={[s.name, { fontFamily: f.display }]}>{community.name}</Text>
      <View style={s.sportsRow}>
        {community.sports.map((sp) => (
          <View key={sp} style={s.sportChip}>
            <Text style={[s.sportChipText, { fontFamily: f.bodyMed }]}>{t(`sport_${sp}`)}</Text>
          </View>
        ))}
      </View>

      <View style={{ marginVertical: space.md }}>
        <Btn label={busy ? '…' : joinLabel} kind={joinDisabled ? 'ghost' : 'court'} onPress={busy || joinDisabled ? undefined : onJoin} />
        {isActive ? (
          <Pressable onPress={onLeave} style={{ marginTop: space.sm, alignSelf: 'center' }} hitSlop={8}>
            <Text style={[s.leaveLink, { fontFamily: f.bodyMed }]}>{t('community_leave_btn')}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={s.errorText}>{error}</Text> : null}

      <Text style={[s.sectionLabel, { fontFamily: f.bodyBold }]}>
        {t('community_members_label', { n: activeMembers.length })}
      </Text>
      <FlatList
        data={activeMembers}
        keyExtractor={(m) => m.id}
        scrollEnabled={false}
        renderItem={({ item }) => {
          const name = item.user?.name ?? '—';
          return (
            <Pressable
              style={s.memberRow}
              onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId: item.userId } })}
            >
              <Avatar initials={initialsFromName(name)} tone={toneFromSeed(item.userId)} size={38} />
              <Text numberOfLines={1} style={[s.memberName, { fontFamily: f.body }]}>{name}</Text>
              {item.role === 'manager' ? <Text style={s.managerTag}>{t('community_manager_tag')}</Text> : null}
            </Pressable>
          );
        }}
      />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  name: { fontSize: 19, color: color.ink },
  sportsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  sportChip: { backgroundColor: color.courtSoft, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  sportChipText: { fontSize: 12.5, color: color.court },
  leaveLink: { fontSize: 12.5, color: color.loss },
  errorText: { fontSize: 12.5, color: color.loss, marginBottom: space.md },
  sectionLabel: { fontSize: 12, color: color.ink2, marginTop: space.md, marginBottom: space.sm },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 9 },
  memberName: { flex: 1, fontSize: 13.5, color: color.ink },
  managerTag: { fontSize: 10.5, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.4 },
});
