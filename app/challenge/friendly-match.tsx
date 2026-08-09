/**
 * Friendly Match invite composer — Player Connection & Game Discovery v1
 * §8.1. Reached from a profile's "Challenge" button
 * (app/profile/[userId].tsx). Ladder Match isn't offered from here — it
 * keeps its own existing entry point (ladder Rankings rows,
 * src/components/ladder.tsx), scoped to a real shared Stage Entry; this
 * screen only ever composes a Friendly Match invite (format + how long it
 * stays open), mirroring app/challenge/schedule.tsx's own sheet shape.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Chip, Skeleton, StepHeader, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';
import { fmtNum } from '@/i18n';
import { Contact, resolveContact, useChatStore } from '@/store/chat';

// The chip label composes fmtNum(n) with a plain, digit-free unit word
// (unit_hours_word/unit_days_word) side by side, rather than a single
// translated "{n} hours"-shaped sentence — live-verified (fa/RTL pass)
// that interpolating a fmtNum()-formatted numeral into an ICU `{n}`
// placeholder here renders plain ASCII digits regardless of locale, a
// real, narrow platform quirk this screen is the first to exercise
// (`charter_unit_hours`/`charter_unit_days` had no real call site before
// it to have caught this). fmtNum() called directly at render time, not
// routed through t()/ICU at all, renders correctly.
const DEADLINE_OPTIONS: Array<{ hours: number; unit: 'hours' | 'days'; n: number }> = [
  { hours: 6, unit: 'hours', n: 6 },
  { hours: 24, unit: 'hours', n: 24 },
  { hours: 72, unit: 'days', n: 3 },
  { hours: 168, unit: 'days', n: 7 },
];

export default function FriendlyMatchInvite() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { targetUserId } = useLocalSearchParams<{ targetUserId: string }>();
  const proposeFriendlyMatch = useChatStore((s) => s.proposeFriendlyMatch);

  const [target, setTarget] = useState<Contact | undefined>(undefined);
  const [format, setFormat] = useState<'singles' | 'doubles'>('singles');
  const [deadlineHours, setDeadlineHours] = useState(24);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!targetUserId) return;
    let cancelled = false;
    resolveContact(targetUserId).then((c) => { if (!cancelled) setTarget(c); });
    return () => { cancelled = true; };
  }, [targetUserId]);

  if (!target) {
    return (
      <View style={s.sheet}>
        <StepHeader onBack={() => router.back()} safeTop />
        <Skeleton width="60%" height={17} style={{ marginBottom: space.lg }} />
        <Skeleton width="30%" height={12} style={{ marginBottom: space.sm }} />
        <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.lg }}>
          <Skeleton width={90} height={32} radius={16} />
          <Skeleton width={90} height={32} radius={16} />
        </View>
        <Skeleton width="40%" height={12} style={{ marginBottom: space.sm }} />
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Skeleton width={70} height={32} radius={16} />
          <Skeleton width={70} height={32} radius={16} />
          <Skeleton width={70} height={32} radius={16} />
        </View>
      </View>
    );
  }

  const onSend = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const conversationId = await proposeFriendlyMatch(target, format, deadlineHours);
      router.dismissTo({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch {
      // network/validation errors are already toasted by the api client
      setSubmitting(false);
    }
  };

  return (
    <View style={s.sheet}>
      <StepHeader title={t('friendly_match_invite_title', { name: target.name })} onBack={() => router.back()} safeTop />

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('format_label')}</Text>
      <View style={s.chipWrap}>
        <Chip label={t('format_singles')} active={format === 'singles'} onPress={() => setFormat('singles')} />
        <Chip label={t('format_doubles')} active={format === 'doubles'} onPress={() => setFormat('doubles')} />
      </View>

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('friendly_match_deadline_label')}</Text>
      <View style={s.chipWrap}>
        {DEADLINE_OPTIONS.map((opt) => (
          <Chip
            key={opt.hours}
            label={`${fmtNum(opt.n)} ${t(opt.unit === 'hours' ? 'unit_hours_word' : 'unit_days_word')}`}
            active={deadlineHours === opt.hours}
            onPress={() => setDeadlineHours(opt.hours)}
          />
        ))}
      </View>

      <View style={{ marginTop: space.lg }}>
        <Btn label={submitting ? '…' : t('friendly_match_send_btn')} kind="court" onPress={submitting ? undefined : onSend} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg },
  label: { fontSize: 12.5, color: color.ink2, marginTop: space.md, marginBottom: space.sm },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
