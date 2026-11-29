import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRoute } from 'wouter';
import { getConversation, getMessages, postScore, confirmScore, respondFriendlyMatch } from '../api/chat';
import { getPublicProfile } from '../api/profiles';
import { useAuthStore } from '../store/auth';
import { ApiError } from '../api/client';
import i18n, { fmtNum, t } from '../i18n';
import type { UserSearchResult, WireMessage } from '../api/types';
import { PlayerLink } from '../components/activity-cards';
import { UserPicker } from '../components/UserPicker';
import { Avatar, Button, Card, CardBody, CenterSpinner, ErrorBox, Input, Tag, fmtRelative } from '../components/ui';

const friendlyStatusLabel = (status: string): string => {
  const key = `w_challenge_status_${status}`;
  return i18n.exists(key) ? t(key) : status;
};

// System message keys are posted by PartnerRequestsService; the copy lives in
// the shared catalog (partner_*), generic on purpose (no per-user names).
const systemLabel = (key: string): string => (i18n.exists(key) ? t(key) : key);

export default function Chat() {
  const [, params] = useRoute('/chat/:id');
  const conversationId = params!.id;
  const myId = useAuthStore((s) => s.user?.id);
  const qc = useQueryClient();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scoreDraft, setScoreDraft] = useState<Array<{ you: string; opp: string }>>([{ you: '', opp: '' }]);
  // Score messages don't expose reportedByUserId on the wire (see
  // api/src/chat/mappers.ts's toWireMessage) — there's no way to derive
  // "am I the reporter" for a message from someone else's report or after
  // a reload. This local set only covers the common case (I just reported
  // it, this session) so I don't offer myself a pointless "confirm my own
  // score" button; a stale reload for the reporter will show it again —
  // a real, documented gap, not silently pretended away.
  const [reportedLocally, setReportedLocally] = useState<Set<string>>(new Set());
  // Doubles extension — the partner I'm naming when accepting a pending
  // doubles invite. One shared slot is enough: only one invite is ever
  // realistically pending+actionable at a time in a given conversation.
  const [acceptPartner, setAcceptPartner] = useState<UserSearchResult | null>(null);

  const conversation = useQuery({
    queryKey: ['conversation', conversationId],
    queryFn: () => getConversation(conversationId),
  });
  const isGroup = conversation.data?.type === 'group';
  const opponentId = conversation.data?.opponentId ?? undefined;
  const opponent = useQuery({
    queryKey: ['profile-basics', opponentId],
    queryFn: () => getPublicProfile(opponentId!),
    enabled: !!opponentId,
  });
  const memberIds = conversation.data?.memberIds ?? [];
  const members = useQuery({
    queryKey: ['profile-basics-many', memberIds],
    queryFn: () => Promise.all(memberIds.map((id) => getPublicProfile(id))),
    enabled: isGroup && memberIds.length > 0,
  });
  const messages = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => getMessages(conversationId),
  });
  const items = messages.data?.items ?? [];
  // Doubles extension — every partner id named across every
  // friendly_match_proposal in this conversation, batch-resolved once
  // (same "resolve a small extra set of ids up front" convention as the
  // group-conversation `members` query above).
  const partnerIds = Array.from(
    new Set(
      items.flatMap((m) =>
        m.kind === 'friendly_match_proposal' && m.friendlyMatch
          ? [m.friendlyMatch.proposerPartnerUserId, m.friendlyMatch.responderPartnerUserId].filter(
              (v): v is string => !!v,
            )
          : [],
      ),
    ),
  );
  const partnerProfiles = useQuery({
    queryKey: ['profile-basics-many-partners', partnerIds],
    queryFn: () => Promise.all(partnerIds.map((id) => getPublicProfile(id))),
    enabled: partnerIds.length > 0,
  });
  const partnerById = new Map((partnerProfiles.data ?? []).map((p) => [p.id, p]));

  function invalidate() {
    qc.invalidateQueries({ queryKey: ['messages', conversationId] });
  }

  async function respond(messageId: string, accept: boolean, partnerUserId?: string) {
    setError(null);
    setBusy(true);
    try {
      await respondFriendlyMatch(conversationId, messageId, accept, partnerUserId);
      setAcceptPartner(null);
      invalidate();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_invite_respond_failed'));
    } finally {
      setBusy(false);
    }
  }

  async function submitScore() {
    setError(null);
    const rows = scoreDraft.filter((s) => s.you !== '' || s.opp !== '');
    if (rows.length === 0) {
      setError(t('w_report_one_set'));
      return;
    }
    const parsed: Array<{ you: number; opp: number }> = [];
    for (let i = 0; i < rows.length; i++) {
      const you = Number(rows[i].you);
      const opp = Number(rows[i].opp);
      if (rows[i].you === '' || rows[i].opp === '' || !Number.isInteger(you) || !Number.isInteger(opp) || you < 0 || opp < 0) {
        setError(t('w_report_integers', { i: fmtNum(i + 1) }));
        return;
      }
      parsed.push({ you, opp });
    }
    setBusy(true);
    try {
      const msg = await postScore(conversationId, parsed);
      setReportedLocally((prev) => new Set(prev).add(msg.id));
      setScoreDraft([{ you: '', opp: '' }]);
      invalidate();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_report_failed'));
    } finally {
      setBusy(false);
    }
  }

  async function doConfirm(messageId: string) {
    setError(null);
    setBusy(true);
    try {
      await confirmScore(conversationId, messageId);
      invalidate();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_confirm_failed'));
    } finally {
      setBusy(false);
    }
  }

  if (conversation.isLoading || messages.isLoading) return <CenterSpinner />;
  if (conversation.error || !conversation.data) return <ErrorBox message={t('w_chat_not_found')} />;

  const hasScoreMessage = items.some((m) => m.kind === 'score_submission');
  const acceptedProposal = items.find(
    (m) => m.kind === 'friendly_match_proposal' && m.friendlyMatch?.status === 'accepted',
  );

  function renderMessage(m: WireMessage) {
    if (m.kind === 'friendly_match_proposal' && m.friendlyMatch) {
      const fm = m.friendlyMatch;
      const iAmProposer = fm.proposedByUserId === myId;
      const isDoubles = fm.format === 'doubles';
      const myPartnerId = iAmProposer ? fm.proposerPartnerUserId : fm.responderPartnerUserId;
      const theirPartnerId = iAmProposer ? fm.responderPartnerUserId : fm.proposerPartnerUserId;
      const myPartnerName = myPartnerId ? partnerById.get(myPartnerId)?.name : undefined;
      const theirPartnerName = theirPartnerId ? partnerById.get(theirPartnerId)?.name : undefined;
      return (
        <Card key={m.id}>
          <CardBody>
          <div className="row row--between">
            <span style={{ fontWeight: 700 }}>{t('w_fm_card_title', { format: isDoubles ? t('format_doubles') : t('format_singles') })}</span>
            <Tag kind={fm.status === 'accepted' ? 'win' : fm.status === 'pending' ? 'amber' : 'neutral'}>
              {friendlyStatusLabel(fm.status)}
            </Tag>
          </div>
          <span className="muted">{fmtRelative(new Date(m.createdAt).toISOString())}</span>
          {isDoubles && (myPartnerName || theirPartnerName) && (
            <div className="stack">
              <span className="muted">{t('w_my_team', { partner: myPartnerName ? ` + ${myPartnerName}` : '' })}</span>
              <span className="muted">
                {t('w_their_team', { name: opponent.data?.name ?? '...', partner: theirPartnerName ? ` + ${theirPartnerName}` : '' })}
                {theirPartnerName ? ` + ${theirPartnerName}` : ''}
              </span>
            </div>
          )}
          {fm.status === 'pending' && !iAmProposer && (
            <div className="stack">
              {isDoubles && (
                <div className="stack">
                  <span className="subtitle">{t('w_your_partner')}</span>
                  <UserPicker
                    selected={acceptPartner}
                    onSelect={setAcceptPartner}
                    onClear={() => setAcceptPartner(null)}
                    placeholder={t('w_fm_partner_ph')}
                  />
                </div>
              )}
              <div className="row">
                <Button
                  size="sm"
                  kind="accent"
                  disabled={busy || (isDoubles && !acceptPartner)}
                  onClick={() => respond(m.id, true, acceptPartner?.id)}
                >
                  {t('w_accept')}
                </Button>
                <Button size="sm" kind="ghost" disabled={busy} onClick={() => respond(m.id, false)}>
                  {t('w_decline')}
                </Button>
              </div>
            </div>
          )}
          {fm.status === 'pending' && iAmProposer && <p className="muted">{t('w_waiting_opponent_reply')}</p>}
          </CardBody>
        </Card>
      );
    }

    if (m.kind === 'score_submission' && m.score) {
      const s = m.score;
      const iReportedThis = reportedLocally.has(m.id);
      return (
        <Card key={m.id}>
          <CardBody>
          <div className="row row--between">
            <span style={{ fontWeight: 700 }}>{s.status === 'confirmed' ? t('w_result_final') : t('w_result_reported')}</span>
            <Tag kind={s.youWon ? 'win' : 'loss'}>{s.youWon ? t('w_you_won') : t('w_you_lost')}</Tag>
          </div>
          <p className="numeral">
            {s.sets.map((set, i) => (
              <span key={i}>
                {i > 0 && t('w_list_sep')}
                {set.you}-{set.opp}
              </span>
            ))}
          </p>
          {s.status === 'pending' && (iReportedThis ? <p className="muted">{t('w_waiting_opponent_confirm')}</p> : (
            <Button size="sm" kind="accent" disabled={busy} onClick={() => doConfirm(m.id)}>
              {t('w_confirm_result')}
            </Button>
          ))}
          </CardBody>
        </Card>
      );
    }

    if (m.kind === 'system' && m.system) {
      return (
        <p key={m.id} className="muted" style={{ textAlign: 'center' }}>
          {systemLabel(m.system.key)} · {fmtRelative(new Date(m.createdAt).toISOString())}
        </p>
      );
    }

    return null;
  }

  return (
    <div className="stack">
      {opponent.data && (
        <PlayerLink userId={opponent.data.id}>
          <div className="row">
            <Avatar initials={opponent.data.initials} tone={opponent.data.tone} avatarUrl={opponent.data.avatarUrl} size={40} />
            <p className="title">{opponent.data.name}</p>
          </div>
        </PlayerLink>
      )}
      {isGroup && (
        <div className="row row--wrap">
          <p className="title">{t('w_group_chat')}</p>
          {(members.data ?? []).map((m) => (
            <PlayerLink key={m.id} userId={m.id}>
              <div className="row">
                <Avatar initials={m.initials} tone={m.tone} avatarUrl={m.avatarUrl} size={28} />
                <span className="muted">{m.name}</span>
              </div>
            </PlayerLink>
          ))}
        </div>
      )}
      {error && <ErrorBox message={error} />}

      <div className="stack">{items.map(renderMessage)}</div>

      {acceptedProposal && !hasScoreMessage && (
        <Card>
          <CardBody>
          <p style={{ fontWeight: 700 }}>{t('w_report_friendly_title')}</p>
          <p className="subtitle">
            {acceptedProposal.friendlyMatch?.format === 'doubles'
              ? t('w_report_enter_each_teams', { unit: t('w_unit_set') })
              : t('w_report_enter_each', { unit: t('w_unit_set') })}
          </p>
          {scoreDraft.map((s, i) => (
            <div className="row" key={i}>
              <Input
                type="number"
                min={0}
                placeholder={t('w_you')}
                value={s.you}
                onChange={(e) => setScoreDraft((prev) => prev.map((row, idx) => (idx === i ? { ...row, you: e.target.value } : row)))}
              />
              <span className="muted">–</span>
              <Input
                type="number"
                min={0}
                placeholder={t('w_opponent')}
                value={s.opp}
                onChange={(e) => setScoreDraft((prev) => prev.map((row, idx) => (idx === i ? { ...row, opp: e.target.value } : row)))}
              />
            </div>
          ))}
          <div className="row">
            <Button size="sm" kind="ghost" onClick={() => setScoreDraft((prev) => [...prev, { you: '', opp: '' }])}>
              {t('w_add_unit', { unit: t('w_unit_set') })}
            </Button>
            {scoreDraft.length > 1 && (
              <Button size="sm" kind="ghost" onClick={() => setScoreDraft((prev) => prev.slice(0, -1))}>
                {t('w_remove_last_unit', { unit: t('w_unit_set') })}
              </Button>
            )}
          </div>
          <Button kind="accent" block disabled={busy} onClick={submitScore}>
            {busy ? '...' : t('w_report_title')}
          </Button>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
