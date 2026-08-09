/**
 * Create community (item 15) — POST /communities already existed and
 * worked (creator becomes an active `manager` Membership automatically,
 * see CommunitiesService.create), there was just no frontend route to
 * reach it. Kept deliberately small (a single form, not a wizard) — a
 * community only has 4 real fields to set at creation time, unlike a
 * competition's much larger rule surface.
 */
import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Btn, Screen, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { MultiSelectRow, SelectRow } from '@/components/competition-forms';
import { SPORT_CONFIGS } from '@/components/explore';
import { useCreateCommunityMutation } from '@/queries/community';
import { CommunityVisibility, JoinPolicy, SportId } from '@/api/types';
import { ApiError } from '@/api/errors';
import { color, space } from '@/theme/tokens';

export default function NewCommunity() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const [name, setName] = useState('');
  const [sports, setSports] = useState<SportId[]>([]);
  const [visibility, setVisibility] = useState<CommunityVisibility>('public');
  const [joinPolicy, setJoinPolicy] = useState<JoinPolicy>('open');
  const [touched, setTouched] = useState(false);
  const create = useCreateCommunityMutation();

  const nameError = touched && !name.trim() ? t('community_name_error') : undefined;
  const valid = name.trim().length > 0 && sports.length > 0;

  const onCreate = () => {
    setTouched(true);
    if (!valid || create.isPending) return;
    create.mutate(
      { name: name.trim(), sports, visibility, joinPolicy },
      { onSuccess: (community) => router.replace({ pathname: '/community/[id]', params: { id: community.id } }) },
    );
  };

  return (
    <Screen>
      <StepHeader title={t('community_new_title')} onBack={() => router.back()} safeTop />
      <TextField label={t('community_name_label')} value={name} onChangeText={setName} placeholder={t('community_name_placeholder')} error={nameError} />
      <MultiSelectRow
        label={t('community_sports_label')}
        value={sports}
        onChange={setSports}
        options={SPORT_CONFIGS.map((c) => ({ value: c.id, label: t(c.nameKey) }))}
      />
      <SelectRow
        label={t('community_visibility_label')}
        value={visibility}
        onChange={setVisibility}
        options={[
          { value: 'public', label: t('privacy_visibility_public') },
          { value: 'private', label: t('privacy_visibility_private') },
        ]}
      />
      <SelectRow
        label={t('community_join_policy_label')}
        value={joinPolicy}
        onChange={setJoinPolicy}
        options={[
          { value: 'open', label: t('join_policy_open') },
          { value: 'request_approval', label: t('join_policy_request_approval') },
          { value: 'invite_only', label: t('join_policy_invite_only') },
        ]}
      />
      {create.isError ? (
        <Text style={[s.errorText, { fontFamily: f.body }]}>
          {/* PRD §6 — "An Organizer can only found one Community." Surfaces
              CommunitiesService.create's 409 with its real message instead
              of the generic network-error fallback used for everything
              else. */}
          {create.error instanceof ApiError && create.error.status === 409
            ? t('community_already_founder_error')
            : t('toast_network_error')}
        </Text>
      ) : null}
      <Btn
        label={create.isPending ? '…' : t('community_create_btn')}
        kind={valid && !create.isPending ? 'court' : 'ghost'}
        onPress={onCreate}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  errorText: { fontSize: 12.5, color: color.loss, textAlign: 'center', marginTop: space.sm },
});
