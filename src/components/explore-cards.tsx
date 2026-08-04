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
import { PartnerRequest, SportConfig } from '@/types/engine';
import { findPerson, slotDate } from '@/store/chat';
import { useAuthStore } from '@/store/auth';
import { CoachDirectoryEntry } from '@/api/types';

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

export function PartnerShelfCard({ request, onApply }: { request: PartnerRequest; onApply: () => void; }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const myId = useAuthStore((s) => s.user?.id) ?? '';
  const date = slotDate(request.dayOffset, request.hour);
  const applied = request.applicantIds.includes(myId);
  return (
    <View style={[st.shelfCard, st.shelfCardWide, shadow.card]}>
      <Text numberOfLines={1} style={[st.shelfName, { fontFamily: f.bodyBold }]}>
        {t(SPORT_CONFIGS.find((c) => c.id === request.sport)!.nameKey)} · {t(request.format === 'singles' ? 'format_singles' : 'format_doubles')}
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

export function PartnerRequestRow({ request, onApply, onSimulateApplicant, onAccept }: {
  request: PartnerRequest; onApply: () => void; onSimulateApplicant: () => void; onAccept: (applicantId: string) => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const myId = useAuthStore((s) => s.user?.id) ?? '';
  const creator = findPerson(request.creatorId);
  const applied = request.applicantIds.includes(myId);
  const mine = request.creatorId === myId;
  const pendingApplicants = request.applicantIds.filter((id) => !request.acceptedIds.includes(id));
  const date = slotDate(request.dayOffset, request.hour);
  return (
    <Card>
      <View style={st.prBody}>
        <Text style={[st.prTitle, { fontFamily: f.bodyBold }]}>
          {t(request.format === 'singles' ? 'format_singles' : 'format_doubles')} · {t(SPORT_CONFIGS.find((c) => c.id === request.sport)!.nameKey)}
        </Text>
        <Text style={[st.prSub, { fontFamily: f.body }]}>
          {creator ? `${creator.name} · ` : ''}{fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' })} · {fmtDate(date, { hour: '2-digit', minute: '2-digit', hour12: false })}
        </Text>
        <Text style={[st.prSub, { fontFamily: f.body }]}>
          {fmtNum(request.levelMin, { minimumFractionDigits: 1 })}–{fmtNum(request.levelMax, { minimumFractionDigits: 1 })} · {t('players_needed_label', { n: fmtNum(request.playersNeeded - request.acceptedIds.length) })}
        </Text>

        {mine && request.status === 'open' ? (
          <View style={{ marginTop: space.sm, gap: space.sm }}>
            {pendingApplicants.map((applicantId) => {
              const applicant = findPerson(applicantId);
              if (!applicant) return null;
              return (
                <View key={applicantId} style={st.applicantRow}>
                  <Text style={[st.applicantName, { fontFamily: f.bodyMed }]}>{applicant.name}</Text>
                  <Pressable style={st.acceptBtn} onPress={() => onAccept(applicantId)}>
                    <Text style={[st.acceptBtnText, { fontFamily: f.bodyBold }]}>{t('accept_btn')}</Text>
                  </Pressable>
                </View>
              );
            })}
            <Pressable style={[st.applyBtn, st.applyBtnOn, { marginTop: 0 }]} onPress={onSimulateApplicant}>
              <Text style={[st.applyBtnText, { fontFamily: f.bodyBold, color: color.ink2 }]}>{t('sim_applicant_btn')}</Text>
            </Pressable>
          </View>
        ) : request.status === 'open' ? (
          <Pressable style={[st.applyBtn, applied && st.applyBtnOn]} onPress={onApply} disabled={applied}>
            <Text style={[st.applyBtnText, { fontFamily: f.bodyBold }, applied && st.applyBtnTextOn]}>{applied ? t('applied_label') : t('apply_btn')}</Text>
          </Pressable>
        ) : (
          <Text style={[st.prFilled, { fontFamily: f.bodyMed }]}>{t('request_filled')}</Text>
        )}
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
});
