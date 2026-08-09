/**
 * Rally UX/Product PRD Phase 4 — Communities list on a profile, ANY active
 * role (unlike the Founder/Admin-only managed-communities list the `+`
 * menu gates on). Reuses the Founder/Admin tag copy/style precedent from
 * app/community/[id].tsx's own member list.
 */
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Screen, StepHeader, useFonts2 } from '@/components/ui';
import { useProfileCommunitiesQuery } from '@/queries/profileAggregates';
import { ProfileCommunityEntry } from '@/api/types';
import { color, space } from '@/theme/tokens';

export default function ProfileCommunitiesScreen() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const { data: communities = [] } = useProfileCommunitiesQuery(userId);

  const renderItem = ({ item }: { item: ProfileCommunityEntry }) => (
    <Pressable
      style={s.row}
      onPress={() => router.push({ pathname: '/community/[id]', params: { id: item.communityId } })}
      accessibilityRole="button"
    >
      <View style={s.icon}>
        <Feather name="users" size={16} color={color.court} />
      </View>
      <Text numberOfLines={1} style={[s.name, { fontFamily: f.bodyMed }]}>{item.name}</Text>
      {item.role === 'founder' ? (
        <Text style={s.founderTag}>{t('community_founder_tag')}</Text>
      ) : item.role === 'admin' ? (
        <Text style={s.adminTag}>{t('community_admin_tag')}</Text>
      ) : null}
    </Pressable>
  );

  return (
    <Screen>
      <StepHeader title={t('profile_communities_label')} onBack={() => router.back()} safeTop />
      <FlatList
        data={communities}
        keyExtractor={(item) => item.communityId}
        renderItem={renderItem}
        ListEmptyComponent={<Text style={[s.empty, { fontFamily: f.body }]}>{t('no_communities_yet')}</Text>}
        contentContainerStyle={{ paddingBottom: space.xl }}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: color.courtSoft, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, fontSize: 14.5, color: color.ink },
  founderTag: { fontSize: 10.5, color: color.court, textTransform: 'uppercase', letterSpacing: 0.4 },
  adminTag: { fontSize: 10.5, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.4 },
  empty: { fontSize: 13, color: color.ink3, textAlign: 'center', marginTop: space.xl },
});
