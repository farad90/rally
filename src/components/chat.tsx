/**
 * Rally chat — Stage 4 domain UI (v2 §6). ConversationRow for the inbox
 * list, and structured message bubbles (schedule_proposal, score_submission)
 * for the thread screen. New message-kind bubbles get APPENDED here.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Feather } from '@expo/vector-icons';
import { Avatar, Btn, Card, Kicker, LtrRow, useFonts2 } from '@/components/ui';
import { color, radius, space } from '@/theme/tokens';
import { fmtDate, fmtNum, fmtRel } from '@/i18n';
import { Contact, Message, VENUES, slotDate } from '@/store/chat';

/* ------------------------------------------------------------------ */
/* Inbox row                                                            */
/* ------------------------------------------------------------------ */
export function conversationPreview(t: (k: string, opts?: Record<string, unknown>) => string, message: Message | undefined): string {
  if (!message) return '';
  if (message.kind === 'system') return t(message.system!.key, message.system!.params);
  if (message.kind === 'schedule_proposal') {
    if (message.schedule?.status === 'accepted') {
      const date = slotDate(message.schedule.dayOffset!, message.schedule.hour!);
      return `${t('kicker_scheduled')} · ${fmtDate(date, { day: 'numeric', month: 'short' })}`;
    }
    return t('preview_pending_schedule');
  }
  if (message.kind === 'training_request') return t('kicker_training_request');
  if (message.kind === 'friendly_match_proposal') {
    const fm = message.friendlyMatch!;
    if (fm.status === 'pending') return t('preview_friendly_match_pending');
    if (fm.status === 'accepted') return t('friendly_match_accepted_label');
    if (fm.status === 'declined') return t('friendly_match_declined_label');
    return t('friendly_match_expired_label');
  }
  if (message.score?.status === 'confirmed') {
    const won = message.score.youWon;
    const top = message.score.sets[0];
    return `${won ? t('preview_you_won') : t('preview_you_lost')} ${top.you}–${top.opp}`;
  }
  return t('preview_pending_score');
}

/** title/initials/tone are precomputed by the caller — a single dm just
 *  forwards the other person's contact info, a group joins member names
 *  (Stage 5 addition, see messages.tsx). Keeps this primitive ignorant
 *  of dm-vs-group. */
