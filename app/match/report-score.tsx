/**
 * Report score — mono keypad, set-by-set entry. Submitting moves the
 * activity into the "waiting for opponent to confirm" gate (rendered
 * inline on the Home feed by DynamicActivityCard).
 */
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, useFonts2 } from '@/components/ui';
import { color, radius, space } from '@/theme/tokens';
import { Contact, resolveContact, useChatStore } from '@/store/chat';

type Side = 'you' | 'opp';
interface SetInput { you: string; opp: string; }

const MAX_SETS = 5;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0'] as const;

export default function ReportScore() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { conversationId, opponentId } = useLocalSearchParams<{ conversationId?: string; opponentId?: string }>();
  const conversation = useChatStore((s) => (conversationId ? s.conversations.find((c) => c.id === conversationId) : undefined));
  const postScore = useChatStore((s) => s.postScore);
  const reportAdHocMatch = useChatStore((s) => s.reportAdHocMatch);
  const resolvedOpponentId = conversation?.opponentId ?? opponentId;
  const [opponent, setOpponent] = useState<Contact | undefined>(undefined);

  // Stage 8 deliverable 6 — resolvedOpponentId now comes from a real
  // GET /users/search pick (app/challenge/pick-opponent.tsx), not just
  // the mock OPPONENTS array, so resolving it needs the real
  // GET /users/:id/profile fallback resolveContact() already provides.
  React.useEffect(() => {
    if (!resolvedOpponentId) return;
    let cancelled = false;
    resolveContact(resolvedOpponentId).then((c) => { if (!cancelled) setOpponent(c); });
    return () => { cancelled = true; };
  }, [resolvedOpponentId]);

  const [sets, setSets] = useState<SetInput[]>([{ you: '', opp: '' }]);
  const [active, setActive] = useState<{ i: number; side: Side }>({ i: 0, side: 'you' });

  if (!opponent) return null;

  const onKey = (key: (typeof KEYS)[number]) => {
    setSets((prev) => prev.map((s, i) => {
      if (i !== active.i) return s;
      const cur = s[active.side];
      if (key === 'back') return { ...s, [active.side]: cur.slice(0, -1) };
      if (cur.length >= 2) return s;
      return { ...s, [active.side]: cur + key };
    }));
  };

  const addSet = () => {
    if (sets.length >= MAX_SETS) return;
    setSets((prev) => [...prev, { you: '', opp: '' }]);
    setActive({ i: sets.length, side: 'you' });
  };

  const canSubmit = sets.some((s) => s.you !== '' && s.opp !== '');

  const onSubmit = async () => {
    const parsed = sets
      .filter((s) => s.you !== '' && s.opp !== '')
      .map((s) => ({ you: parseInt(s.you, 10), opp: parseInt(s.opp, 10) }));
    if (parsed.length === 0) return;

    try {
      if (conversationId) {
        await postScore(conversationId, parsed);
        router.dismissTo({ pathname: '/chat/[id]', params: { id: conversationId } });
      } else if (opponentId && opponent) {
        const newConversationId = await reportAdHocMatch(opponent, parsed);
        router.dismissTo({ pathname: '/chat/[id]', params: { id: newConversationId } });
      }
    } catch {
      // network/validation errors are already toasted by the api client
    }
  };

  return (
    <View style={s.sheet}>
      <View style={s.handle} />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('report_score_title', { name: opponent.name })}</Text>

      <ScrollView contentContainerStyle={{ paddingBottom: space.md }}>
        <View style={s.header}>
          <Text style={[s.headerLabel, { fontFamily: f.bodyMed }]}>{t('you_tag')}</Text>
          <Text style={[s.headerLabel, { fontFamily: f.bodyMed }]}>{opponent.name}</Text>
        </View>
        {sets.map((set, i) => (
          <View key={i} style={s.setRow}>
            <Pressable
              style={[s.scoreBox, active.i === i && active.side === 'you' && s.scoreBoxOn]}
              onPress={() => setActive({ i, side: 'you' })}
            >
              <Text style={s.scoreText}>{set.you || '–'}</Text>
            </Pressable>
            <Text style={[s.setLabel, { fontFamily: f.bodyMed }]}>{t('set_no', { n: i + 1 })}</Text>
            <Pressable
              style={[s.scoreBox, active.i === i && active.side === 'opp' && s.scoreBoxOn]}
              onPress={() => setActive({ i, side: 'opp' })}
            >
              <Text style={s.scoreText}>{set.opp || '–'}</Text>
            </Pressable>
          </View>
        ))}
        {sets.length < MAX_SETS ? (
          <Pressable style={s.addSet} onPress={addSet}>
            <Feather name="plus" size={14} color={color.court} />
            <Text style={[s.addSetText, { fontFamily: f.bodyBold }]}>{t('add_set')}</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View style={s.keypad}>
        {KEYS.map((k) => (
          <Pressable key={k} style={s.key} onPress={() => onKey(k)}>
            {k === 'back' ? (
              <Feather name="delete" size={18} color={color.ink} />
            ) : (
              <Text style={s.keyText}>{k}</Text>
            )}
          </Pressable>
        ))}
      </View>

      <Btn label={t('submit_score')} kind={canSubmit ? 'court' : 'ghost'} onPress={onSubmit} />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
  title: { fontSize: 17, color: color.ink, marginBottom: space.md },
  header: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.sm, marginBottom: space.sm },
  headerLabel: { fontSize: 12, color: color.ink2 },
  setRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  scoreBox: {
    width: 72, height: 52, borderRadius: radius.module, backgroundColor: color.card,
    borderWidth: 1.5, borderColor: color.line, alignItems: 'center', justifyContent: 'center',
  },
  scoreBoxOn: { borderColor: color.court, backgroundColor: color.courtSoft },
  scoreText: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 22, color: color.ink },
  setLabel: { fontSize: 11.5, color: color.ink3, textTransform: 'uppercase' },
  addSet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: space.sm },
  addSetText: { fontSize: 13, color: color.court },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md },
  key: {
    width: '31%', height: 48, borderRadius: radius.btn, backgroundColor: color.card,
    borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center',
  },
  keyText: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 18, color: color.ink },
});
