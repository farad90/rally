/**
 * Account sheet — v2 IA, opened from the TopBar avatar (v2 doc §5.1).
 * One-tap role switching lives here now (moved off the Me tab profile
 * cover, which is the public-facing profile per v2). Org/club dashboard
 * shortcuts are still a stub -- those ship with Organizer Desk (Stage 7).
 * No persisted role/session yet, so this is local-only mock state.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { StagePlaceholder, StepHeader, useFonts2 } from '@/components/ui';
import { color, radius, shadow, space } from '@/theme/tokens';

type Role = 'player' | 'org' | 'club';
const ROLES: Role[] = ['player', 'org', 'club'];

export default function Account() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const [roleIdx, setRoleIdx] = useState(0);

  const roleLabel = (r: Role) => (r === 'player' ? t('role_player') : r === 'org' ? t('role_org') : t('role_club'));

  return (
    <View style={s.sheet}>
      <StepHeader title={t('account_title')} onBack={() => router.back()} safeTop />

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('switch_role_label')}</Text>
      <View style={s.roleRow}>
        {ROLES.map((r, i) => {
          const on = i === roleIdx;
          return (
            <Pressable
              key={r}
              onPress={() => setRoleIdx(i)}
              style={[s.rolePill, shadow.card, on && s.rolePillOn]}
              accessibilityRole="button"
              accessibilityLabel={roleLabel(r)}
              accessibilityState={{ selected: on }}
            >
              <Text style={[s.rolePillText, { fontFamily: f.bodyBold }, on && s.rolePillTextOn]}>{roleLabel(r)}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[s.section, { fontFamily: f.bodyBold }]}>{t('me_settings')}</Text>
      <StagePlaceholder />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg },
  section: { fontSize: 13, color: color.ink2, marginTop: space.md, marginBottom: 10 },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  rolePill: {
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.chip, paddingVertical: 8, paddingHorizontal: 14,
  },
  rolePillOn: { backgroundColor: color.ink, borderColor: color.ink },
  rolePillText: { fontSize: 13, color: color.ink2 },
  rolePillTextOn: { color: color.white },
});
