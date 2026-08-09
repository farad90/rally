/**
 * Community page — Stage 7.5 deliverable 5c. The other open follow-up
 * carried forward since AUTH-DONE.md: "still no Community/Membership
 * screens exist; clubs remain search-result/shelf cards only." Join
 * button reflects the real `joinPolicy` (open/request_approval/
 * invite_only); member list is real once you can see it (member list
 * itself is public regardless of your own membership, per the backend).
 */
import React, { useEffect, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Btn, initialsFromName, Skeleton, StepHeader, toneFromSeed, useFonts2 } from '@/components/ui';
import { MultiSelectRow } from '@/components/competition-forms';
import { color, radius, space } from '@/theme/tokens';
import { useAuthStore } from '@/store/auth';
import {
  useCommunityMembersQuery, useCommunityQuery,
  useJoinCommunityMutation, useLeaveCommunityMutation,
  useRemoveAdminMutation, useSetAdminPermissionsMutation,
} from '@/queries/community';
import { ApiError } from '@/api/errors';
import { CommunityPermission, Membership } from '@/api/types';

// Rally UX/Product PRD §6 — the Founder's exact 7-item granular grant
// list, same set CommunitiesService/schema.prisma's CommunityPermission
// enum define. Order matches the PRD's own "manage members, competitions,
// events, polls, announcements, news, moderate content" listing.
const ALL_PERMISSIONS: CommunityPermission[] = [
  'manage_members', 'manage_competitions', 'manage_events', 'manage_polls',
  'manage_announcements', 'manage_news', 'moderate_content',
];

/**
 * Founder-only — opened from a member row's "Manage" action. Promotes a
 * plain Member to Admin with the checked permissions, or edits an
 * existing Admin's grants (same backend call either way, see
 * CommunitiesService.setAdminPermissions). Mirrors ConfirmDialog's own
 * Modal+backdrop+card shape (src/components/confirm-dialog.tsx) — a
 * plain RN Modal, not Alert.alert, since this needs real form content
 * (the checkbox grid), not just a confirm/cancel pair.
 */
