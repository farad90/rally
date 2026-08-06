/**
 * Roadmap V2 B11 — the presentational half of src/components/explore.tsx
 * (split 2026-08-02, continuing feed.tsx/feed-cards.tsx's own precedent):
 * every row/card/shelf component `ExploreScreen` renders through, plus
 * `SPORT_CONFIGS` (moved here rather than left in explore.tsx, since it's
 * used by these card components as heavily as by the screen itself —
 * explore.tsx re-exports it unchanged so every external `import {
 * SPORT_CONFIGS } from '@/components/explore'` keeps working with zero
 * import-site changes, same as feed.tsx's own COMPETITION re-export).
 * explore.tsx still owns the screen orchestration (search/filter state,
 * data fetching, the three render modes) and imports these components
 * back in.
 */
import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Feather } from '@expo/vector-icons';
import { Avatar, Card, Chip, RoleChip, useFonts2 } from '@/components/ui';
import { color, radius, shadow, space } from '@/theme/tokens';
import { fmtDate, fmtNum } from '@/i18n';
import { SportConfig } from '@/types/engine';
import { useAuthStore } from '@/store/auth';
import { CoachDirectoryEntry, PartnerRequestPurpose, WirePartnerRequest } from '@/api/types';

// v1 §9 — shared label lookups for the new purpose axis and the extended
// (now 3-value) format, reused by both PartnerShelfCard and
// PartnerRequestRow below rather than duplicated per component.
const PURPOSE_LABEL_KEY: Record<PartnerRequestPurpose, string> = {
  match: 'purpose_match', practiceRally: 'purpose_practice_rally',
  friendlyGame: 'purpose_friendly_game', training: 'purpose_training',
};
function formatLabelKey(format: WirePartnerRequest['format']): string {
  if (format === 'singles') return 'format_singles';
  if (format === 'mixedDoubles') return 'format_mixed_doubles';
  return 'format_doubles';
}

/* ------------------------------------------------------------------ */
/* Sport is configuration — CLAUDE.md v2 rule. Every filter/chip below   */
/* iterates this array; nothing branches on a literal sport string.     */
/* ------------------------------------------------------------------ */
export const SPORT_CONFIGS: SportConfig[] = [
  { id: 'tennis', nameKey: 'sport_tennis', icon: 'zap' },
  { id: 'padel', nameKey: 'sport_padel', icon: 'zap' },
  { id: 'pickleball', nameKey: 'sport_pickleball', icon: 'zap' },
];

