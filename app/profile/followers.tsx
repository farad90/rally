/**
 * Rally UX/Product PRD Phase 4 — Followers list, reached from a profile's
 * new Followers/Following/Communities count row. Tier-gated server-side
 * (FollowsController) — a private profile's followers come back `[]`, not
 * a thrown error, rendered here as the same empty state a genuinely
 * follower-less profile would show (no distinct "private" messaging
 * needed, since a stranger already can't see the profile at all to get
 * here).
 */
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { useFollowersOfQuery } from '@/queries/social';
import { Follow } from '@/api/types';
import { color, space } from '@/theme/tokens';

export default function FollowersScreen() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const { data: followers = [] } = useFollowersOfQuery(userId);

  const renderItem = ({ item }: { item: Follow }) => {
    const person = item.follower;
    if (!person) return null;
    return (
      <Pressable
        style={s.row}
        onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId: person.id } })}
        accessibilityRole="button"
      >
        <Avatar initials={person.initials} tone={person.tone} photoUrl={person.avatarUrl} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[s.name, { fontFamily: f.bodyMed }]}>{person.name}</Text>
          <Text numberOfLines={1} style={[s.username, { fontFamily: f.body }]}>{`@${person.username}`}</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <Screen>
      <StepHeader title={t('followers_title')} onBack={() => router.back()} safeTop />
      <FlatList
        data={followers}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListEmptyComponent={<Text style={[s.empty, { fontFamily: f.body }]}>{t('no_followers_yet')}</Text>}
        contentContainerStyle={{ paddingBottom: space.xl }}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  name: { fontSize: 14.5, color: color.ink },
  username: { fontSize: 12.5, color: color.ink3, marginTop: 1 },
  empty: { fontSize: 13, color: color.ink3, textAlign: 'center', marginTop: space.xl },
});