function AdminPermissionsSheet({
  member, communityId, onClose,
}: {
  member: Membership | null; communityId: string | undefined; onClose: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const [permissions, setPermissions] = useState<CommunityPermission[]>([]);
  const setAdminPermissions = useSetAdminPermissionsMutation(communityId);
  const removeAdmin = useRemoveAdminMutation(communityId);

  useEffect(() => {
    setPermissions(member?.role === 'admin' ? member.adminPermissions : []);
  }, [member]);

  if (!member) return null;
  const isExistingAdmin = member.role === 'admin';
  const busy = setAdminPermissions.isPending || removeAdmin.isPending;

  const onSave = async () => {
    try {
      await setAdminPermissions.mutateAsync({ userId: member.userId, permissions });
      onClose();
    } catch {
      // network errors are already toasted by the api client
    }
  };

  const onRemove = () => {
    Alert.alert(t('community_remove_admin_confirm_title'), undefined, [
      { text: t('danger_cancel'), style: 'cancel' },
      {
        text: t('community_remove_admin_btn'),
        style: 'destructive',
        onPress: async () => {
          try {
            await removeAdmin.mutateAsync(member.userId);
            onClose();
          } catch {
            // network errors are already toasted by the api client
          }
        },
      },
    ]);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={ps.backdrop} onPress={onClose}>
        <Pressable style={ps.card} onPress={(e) => e.stopPropagation()} accessibilityViewIsModal accessibilityRole="none">
          <Text style={[ps.title, { fontFamily: f.display }]} accessibilityRole="header">
            {t('community_admin_permissions_title', { name: member.user?.name ?? '' })}
          </Text>
          <MultiSelectRow
            label={t('community_permissions_label')}
            value={permissions}
            onChange={setPermissions}
            options={ALL_PERMISSIONS.map((p) => ({ value: p, label: t(`community_permission_${p}`) }))}
          />
          {isExistingAdmin ? (
            <Pressable onPress={busy ? undefined : onRemove} style={{ marginTop: space.md }} hitSlop={8}>
              <Text style={[ps.removeLink, { fontFamily: f.bodyMed }]}>{t('community_remove_admin_btn')}</Text>
            </Pressable>
          ) : null}
          <View style={ps.row}>
            <Pressable
              style={[ps.btn, ps.btnGhost]}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('danger_cancel')}
            >
              <Text style={[ps.btnText, { fontFamily: f.bodyBold, color: color.ink }]}>{t('danger_cancel')}</Text>
            </Pressable>
            <Pressable
              style={[ps.btn, { backgroundColor: color.court }]}
              onPress={busy ? undefined : onSave}
              accessibilityRole="button"
              accessibilityLabel={t('confirm_dialog_confirm')}
            >
              <Text style={[ps.btnText, { fontFamily: f.bodyBold, color: color.white }]}>
                {busy ? '…' : t('confirm_dialog_confirm')}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const ps = StyleSheet.create({
  backdrop: {
    flex: 1, backgroundColor: 'rgba(16,22,27,0.5)',
    alignItems: 'center', justifyContent: 'center', padding: space.lg,
  },
  card: { width: '100%', maxWidth: 400, backgroundColor: color.paper, borderRadius: radius.card, padding: space.lg },
  title: { fontSize: 16, color: color.ink, marginBottom: space.sm },
  removeLink: { fontSize: 12.5, color: color.loss },
  row: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  btn: { flex: 1, borderRadius: radius.btn, paddingVertical: 12, alignItems: 'center' },
  btnGhost: { backgroundColor: color.card, borderWidth: 1, borderColor: color.line },
  btnText: { fontSize: 13.5 },
});

export default function CommunityDetail() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAuthStore((s) => s.user?.id);
  const { data: community } = useCommunityQuery(id);
  const { data: members } = useCommunityMembersQuery(id);
  const activeMembers = members?.active ?? [];
  const requestedMembers = members?.requested ?? [];
  const joinMutation = useJoinCommunityMutation(id);
  const leaveMutation = useLeaveCommunityMutation(id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  // Rally UX/Product PRD §6 — the Founder-only "manage this member's Admin
  // permissions" sheet, keyed to whichever member row was tapped.
  const [editingMember, setEditingMember] = useState<Membership | null>(null);

  if (!community) {
    return (
      <ScrollView style={s.sheet} contentContainerStyle={{ paddingBottom: space.xl }}>
        <StepHeader onBack={() => router.back()} safeTop />
        <Skeleton width="70%" height={19} style={{ marginBottom: space.sm }} />
        <Skeleton width="40%" height={14} style={{ marginBottom: space.md }} />
        <Skeleton width="100%" height={44} style={{ marginBottom: space.md }} />
        <Skeleton width="100%" height={100} />
      </ScrollView>
    );
  }

  const isActive = activeMembers.some((m) => m.userId === myId);
  const isRequested = !isActive && requestedMembers.some((m) => m.userId === myId);
  const myMembership = activeMembers.find((m) => m.userId === myId);
  const amFounder = myMembership?.role === 'founder';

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
      await joinMutation.mutateAsync();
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
            await leaveMutation.mutateAsync();
          } catch {
            // network errors are already toasted by the api client
          }
        },
      },
    ]);
  };

  return (
    <ScrollView style={s.sheet} contentContainerStyle={{ paddingBottom: space.xl }}>
      <StepHeader onBack={() => router.back()} safeTop />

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
          // PRD §6 — only the Founder can manage Admins, and never their
          // own row (no self-demotion/self-edit via this path).
          const canManage = amFounder && item.userId !== myId;
          return (
            <Pressable
              style={s.memberRow}
              onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId: item.userId } })}
            >
              <Avatar initials={initialsFromName(name)} tone={toneFromSeed(item.userId)} size={38} />
              <Text numberOfLines={1} style={[s.memberName, { fontFamily: f.body }]}>{name}</Text>
              {item.role === 'founder' ? (
                <Text style={s.founderTag}>{t('community_founder_tag')}</Text>
              ) : item.role === 'admin' ? (
                <Text style={s.adminTag}>{t('community_admin_tag')}</Text>
              ) : null}
              {canManage ? (
                <Pressable onPress={() => setEditingMember(item)} hitSlop={8} style={s.manageBtn}>
                  <Text style={[s.manageBtnText, { fontFamily: f.bodyMed }]}>
                    {item.role === 'admin' ? t('community_edit_permissions_btn') : t('community_make_admin_btn')}
                  </Text>
                </Pressable>
              ) : null}
            </Pressable>
          );
        }}
      />

      <AdminPermissionsSheet
        member={editingMember}
        communityId={id}
        onClose={() => setEditingMember(null)}
      />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg },
  name: { fontSize: 19, color: color.ink },
  sportsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  sportChip: { backgroundColor: color.courtSoft, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  sportChipText: { fontSize: 12.5, color: color.court },
  leaveLink: { fontSize: 12.5, color: color.loss },
  errorText: { fontSize: 12.5, color: color.loss, marginBottom: space.md },
  sectionLabel: { fontSize: 12, color: color.ink2, marginTop: space.md, marginBottom: space.sm },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 9 },
  memberName: { flex: 1, fontSize: 13.5, color: color.ink },
  founderTag: { fontSize: 10.5, color: color.court, textTransform: 'uppercase', letterSpacing: 0.4 },
  adminTag: { fontSize: 10.5, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.4 },
  manageBtn: { marginStart: space.xs },
  manageBtnText: { fontSize: 11.5, color: color.court },
});
