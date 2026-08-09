/**
 * Rally UX/Product PRD Phase 4 — Following list (people only; community
 * follows are a separate concept, not shown here). Tier-gated server-side,
 * same as followers.tsx.
 */
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { useFollowingOfQuery } from '@/queries/social';
import { Follow } from '@/api/types';
import { color, space } from '@/theme/tokens';

export default function FollowingScreen() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const { data: following = [] } = useFollowingOfQuery(userId);
  const people = following.filter((flw) => flw.followeeType === 'user' && flw.followeeUser);

  const renderItem = ({ item }: { item: Follow }) => {
    const person = item.followeeUser!;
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
      <StepHeader title={t('following_title')} onBack={() => router.back()} safeTop />
      <FlatList
        data={people}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListEmptyComponent={<Text style={[s.empty, { fontFamily: f.body }]}>{t('no_following_yet')}</Text>}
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
