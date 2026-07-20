/**
 * Chat thread — v2 §6.3: scheduling and score confirmation happen here as
 * structured messages, not standalone screens. Opened from the Messages
 * inbox or directly from a feed activity card.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, useFonts2 } from '@/components/ui';
import { ScheduleBubble, ScoreBubble } from '@/components/chat';
import { color, space } from '@/theme/tokens';
import { findOpponent, useChatStore } from '@/store/chat';

export default function ChatThread() {
  const f = useFonts2();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversation = useChatStore((s) => s.conversations.find((c) => c.id === id));
  const allMessages = useChatStore((s) => s.messages);
  const confirmScore = useChatStore((s) => s.confirmScore);

  if (!conversation) return null;
  const opponent = findOpponent(conversation.opponentId)!;
  const sorted = allMessages
    .filter((m) => m.conversationId === id)
    .sort((a, b) => a.createdAt - b.createdAt);

  return (
    <View style={s.sheet}>
      <View style={s.handle} />
      <View style={s.header}>
        <Avatar initials={opponent.initials} tone={opponent.tone} size={40} />
        <Text style={[s.headerName, { fontFamily: f.bodyBold }]}>{opponent.name}</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: space.xl }}>
        {sorted.map((message) => {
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
          return (
            <View key={message.id} style={s.bubbleWrap}>
              <ScoreBubble
                message={message}
                opponent={opponent}
                onConfirm={() => confirmScore(id, message.id)}
              />
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.md },
  headerName: { fontSize: 17, color: color.ink },
  bubbleWrap: { marginBottom: space.sm },
});