/* ------------------------------------------------------------------ */
/* Shared result row — Players/Coaches/Competitions/Clubs/Events/Venues */
/* all render through this; no new card anatomy per section.           */
/* ------------------------------------------------------------------ */
export function ResultRow({ initials, tone, icon, name, subtitle, coach, action, onPress }: {
  initials?: string; tone?: string; icon?: keyof typeof Feather.glyphMap;
  name: string; subtitle: string; coach?: boolean; action?: React.ReactNode; onPress?: () => void;
}) {
  const f = useFonts2();
  const body = (
    <>
      {initials ? (
        <Avatar initials={initials} tone={tone ?? 'a1'} size={40} />
      ) : (
        <View style={st.iconAvatar}><Feather name={icon ?? 'circle'} size={16} color={color.court} /></View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text numberOfLines={1} style={[st.rowName, { fontFamily: f.bodyBold }]}>{name}</Text>
          {coach ? <RoleChip kind="coach" /> : null}
        </View>
        <Text numberOfLines={1} style={[st.rowSub, { fontFamily: f.body }]}>{subtitle}</Text>
      </View>
      {action}
    </>
  );
  return onPress ? (
    <Pressable style={[st.row, shadow.card]} onPress={onPress}>{body}</Pressable>
  ) : (
    <View style={[st.row, shadow.card]}>{body}</View>
  );
}

/* ------------------------------------------------------------------ */
/* Search bar                                                           */
/* ------------------------------------------------------------------ */
export function SearchBar({ value, onChange, onFocus, onBlur }: {
  value: string; onChange: (v: string) => void; onFocus: () => void; onBlur: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View style={[st.searchBar, shadow.card]}>
      <Feather name="search" size={17} color={color.ink3} />
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={t('search_placeholder')}
        placeholderTextColor={color.ink3}
        style={[st.searchInput, { fontFamily: f.body, color: color.ink }]}
      />
      {value ? (
        <Pressable onPress={() => onChange('')} hitSlop={8}>
          <Feather name="x" size={16} color={color.ink3} />
        </Pressable>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Filter chip row — sport/distance/level (+ language for coaches)      */
/* ------------------------------------------------------------------ */
export function FilterRow({ label, options, active, onChange }: {
  label: string; options: Array<{ key: string; label: string }>; active: string; onChange: (k: string) => void;
}) {
  const f = useFonts2();
  return (
    <View style={{ marginBottom: space.sm }}>
      <Text style={[st.filterLabel, { fontFamily: f.bodyMed }]}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {options.map((o) => (
          <Chip key={o.key} label={o.label} active={active === o.key} onPress={() => onChange(o.key)} />
        ))}
      </ScrollView>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Zero-state shelves — horizontal rails, Stage 3 card visual language  */
/* (competition.tsx's Discover strip), no new card anatomy.             */
/* ------------------------------------------------------------------ */
export function Shelf({ title, children }: { title: string; children: React.ReactNode }) {
  const f = useFonts2();
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold, marginBottom: space.sm }]}>{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 2 }}>
        {children}
      </ScrollView>
    </View>
  );
}

export function ShelfCard({ initials, tone, icon, name, subtitle, onPress }: {
  initials?: string; tone?: string; icon?: keyof typeof Feather.glyphMap; name: string; subtitle: string; onPress?: () => void;
}) {
  const f = useFonts2();
  const body = (
    <>
      {initials ? <Avatar initials={initials} tone={tone ?? 'a1'} size={34} /> : (
        <View style={st.shelfIcon}><Feather name={icon ?? 'circle'} size={15} color={color.court} /></View>
      )}
      <Text numberOfLines={2} style={[st.shelfName, { fontFamily: f.bodyBold }]}>{name}</Text>
      <Text numberOfLines={1} style={[st.shelfSub, { fontFamily: f.body }]}>{subtitle}</Text>
    </>
  );
  return onPress ? (
    <Pressable style={[st.shelfCard, shadow.card]} onPress={onPress}>{body}</Pressable>
  ) : (
    <View style={[st.shelfCard, shadow.card]}>{body}</View>
  );
}

export function CoachShelfCard({ coach, onPress, onContact }: { coach: CoachDirectoryEntry; onPress: () => void; onContact: () => void; }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const sportLabel = coach.sportsCoached.map((sc) => t(SPORT_CONFIGS.find((c) => c.id === sc.sport)!.nameKey)).join(' · ');
  return (
    <Pressable style={[st.shelfCard, shadow.card]} onPress={onPress}>
      <Avatar initials={coach.initials} tone={coach.tone} size={34} />
      <Text numberOfLines={1} style={[st.shelfName, { fontFamily: f.bodyBold }]}>{coach.name}</Text>
      <Text numberOfLines={1} style={[st.shelfSub, { fontFamily: f.body }]}>{sportLabel}</Text>
      <Pressable style={st.contactBtnSmall} onPress={onContact}>
        <Text style={[st.contactBtnText, { fontFamily: f.bodyBold }]}>{t('contact_btn')}</Text>
      </Pressable>
    </Pressable>
  );
}

export function PartnerShelfCard({ request, onApply }: { request: WirePartnerRequest; onApply: () => void; }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const myId = useAuthStore((s) => s.user?.id) ?? '';
  const date = new Date(request.scheduledAt);
  const applied = request.applicants.some((a) => a.id === myId);
  return (
    <View style={[st.shelfCard, st.shelfCardWide, shadow.card]}>
      <Text numberOfLines={1} style={[st.shelfName, { fontFamily: f.bodyBold }]}>
        {t(SPORT_CONFIGS.find((c) => c.id === request.sportId)!.nameKey)} · {t(formatLabelKey(request.format))}
      </Text>
      <Text numberOfLines={1} style={[st.shelfSub, { fontFamily: f.body }]}>
        {fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' })} · {fmtDate(date, { hour: '2-digit', minute: '2-digit', hour12: false })}
      </Text>
      <Pressable style={[st.applyBtn, applied && st.applyBtnOn]} onPress={onApply} disabled={applied}>
        <Text style={[st.applyBtnText, { fontFamily: f.bodyBold }, applied && st.applyBtnTextOn]}>{applied ? t('applied_label') : t('apply_btn')}</Text>
      </Pressable>
    </View>
  );
}

/* ------------------------------------------------------------------ */
export function SearchSection({ title, count, onSeeAll, children }: {
  title: string; count: number; onSeeAll: () => void; children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  if (count === 0) return null;
  return (
    <View style={{ marginBottom: space.sm }}>
      <View style={st.sectionHead}>
        <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{title}</Text>
        {count > 3 ? (
          <Pressable onPress={onSeeAll}><Text style={[st.seeAll, { fontFamily: f.bodyBold }]}>{t('see_all')}</Text></Pressable>
        ) : null}
      </View>
      <View style={{ gap: space.sm }}>{children}</View>
    </View>
  );
}

export function CoachRow({ coach, onPress, onContact }: { coach: CoachDirectoryEntry; onPress: () => void; onContact: () => void; }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const sportLabel = coach.sportsCoached.map((sc) => t(SPORT_CONFIGS.find((c) => c.id === sc.sport)!.nameKey)).join(' · ');
  return (
    <ResultRow
      initials={coach.initials} tone={coach.tone} name={coach.name} coach
      subtitle={`${sportLabel} · ${coach.city}`}
      onPress={onPress}
      action={
        <Pressable style={st.contactBtn} onPress={onContact}>
          <Text style={[st.contactBtnText, { fontFamily: f.bodyBold }]}>{t('contact_btn')}</Text>
        </Pressable>
      }
    />
  );
}

/**
 * v1 §9.2 — withdraw (self, applicant or accepted participant)/remove
 * (creator, an accepted participant)/cancel (creator, the whole request)
 * are all optional callbacks — omitted entirely (not shown disabled) by
 * whichever caller doesn't have the destination screen for it yet, per
 * §14.10's permission-first rule. `ExploreScreen` passes all three.
 */
export function PartnerRequestRow({ request, onApply, onAccept, onWithdraw, onRemove, onCancel }: {
  request: WirePartnerRequest; onApply: () => void; onAccept: (applicantUserId: string) => void;
  onWithdraw?: () => void; onRemove?: (targetUserId: string) => void; onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const myId = useAuthStore((s) => s.user?.id) ?? '';
  const applied = request.applicants.some((a) => a.id === myId);
  const accepted = request.accepted.some((a) => a.id === myId);
  const mine = request.creator.id === myId;
  const acceptedIds = new Set(request.accepted.map((a) => a.id));
  const pendingApplicants = request.applicants.filter((a) => !acceptedIds.has(a.id));
  const date = new Date(request.scheduledAt);
  const isOpen = request.status === 'open';
  const isActive = request.status === 'open' || request.status === 'filled';
  return (
    <Card>
      <View style={st.prBody}>
        <Text style={[st.prTitle, { fontFamily: f.bodyBold }]}>
          {t(PURPOSE_LABEL_KEY[request.purpose])} · {t(formatLabelKey(request.format))} · {t(SPORT_CONFIGS.find((c) => c.id === request.sportId)!.nameKey)}
        </Text>
        <Text style={[st.prSub, { fontFamily: f.body }]}>
          {request.creator.name} · {fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' })} · {fmtDate(date, { hour: '2-digit', minute: '2-digit', hour12: false })}
        </Text>
        <Text style={[st.prSub, { fontFamily: f.body }]}>
          {fmtNum(request.levelMin, { minimumFractionDigits: 1 })}–{fmtNum(request.levelMax, { minimumFractionDigits: 1 })} · {t('players_needed_label', { n: fmtNum(request.playersNeeded - request.accepted.length) })}
        </Text>
        {request.venueId ? (
          <Text style={[st.prSub, { fontFamily: f.body }]}>{t('venue_booked_label')}</Text>
        ) : request.city ? (
          <Text style={[st.prSub, { fontFamily: f.body }]}>{request.city}</Text>
        ) : null}

        {mine && isOpen ? (
          pendingApplicants.length > 0 ? (
            <View style={{ marginTop: space.sm, gap: space.sm }}>
              {pendingApplicants.map((applicant) => (
                <View key={applicant.id} style={st.applicantRow}>
                  <Text style={[st.applicantName, { fontFamily: f.bodyMed }]}>{applicant.name}</Text>
                  <Pressable style={st.acceptBtn} onPress={() => onAccept(applicant.id)}>
                    <Text style={[st.acceptBtnText, { fontFamily: f.bodyBold }]}>{t('accept_btn')}</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[st.prSub, { fontFamily: f.body, marginTop: space.sm }]}>{t('no_applicants_yet')}</Text>
          )
        ) : isOpen ? (
          <Pressable style={[st.applyBtn, applied && st.applyBtnOn]} onPress={onApply} disabled={applied}>
            <Text style={[st.applyBtnText, { fontFamily: f.bodyBold }, applied && st.applyBtnTextOn]}>{applied ? t('applied_label') : t('apply_btn')}</Text>
          </Pressable>
        ) : request.status === 'filled' ? (
          <Text style={[st.prFilled, { fontFamily: f.bodyMed }]}>{t('request_filled')}</Text>
        ) : request.status === 'expired' ? (
          <Text style={[st.prFilled, { fontFamily: f.bodyMed }]}>{t('request_expired')}</Text>
        ) : (
          <Text style={[st.prFilled, { fontFamily: f.bodyMed }]}>{t('request_cancelled')}</Text>
        )}

        {/* §9.2 — the creator can remove any already-accepted participant. */}
        {mine && onRemove && request.accepted.length > 0 ? (
          <View style={{ marginTop: space.sm, gap: space.sm }}>
            {request.accepted.map((participant) => (
              <View key={participant.id} style={st.applicantRow}>
                <Text style={[st.applicantName, { fontFamily: f.bodyMed }]}>{participant.name}</Text>
                <Pressable style={st.removeBtn} onPress={() => onRemove(participant.id)}>
                  <Text style={[st.removeBtnText, { fontFamily: f.bodyBold }]}>{t('remove_btn')}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
          {/* §9.2 — an applicant or accepted participant (never the creator) can withdraw. */}
          {!mine && onWithdraw && (applied || accepted) ? (
            <Pressable style={st.withdrawBtn} onPress={onWithdraw}>
              <Text style={[st.withdrawBtnText, { fontFamily: f.bodyBold }]}>{t('withdraw_btn')}</Text>
            </Pressable>
          ) : null}
          {/* §13 — the creator can cancel the whole request outright. */}
          {mine && onCancel && isActive ? (
            <Pressable style={st.withdrawBtn} onPress={onCancel}>
              <Text style={[st.withdrawBtnText, { fontFamily: f.bodyBold }]}>{t('cancel_request_btn')}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
const st = StyleSheet.create({
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.card, paddingHorizontal: space.md, paddingVertical: 12, marginBottom: space.md,
  },
  // Web-only bump to 16px avoids the mobile-browser auto-zoom-on-focus
  // quirk (native keeps the smaller 14 design size) — see ui.tsx's `field`.
  searchInput: { flex: 1, fontSize: Platform.OS === 'web' ? 16 : 14, padding: 0 },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    backgroundColor: color.card, borderRadius: radius.card, padding: space.md,
  },
  iconAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.courtSoft, alignItems: 'center', justifyContent: 'center' },
  rowName: { fontSize: 13.5, color: color.ink, flexShrink: 1 },
  rowSub: { fontSize: 12, color: color.ink3, marginTop: 2 },

  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.sm },
  sectionTitle: { fontSize: 13, color: color.ink2 },
  seeAll: { fontSize: 12.5, color: color.court },

  filterLabel: { fontSize: 12, color: color.ink2, marginBottom: space.sm },

  contactBtn: { backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 8, paddingHorizontal: 12 },
  contactBtnText: { fontSize: 12, color: color.white },

  prBody: { padding: space.md },
  prTitle: { fontSize: 13.5, color: color.ink },
  prSub: { fontSize: 12, color: color.ink3, marginTop: 3 },
  prFilled: { fontSize: 12, color: color.ink3, marginTop: space.sm },
  applyBtn: { alignSelf: 'flex-start', backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 8, paddingHorizontal: 14, marginTop: space.sm },
  applyBtnOn: { backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  applyBtnText: { fontSize: 12.5, color: color.white },
  applyBtnTextOn: { color: color.ink2 },

  shelfCard: {
    width: 140, backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.module, padding: space.md, gap: 6,
  },
  shelfCardWide: { width: 190 },
  shelfIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: color.courtSoft, alignItems: 'center', justifyContent: 'center' },
  shelfName: { fontSize: 12.5, color: color.ink, lineHeight: 16 },
  shelfSub: { fontSize: 11, color: color.ink3 },
  contactBtnSmall: { backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 10, alignSelf: 'flex-start', marginTop: 2 },

  applicantRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: color.paper, borderRadius: radius.module, paddingVertical: space.sm, paddingHorizontal: space.md,
  },
  applicantName: { fontSize: 12.5, color: color.ink },
  acceptBtn: { backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 12 },
  acceptBtnText: { fontSize: 12, color: color.white },
  removeBtn: { backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 12 },
  removeBtnText: { fontSize: 12, color: color.loss },
  withdrawBtn: { alignSelf: 'flex-start', backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.chip, paddingVertical: 8, paddingHorizontal: 14 },
  withdrawBtnText: { fontSize: 12.5, color: color.loss },
});
