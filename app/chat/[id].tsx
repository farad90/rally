/**
 * Chat thread — v2 §6.3: scheduling and score confirmation happen here as
 * structured messages, not standalone screens. Opened from the Messages
 * inbox or directly from a feed activity card. Stage 5 addition: group
 * threads (Partner Finder acceptance) render a joined-names header and
 * support the 'system' message kind — no new machinery, same bubbles.
 */
import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Skeleton, StepHeader, useFonts2 } from '@/components/ui';
import { FriendlyMatchProposalBubble, ScheduleBubble, ScoreBubble, SystemBubble, TrainingRequestBubble } from '@/components/chat';
import { color, space } from '@/theme/tokens';
import { findPerson, useChatStore } from '@/store/chat';
import { useAuthStore } from '@/store/auth';

export default function ChatThread() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversation = useChatStore((s) => s.conversations.find((c) => c.id === id));
  const allMessages = useChatStore((s) => s.messages);
  const confirmScore = useChatStore((s) => s.confirmScore);
  const respondToTraining = useChatStore((s) => s.respondToTraining);
  const respondToFriendlyMatch = useChatStore((s) => s.respondToFriendlyMatch);
  const myId = useAuthStore((s) => s.user?.id);
  const fetchMessages = useChatStore((s) => s.fetchMessages);
  const fetchOlderMessages = useChatStore((s) => s.fetchOlderMessages);
  // Roadmap V2 A9 — undefined = not fetched yet, null = exhausted (no
  // earlier page), a string = there IS an older page to load.
  const hasOlder = useChatStore((s) => typeof s.messagesNextBefore[id ?? ''] === 'string');
  const loadingOlder = useChatStore((s) => s.loadingOlderMessages[id ?? ''] ?? false);

  useEffect(() => {
    if (id) fetchMessages(id).catch(() => {});
  }, [id, fetchMessages]);

  if (!conversation) {
    return (
      <View style={s.sheet}>
        <StepHeader onBack={() => router.back()} safeTop />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.lg }}>
          <Skeleton width={36} height={36} radius={18} />
          <Skeleton width="40%" height={15} />
        </View>
        <Skeleton width="55%" height={36} radius={18} style={{ marginBottom: space.sm, alignSelf: 'flex-start' }} />
        <Skeleton width="65%" height={36} radius={18} style={{ marginBottom: space.sm, alignSelf: 'flex-end' }} />
        <Skeleton width="45%" height={36} radius={18} style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  }

  const isGroup = !!conversation.memberIds;
  const members = isGroup
    ? conversation.memberIds!.map((mid) => findPerson(mid)).filter((p): p is NonNullable<typeof p> => !!p)
    : [];
  const contact = isGroup ? undefined : findPerson(conversation.opponentId!)!;
  const headerName = isGroup ? members.map((m) => m.name).join(', ') : contact!.name;

  const sorted = allMessages
    .filter((m) => m.conversationId === id)
    .sort((a, b) => a.createdAt - b.createdAt);

  return (
    <View style={s.sheet}>
      <StepHeader onBack={() => router.back()} safeTop />
      <Pressable
        style={s.header}
        disabled={isGroup}
        onPress={isGroup ? undefined : () => router.push({ pathname: '/profile/[userId]', params: { userId: contact!.id } })}
      >
        {isGroup ? (
          <View style={s.groupAvatars}>
            {members.slice(0, 3).map((m, i) => (
              <View key={m.id} style={[i > 0 && s.groupAvatarOverlap]}>
                <Avatar initials={m.initials} tone={m.tone} photoUrl={m.avatarUrl} size={36} />
              </View>
            ))}
          </View>
        ) : (
          <Avatar initials={contact!.initials} tone={contact!.tone} photoUrl={contact!.avatarUrl} size={40} />
        )}
        <Text numberOfLines={1} style={[s.headerName, { fontFamily: f.bodyBold }]}>{headerName}</Text>
      </Pressable>

      <ScrollView contentContainerStyle={{ paddingBottom: space.xl }}>
        {sorted.length === 0 ? (
          <Text style={[s.emptyText, { fontFamily: f.body }]}>{t('chat_empty')}</Text>
        ) : null}
        {hasOlder ? (
          <Pressable
            style={s.loadEarlier}
            onPress={loadingOlder ? undefined : () => fetchOlderMessages(id!).catch(() => {})}
            hitSlop={6}
          >
            {loadingOlder ? (
              <ActivityIndicator color={color.court} size="small" />
            ) : (
              <Text style={[s.loadEarlierText, { fontFamily: f.bodyMed }]}>{t('chat_load_earlier')}</Text>
            )}
          </Pressable>
        ) : null}
        {sorted.map((message) => {
          if (message.kind === 'system') {
            return <SystemBubble key={message.id} message={message} />;
          }
          if (message.kind === 'schedule_proposal') {
            return (
              <View key={message.id} style={s.bubbleWrap}>
                <ScheduleBubble
                  message={message}
                  onProposeTime={() => router.push({ pathname: '/challenge/schedule', params: { conversationId: id } })}
                  onReportScore={() => router.push({ pathname: '/match/report-score', params: { conversationId: id } })}
                />
              </View>
            );
          }
          if (message.kind === 'training_request') {
            return (
              <View key={message.id} style={s.bubbleWrap}>
                <TrainingRequestBubble
                  message={message}
                  other={contact ?? members[0]}
                  onAccept={() => { respondToTraining(id, message.training!.relationshipId, true).catch(() => {}); }}
                  onDecline={() => { respondToTraining(id, message.training!.relationshipId, false).catch(() => {}); }}
                />
              </View>
            );
          }
          if (message.kind === 'friendly_match_proposal') {
            return (
              <View key={message.id} style={s.bubbleWrap}>
                <FriendlyMatchProposalBubble
                  message={message}
                  other={contact ?? members[0]}
                  isProposer={message.friendlyMatch!.proposedByUserId === myId}
                  onAccept={() => { respondToFriendlyMatch(id, message.id, true).catch(() => {}); }}
                  onDecline={() => { respondToFriendlyMatch(id, message.id, false).catch(() => {}); }}
                  onReportScore={() => router.push({ pathname: '/match/report-score', params: { conversationId: id } })}
                />
              </View>
            );
          }
          return (
            <View key={message.id} style={s.bubbleWrap}>
              <ScoreBubble
                message={message}
                opponent={contact!}
                onConfirm={() => { confirmScore(id, message.id).catch(() => {}); }}
              />
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.md },
  headerName: { fontSize: 17, color: color.ink, flexShrink: 1 },
  groupAvatars: { flexDirection: 'row' },
  groupAvatarOverlap: { marginStart: -10, borderWidth: 2, borderColor: color.paper, borderRadius: 20 },
  bubbleWrap: { marginBottom: space.sm },
  emptyText: { fontSize: 13, color: color.ink2, textAlign: 'center', marginTop: space.xl },
  loadEarlier: { alignItems: 'center', paddingVertical: space.sm, marginBottom: space.sm },
  loadEarlierText: { fontSize: 12.5, color: color.court },
});