export function ConversationRow({ title, initials, tone, photoUrl, message, onPress }: {
  title: string; initials: string; tone: string; photoUrl?: string | null; message: Message | undefined; onPress: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <Pressable onPress={onPress} style={st.row}>
      <Avatar initials={initials} tone={tone} photoUrl={photoUrl} size={44} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[st.rowName, { fontFamily: f.bodyBold }]}>{title}</Text>
        <Text numberOfLines={1} style={[st.rowPreview, { fontFamily: f.body }]}>
          {conversationPreview(t, message)}
        </Text>
      </View>
      {message ? (
        <Text style={st.rowTime}>{fmtRel(0, 'minute')}</Text>
      ) : null}
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Schedule proposal bubble                                             */
/* ------------------------------------------------------------------ */
export function ScheduleBubble({ message, onProposeTime, onReportScore }: {
  message: Message; onProposeTime: () => void; onReportScore: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const sch = message.schedule!;

  if (sch.status === 'pending') {
    return (
      <Card>
        <Kicker icon="calendar" label={t('kicker_schedule_proposal')} />
        <View style={st.bubbleBody}>
          <Text style={[st.bubbleText, { fontFamily: f.body }]}>{t('waiting_schedule')}</Text>
          <View style={{ marginTop: space.sm }}>
            <Btn label={t('schedule_now')} kind="court" onPress={onProposeTime} />
          </View>
        </View>
      </Card>
    );
  }

  const venueName = VENUES.find((v) => v.id === sch.venueId)?.name ?? sch.venueId;
  const date = slotDate(sch.dayOffset!, sch.hour!);
  return (
    <Card>
      <Kicker icon="calendar" label={t('kicker_scheduled')} />
      <View style={st.bubbleBody}>
        <View style={st.fixture}>
          <Text style={[st.fixDay, { fontFamily: f.display }]}>
            {fmtDate(date, { weekday: 'short', day: 'numeric', month: 'long' })}
          </Text>
          <Text style={st.fixTime}>{fmtDate(date, { hour: '2-digit', minute: '2-digit', hour12: false })}</Text>
          <View style={st.pin}>
            <Feather name="map-pin" size={12} color={color.court} />
            <Text style={[st.pinText, { fontFamily: f.bodyMed }]}>{venueName} · {sch.court}</Text>
          </View>
        </View>
        <View style={{ marginTop: space.sm }}>
          <Btn label={t('report_score_btn')} kind="court" onPress={onReportScore} />
        </View>
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Score submission bubble                                              */
/* ------------------------------------------------------------------ */
export function ScoreBubble({ message, opponent, onConfirm }: {
  message: Message; opponent: Contact; onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const sc = message.score!;
  const winner = sc.youWon ? t('you_tag') : opponent.name;
  const loser = sc.youWon ? opponent.name : t('you_tag');

  return (
    <Card>
      <Kicker icon="award" label={t('kicker_score_submission')} />
      <View style={st.bubbleBody}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.sm }}>
          <Text style={[st.bubbleName, { fontFamily: f.bodyBold }]}>{winner}</Text>
          <Text style={[st.bubbleVs, { fontFamily: f.body }]}>{t('vs')}</Text>
          <Text style={[st.bubbleName, { fontFamily: f.bodyBold }]}>{loser}</Text>
        </View>
        <LtrRow style={{ justifyContent: 'center', gap: 6 }}>
          {sc.sets.map((s, i) => {
            const a = sc.youWon ? s.you : s.opp;
            const b = sc.youWon ? s.opp : s.you;
            return (
              <View key={i} style={st.set}>
                <Text style={[st.setNum, { color: a > b ? color.win : color.ink }]}>{fmtNum(a)}</Text>
                <Text style={[st.setNum, { color: color.ink3 }]}>{fmtNum(b)}</Text>
              </View>
            );
          })}
        </LtrRow>
        {sc.status === 'pending' ? (
          <>
            <View style={[st.pendingStrip, { marginTop: space.sm }]}>
              <View style={st.pulse} />
              <Text style={[st.bubbleText, { fontFamily: f.bodyMed }]}>
                {t('waiting_confirm', { name: opponent.name })}
              </Text>
            </View>
            <View style={{ marginTop: space.sm }}>
              <Btn label={t('sim_confirm')} kind="court" onPress={onConfirm} />
            </View>
          </>
        ) : null}
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Training request bubble — Coach doc §5. Stage 7.5 addition: the       */
/* backend has carried `training_request` messages since Stage 7 Phase 6 */
/* (BACKEND-PROGRESS.md: "additive, no frontend UI for it yet"). No      */
/* dedicated confirm endpoint like score — accept/decline goes through   */
/* /relationships/:id/accept|decline, which is what actually flips this  */
/* message's status server-side (see useChatStore.respondToTraining).    */
/* ------------------------------------------------------------------ */
export function TrainingRequestBubble({ message, other, onAccept, onDecline }: {
  message: Message; other: Contact; onAccept: () => void; onDecline: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const training = message.training!;

  return (
    <Card>
      <Kicker icon="user-plus" label={t('kicker_training_request')} />
      <View style={st.bubbleBody}>
        <Text style={[st.bubbleText, { fontFamily: f.body }]}>{t('training_request_body', { name: other.name })}</Text>
        {training.status === 'pending' ? (
          <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
            <View style={{ flex: 1 }}>
              <Btn label={t('training_accept_btn')} kind="court" onPress={onAccept} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn label={t('training_decline_btn')} kind="ghost" onPress={onDecline} />
            </View>
          </View>
        ) : (
          <Text style={[st.bubbleText, { fontFamily: f.bodyMed, marginTop: space.sm }]}>
            {t(training.status === 'accepted' ? 'training_accepted_label' : 'training_declined_label')}
          </Text>
        )}
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Friendly Match proposal bubble — Player Connection & Game Discovery v1  */
/* §8.1. Mirrors TrainingRequestBubble's shape, with one addition:         */
/* `isProposer` hides Accept/Decline from the side that can't legally      */
/* use them (the backend 403s a proposer responding to their own invite)  */
/* — permission-first UX (§14.10): hide, never show-then-reject. Once     */
/* accepted, offers the same "Report score" entry point ScheduleBubble's  */
/* own accepted state already uses (§8.2 — the existing reportAdHocMatch  */
/* flow, unchanged).                                                       */
/* ------------------------------------------------------------------ */
export function FriendlyMatchProposalBubble({ message, other, isProposer, onAccept, onDecline, onReportScore }: {
  message: Message; other: Contact; isProposer: boolean; onAccept: () => void; onDecline: () => void; onReportScore: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const fm = message.friendlyMatch!;

  return (
    <Card>
      <Kicker icon="zap" label={t('kicker_friendly_match')} />
      <View style={st.bubbleBody}>
        <Text style={[st.bubbleText, { fontFamily: f.body }]}>
          {t(isProposer ? 'friendly_match_waiting' : 'friendly_match_invite_body', { name: other.name })}
        </Text>
        <View style={[st.tag, { marginTop: space.sm }]}>
          <Text style={[st.tagText, { fontFamily: f.bodyMed }]}>{t(fm.format === 'singles' ? 'format_singles' : 'format_doubles')}</Text>
        </View>
        {fm.status === 'pending' && !isProposer ? (
          <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
            <View style={{ flex: 1 }}>
              <Btn label={t('accept_btn')} kind="court" onPress={onAccept} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn label={t('decline_btn')} kind="ghost" onPress={onDecline} />
            </View>
          </View>
        ) : null}
        {fm.status === 'accepted' ? (
          <>
            <Text style={[st.bubbleText, { fontFamily: f.bodyMed, marginTop: space.sm }]}>{t('friendly_match_accepted_label')}</Text>
            <View style={{ marginTop: space.sm }}>
              <Btn label={t('report_score_btn')} kind="court" onPress={onReportScore} />
            </View>
          </>
        ) : null}
        {fm.status === 'declined' || fm.status === 'expired' ? (
          <Text style={[st.bubbleText, { fontFamily: f.bodyMed, marginTop: space.sm }]}>
            {t(fm.status === 'declined' ? 'friendly_match_declined_label' : 'friendly_match_expired_label')}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* System message — quiet one-line notices (v2.1 §5: e.g. a group being */
/* created, a relationship ending). Stores a key+params, not raw text.  */
/* ------------------------------------------------------------------ */
export function SystemBubble({ message }: { message: Message }) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View style={st.systemRow}>
      <Text style={[st.systemText, { fontFamily: f.body }]}>{t(message.system!.key, message.system!.params)}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  rowName: { fontSize: 14, color: color.ink },
  rowPreview: { fontSize: 12.5, color: color.ink2, marginTop: 2 },
  rowTime: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 11, color: color.ink3 },

  bubbleBody: { paddingHorizontal: 14, paddingBottom: 14, paddingTop: 4 },
  bubbleText: { fontSize: 13, color: color.ink2, lineHeight: 19, flex: 1 },
  bubbleName: { fontSize: 13.5, color: color.ink },
  bubbleVs: { fontSize: 11, color: color.ink3 },

  tag: { alignSelf: 'flex-start', backgroundColor: color.courtSoft, borderRadius: radius.chip, paddingVertical: 4, paddingHorizontal: 10 },
  tagText: { fontSize: 11.5, color: color.court },

  fixture: { backgroundColor: color.paper, borderRadius: radius.module, padding: space.md, borderWidth: 1, borderColor: color.line },
  fixDay: { fontSize: 15, color: color.ink },
  fixTime: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 12.5, color: color.court, marginTop: 3, writingDirection: 'ltr' },
  pin: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  pinText: { fontSize: 12, color: color.court },

  set: { backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: 9, paddingVertical: 6, paddingHorizontal: 9, alignItems: 'center', gap: 3 },
  setNum: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 14, lineHeight: 16 },

  pendingStrip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: color.amberSoft, borderRadius: radius.module, padding: space.sm + 2 },
  pulse: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.amber },

  systemRow: { alignItems: 'center', paddingVertical: space.sm },
  systemText: { fontSize: 11.5, color: color.ink3, textAlign: 'center' },
});
