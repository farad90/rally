/**
 * Messages — v2 IA real inbox (v2 §6.1: "one inbox in Messages"). Lists
 * conversations auto-provisioned when a challenge is accepted or an
 * ad-hoc match is reported; tapping opens the thread.
 */
import React, { useEffect } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { ConversationRow } from '@/components/chat';
import { useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';
import { findPerson, latestMessage, useChatStore } from '@/store/chat';

export default function Messages() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const conversations = useChatStore((s) => s.conversations);
  const messages = useChatStore((s) => s.messages);
  const fetchConversations = useChatStore((s) => s.fetchConversations);

  useEffect(() => {
    fetchConversations().catch(() => {});
  }, [fetchConversations]);

  const sorted = [...conversations].sort((a, b) => {
    const ma = latestMessage(messages, a.id)?.createdAt ?? a.createdAt;
    const mb = latestMessage(messages, b.id)?.createdAt ?? b.createdAt;
    return mb - ma;
  });

  return (
    <View style={s.sheet}>
      <View style={s.handle} />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('messages_title')}</Text>
      {sorted.length === 0 ? (
        <Text style={[s.empty, { fontFamily: f.body }]}>{t('messages_empty')}</Text>
      ) : (
        <FlatList
          data={sorted}
          keyExtractor={(c) => c.id}
          renderItem={({ item }) => {
            const message = latestMessage(messages, item.id);
            let title: string; let initials: string; let tone: string; let photoUrl: string | null | undefined;
            if (item.memberIds) {
              const members = item.memberIds.map((id) => findPerson(id)).filter((p): p is NonNullable<typeof p> => !!p);
              title = members.map((m) => m.name).join(', ');
              initials = 'GR';
              tone = 'a2';
              photoUrl = undefined;
            } else {
              const contact = findPerson(item.opponentId!)!;
              title = contact.name;
              initials = contact.initials;
              tone = contact.tone;
              photoUrl = contact.avatarUrl;
            }
            return (
              <ConversationRow
                title={title}
                initials={initials}
                tone={tone}
                photoUrl={photoUrl}
                message={message}
                onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}
              />
            );
          }}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  title: { fontSize: 19, color: color.ink, marginBottom: space.md },
  empty: { fontSize: 13.5, color: color.ink2, textAlign: 'center', marginTop: space.xl },
});
