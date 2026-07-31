/** Home — Stage 2: the live feed with all 8 card types on mock data. */
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Chip, ChipRow, TopBar } from '@/components/ui';
import { Feed } from '@/components/feed';
import { color, shadow, space } from '@/theme/tokens';
import { unreadCount, useNotificationsStore } from '@/store/notifications';

const CHIP_KEYS = ['chip_all', 'chip_ladders', 'chip_clubs', 'chip_conn', 'chip_tours'] as const;

export default function Home() {
  const { t } = useTranslation();
  const router = useRouter();
  const [active, setActive] = useState<string>('chip_all');
  const unread = useNotificationsStore((s) => unreadCount(s.items)) > 0;
  return (
    <View style={{ flex: 1, backgroundColor: color.paper }}>
      <TopBar onAvatar={() => router.push('/account')} onMessages={() => router.push('/messages')} unread={unread} />
      <Feed
        header={
          <ChipRow>
            {CHIP_KEYS.map((k) => (
              <Chip key={k} label={t(k)} active={active === k} onPress={() => setActive(k)} />
            ))}
          </ChipRow>
        }
      />
      <Pressable
        style={({ pressed }) => [s.fab, shadow.lift, pressed && { transform: [{ scale: 0.94 }] }]}
        onPress={() => router.push('/create')}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={t('create_title')}
      >
        <Feather name="plus" size={24} color={color.white} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  fab: {
    position: 'absolute', end: space.lg, bottom: space.lg,
    width: 56, height: 56, borderRadius: 28, backgroundColor: color.court,
    alignItems: 'center', justifyContent: 'center',
  },
});
