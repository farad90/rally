/**
 * Rally shared UI primitives. ONE file by design — new primitives get
 * APPENDED here as stages progress (Chip, TopBar today; Card, Avatar,
 * ActionBar, ScoreSet arrive with the Home feed stage).
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert, Animated, Dimensions, Image, Modal, PanResponder, Platform, Pressable, StyleSheet, Text, TextInput, View, ScrollView,
} from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather, FontAwesome } from '@expo/vector-icons';
import { color, fontsFor, motion, radius, shadow, space, type } from '@/theme/tokens';
import { currentLocale, LOCALES, LocaleId, setLocale, useIsRTL } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { useToastStore } from '@/store/toast';
import { searchUsers } from '@/store/social';
import { UserSearchResult } from '@/api/types';

export const useFonts2 = () => fontsFor(currentLocale().script);

/** Derives Avatar visuals (initials/tone) from a raw UGC name — for real
 *  backend entities that don't come with precomputed initials/tone the way
 *  SessionUser does (server computes those once at write time; a ladder
 *  Entry or another user's name doesn't get that treatment). Ported from
 *  the same logic src/store/auth.ts used pre-Stage-7.5, relocated here
 *  since it's now a presentation concern for any name, not just the
 *  session user. */
const AVATAR_TONES = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];
export function toneFromSeed(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h + seed.charCodeAt(i)) % AVATAR_TONES.length;
  return AVATAR_TONES[h];
}
export function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '?';
}

/* ---------- Screen shell ---------- */
export function Screen({ children, scroll = true, onScroll, scrollEventThrottle, topInset = false }: {
  children: React.ReactNode; scroll?: boolean;
  // Item 10 — passthrough so a screen needing to detect "scrolled to the
  // bottom" (e.g. the signup Terms screen's scroll-gate) can hook into
  // THIS ScrollView directly, instead of nesting a second one inside a
  // plain View — on web, a nested ScrollView doesn't reliably get a
  // bounded height from a `flex: 1` View alone (no definite height
  // chain up to `html`/`body`), so it silently renders as an
  // ever-growing block and the whole page scrolls instead of firing
  // this ScrollView's own onScroll. Reusing the one ScrollView `Screen`
  // already renders (proven working everywhere else in the app) sidesteps
  // that entirely.
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle?: number;
  // UX Reset Phase 1 — every screen needs to clear the status bar/notch
  // itself now that secondary screens are plain full-screen cards (no more
  // `presentation: 'modal'` sheet gap doing it for free, see
  // navigationOptions.ts). Default false: most callers already sit below a
  // `StepHeader safeTop` that reserves this space, and turning it on there
  // too would double-pad. Only the handful of screens with NO header at all
  // — the 4 root tabs (Home's own TopBar handles itself) and a couple of
  // terminal no-back screens — pass `topInset`.
  topInset?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const body = <View style={[styles.screenPad, topInset && { paddingTop: insets.top + space.sm }]}>{children}</View>;
  return scroll ? (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: space.xl }}
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={scrollEventThrottle}
    >
      {body}
    </ScrollView>
  ) : (
    <View style={styles.screen}>{body}</View>
  );
}

export function ScreenTitle({ children }: { children: string }) {
  const f = useFonts2();
  return <Text style={[styles.screenTitle, { fontFamily: f.display }]}>{children}</Text>;
}

/**
 * Rally UX/Product PRD §8 — "if a Match/Competition is private or the
 * user lacks permission: do not expose private data, show an appropriate
 * private/inaccessible state, never bypass authorization through UI
 * navigation." The first real screen-level state for exactly that case —
 * `app/competition/[id].tsx` never needed one (it just silently renders
 * `null` on a fetch failure); this fills that gap and is shared by the
 * new Match/Event detail pages rather than each building its own.
 */
export function InaccessibleState({ title, body }: { title: string; body?: string }) {
  const f = useFonts2();
  return (
    <View style={st9.wrap}>
      <View style={st9.iconWrap}>
        <Feather name="lock" size={22} color={color.ink3} />
      </View>
      <Text style={[st9.title, { fontFamily: f.bodyBold }]}>{title}</Text>
      {body ? <Text style={[st9.body, { fontFamily: f.body }]}>{body}</Text> : null}
    </View>
  );
}

const st9 = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl, paddingTop: space.xxl },
  iconWrap: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: color.card,
    borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center', marginBottom: space.md,
  },
  title: { fontSize: 15, color: color.ink, textAlign: 'center' },
  body: { fontSize: 13, color: color.ink2, textAlign: 'center', marginTop: space.xs, lineHeight: 18 },
});

/**
 * UX Reset Phase 3 (§14) — a shared placeholder block for the "screen just
 * navigated to, main data still loading" moment, replacing what used to
 * be a blank `return null`. A looping opacity pulse (`motion.duration.pulse`)
 * rather than a shimmer-gradient sweep — simpler, no extra native surface,
 * and this codebase's own standing precedent (C7, `ImageCropModal`,
 * `useDragDownGesture`) is to avoid gesture-handler/reanimated for exactly
 * this class of animation. Compose 2-4 of these per screen into a loose
 * silhouette of the real content — approximating, not pixel-matching, per
 * spec §14's own bar ("the user should still understand what is
 * happening").
 */
export function Skeleton({ width, height, radius: r = radius.tag, style }: {
  width: number | `${number}%`; height: number; radius?: number; style?: object;
}) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.5, duration: motion.duration.pulse, easing: motion.easing.inCubic, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: motion.duration.pulse, easing: motion.easing.out, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View
      style={[{ width, height, borderRadius: r, backgroundColor: color.line, opacity }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

/* ---------- Top bar: avatar · wordmark · messages (v2 IA) ---------- */
export function TopBar({ onAvatar, onMessages, unread = false }: {
  onAvatar?: () => void; onMessages?: () => void; unread?: boolean;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  return (
    <View style={[styles.topbar, { paddingTop: insets.top + space.sm }]}>
      <Pressable
        style={[styles.avatarBtn, shadow.card]}
        onPress={onAvatar}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('account_title')}
      >
        <Avatar initials={user?.initials ?? 'ME'} tone={user?.tone ?? 'a1'} photoUrl={user?.avatarUrl} size={32} />
      </Pressable>
      <View style={styles.wordmarkWrap}>
        {/* Brand wordmark image — never localized */}
        <Image source={require('../../assets/images/wordmark.png')} style={styles.wordmarkImg} resizeMode="contain" />
      </View>
      <Pressable
        style={[styles.iconBtn, shadow.card]}
        onPress={onMessages}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('messages_title')}
      >
        <Feather name="message-circle" size={17} color={color.ink} />
        {unread ? <View style={styles.msgBadge} /> : null}
      </Pressable>
    </View>
  );
}

/* ---------- Filter chip ---------- */
export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  const f = useFonts2();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipOn]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
    >
      <Text style={[styles.chipText, { fontFamily: f.bodyMed }, active && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

/* ---------- Placeholder for unbuilt stages ---------- */
export function StagePlaceholder() {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View style={[styles.placeholder, shadow.card]}>
      <View style={styles.placeholderDot} />
      <Text style={[styles.placeholderText, { fontFamily: f.bodyMed }]}>{t('stage_placeholder')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.paper },
  screenPad: { paddingHorizontal: space.md },
  screenTitle: { fontSize: type.screenTitle, color: color.ink, letterSpacing: -0.4, paddingVertical: space.sm },
  topbar: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm + 2,
    paddingHorizontal: space.lg, paddingBottom: space.sm, backgroundColor: color.paper,
  },
  wordmarkImg: { width: 106, height: 59 },
  wordmarkWrap: { flex: 1, alignItems: 'center' },
  avatarBtn: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: color.card,
    borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center',
  },
  iconBtn: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: color.card,
    borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center',
  },
  msgBadge: {
    position: 'absolute', top: 6, end: 6, width: 8, height: 8, borderRadius: 4,
    backgroundColor: color.loss, borderWidth: 1.5, borderColor: color.paper,
  },
  chipRow: { gap: space.sm, paddingVertical: space.xs, paddingBottom: space.md },
  chip: {
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.chip, paddingVertical: 7, paddingHorizontal: 13,
  },
  chipOn: { backgroundColor: color.ink, borderColor: color.ink },
  chipText: { fontSize: 12.5, color: color.ink2 },
  chipTextOn: { color: color.white },
  placeholder: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.card, padding: space.lg, marginTop: space.sm,
  },
  placeholderDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.amber },
  placeholderText: { fontSize: type.body, color: color.ink2, flex: 1, lineHeight: 20 },
});

/* ================================================================
   Stage 2 appends — feed primitives
   ================================================================ */

/** Row that stays visually LTR even under RTL (scoreboard convention).
 *  Uses `useIsRTL()`, not raw `I18nManager.isRTL` — the latter is a
 *  permanently-`false` no-op stub on web (react-native-web), so this
 *  would never actually counter-mirror there without it. */
export function LtrRow({ children, style }: { children: React.ReactNode; style?: object }) {
  const rtl = useIsRTL();
  return (
    <View style={[{ flexDirection: rtl ? 'row-reverse' : 'row' }, style]}>
      {children}
    </View>
  );
}

const AVATAR_BG: Record<string, string> = {
  a1: '#1E6B55', a2: '#5D48C0', a3: '#C86F2C', a4: '#2F65C4', a5: '#BE4877', a6: '#3A8A86',
};

/** `photoUrl` (Phase 1 — real avatar upload/Telegram photo) renders over the
 *  initials tile when present; initials stay the fallback (bad URL, no
 *  photo, or still 'initials' as avatarSource) so this never regresses to
 *  a blank circle. `onError` tracks the specific URL that failed (not just
 *  a boolean) so a fresh upload — a new URL, always, since the backend
 *  names every file with a random uuid — automatically gets a real retry
 *  rather than staying stuck showing initials from a previous bad URL. */
export function Avatar({ initials, tone = 'a1', size = 40, ring, photoUrl }: {
  initials: string; tone?: keyof typeof AVATAR_BG | string; size?: number; ring?: 'win' | 'court';
  photoUrl?: string | null;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showPhoto = !!photoUrl && photoUrl !== failedUrl;
  return (
    <View
      style={[
        {
          width: size, height: size, borderRadius: size / 2,
          backgroundColor: AVATAR_BG[tone] ?? AVATAR_BG.a1,
          alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
        },
        ring === 'win' && { borderWidth: 2.5, borderColor: color.win },
        ring === 'court' && { borderWidth: 2.5, borderColor: color.court },
      ]}
    >
      {showPhoto ? (
        <Image
          source={{ uri: photoUrl as string }}
          style={{ width: size, height: size }}
          onError={() => setFailedUrl(photoUrl as string)}
        />
      ) : (
        <Text style={{ fontFamily: 'Archivo_700Bold', color: color.white, fontSize: size * 0.36 }}>
          {initials}
        </Text>
      )}
    </View>
  );
}

/**
 * `onPress` (Phase 3, dedicated Match/Event pages) — optional, additive:
 * when given, the whole card body becomes tappable (e.g. "open this
 * match's/event's own detail page"), while sub-elements keeping their own
 * specific `Pressable`s (an avatar → profile, a "Rate this match" action,
 * RSVP buttons) still intercept their own taps first — the same nested-
 * Pressable precedent already established elsewhere (e.g. `LikerRow`'s
 * follow button inside its own row-level Pressable). Every existing
 * caller omits it and keeps rendering a plain `View`, unchanged.
 */
export function Card({ children, railColor, onPress }: {
  children: React.ReactNode; railColor?: string; onPress?: () => void;
}) {
  const style = [st2.card, shadow.card, railColor ? { borderStartWidth: 3, borderStartColor: railColor } : null];
  if (onPress) {
    return (
      <Pressable style={style} onPress={onPress} accessibilityRole="button">
        {children}
      </Pressable>
    );
  }
  return <View style={style}>{children}</View>;
}

export function RoleChip({ kind }: { kind: 'player' | 'org' | 'club' | 'coach' }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const org = kind === 'org' || kind === 'club';
  const coach = kind === 'coach';
  const labelKey = kind === 'player' ? 'role_player' : kind === 'org' ? 'role_org' : kind === 'club' ? 'role_club' : 'role_coach';
  return (
    <View style={[st2.role, org && st2.roleOrg, coach && st2.roleCoach]}>
      <Text style={[st2.roleText, { fontFamily: f.bodyBold }, org && st2.roleTextOrg, coach && st2.roleTextCoach]}>
        {t(labelKey)}
      </Text>
    </View>
  );
}

export function CtxChip({ label }: { label: string }) {
  const f = useFonts2();
  return (
    <View style={st2.ctx}>
      <Text numberOfLines={1} style={[st2.ctxText, { fontFamily: f.bodyMed }]}>{label}</Text>
    </View>
  );
}

export function Kicker({ icon, label }: { icon: keyof typeof Feather.glyphMap; label: string }) {
  const f = useFonts2();
  return (
    <View style={st2.kicker}>
      <Feather name={icon} size={13} color={color.ink3} />
      <Text style={[st2.kickerText, { fontFamily: f.bodyBold }]}>{label}</Text>
    </View>
  );
}

export function Btn({ label, kind = 'court', onPress }: {
  label: string; kind?: 'court' | 'ghost' | 'ink' | 'danger'; onPress?: () => void;
}) {
  const f = useFonts2();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        st2.btn,
        kind === 'court' && { backgroundColor: color.court },
        kind === 'ink' && { backgroundColor: color.ink },
        kind === 'danger' && { backgroundColor: color.loss },
        kind === 'ghost' && st2.btnGhost,
        pressed && { transform: [{ scale: 0.98 }] },
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
    >
      <Text style={[st2.btnText, { fontFamily: f.bodyBold }, kind === 'ghost' && { color: color.ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Phase 4 (Comment/Like rules) — `liked`/`onToggleLike` and
 * `onToggleComments`/`commentsExpanded` make this a controlled component
 * when the caller has a real backend-backed activityId to drive it (see
 * src/components/feed-cards.tsx's `ActivityEngagement`). Roadmap V2 B9
 * wired real engagement into every card type this component backs —
 * `ScheduledCard`/`EventCard`/`PollCard`/`AnnouncementCard`/`NewsCard`
 * are no longer mock; `ActivityEngagement` is used at 9 real card-type
 * call sites in `feed-cards.tsx` plus the dedicated `app/match/[id].tsx`
 * and `app/event/[id].tsx` detail pages (Rally UX/Product PRD Phase 6
 * audit, confirmed via direct read, 2026-08-10). The one remaining
 * uncontrolled call site is `ConversationCard` (`feed-cards.tsx`) — a
 * deliberate, documented boundary: it's driven by mock `src/store/chat.ts`
 * state, not a real `Activity` row, so it has no `activityId` to drive
 * this component with and keeps the original local-only cosmetic toggle.
 * Roadmap V2 execution — Product Bible Conflict #2 resolution: the
 * Dislike control (thumbs-down) was removed entirely (2026-08-02).
 * Bible Ch.13 §6 mandates a single "Appreciate" reaction and Article 17
 * discourages public negativity; Dislike was never persisted to any
 * backend model, so removing it has zero data-migration cost.
 */
export function ActionBar({
  likes, comments, onShare,
  liked: likedProp, onToggleLike,
  onToggleComments, commentsExpanded,
}: {
  likes: number; comments?: number; onShare?: () => void;
  liked?: boolean; onToggleLike?: () => void;
  onToggleComments?: () => void; commentsExpanded?: boolean;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const controlled = onToggleLike != null;
  const [localLiked, setLocalLiked] = React.useState(false);
  const liked = controlled ? !!likedProp : localLiked;
  const displayLikes = controlled ? likes : likes + (localLiked ? 1 : 0);
  // C7 — a quick "pop" on tap (Instagram/Twitter-style like feedback),
  // never on the initial mount/whatever `liked` happens to render as.
  const likeScale = useRef(new Animated.Value(1)).current;

  const pressLike = () => {
    if (onToggleLike) { onToggleLike(); } else {
      setLocalLiked(!localLiked);
    }
    Animated.sequence([
      Animated.timing(likeScale, { toValue: 1.3, duration: motion.duration.fast, easing: motion.easing.out, useNativeDriver: true }),
      Animated.spring(likeScale, { toValue: 1, ...motion.spring.snappy, useNativeDriver: true }),
    ]).start();
  };

  return (
    <View style={st2.actions}>
      <Pressable
        style={st2.act}
        onPress={pressLike}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={t('a11y_like')}
        accessibilityState={{ selected: liked }}
      >
        <Animated.View style={{ transform: [{ scale: likeScale }] }}>
          {/* §14.3.1 — Instagram-style heart: filled red when liked (a
              named, scoped exception to the win/loss red/green rule, see
              tokens.ts's own doc comment on `likeRed`), outline otherwise.
              FontAwesome (not Feather) specifically for this icon — Feather
              has no filled/outline heart pair, and the filled-vs-outline
              distinction is the whole point of the liked state here. */}
          {liked ? (
            <FontAwesome name="heart" size={16} color={color.likeRed} />
          ) : (
            <FontAwesome name="heart-o" size={16} color={color.ink2} />
          )}
        </Animated.View>
        <Text style={[st2.actText, { fontFamily: 'IBMPlexMono_600SemiBold' }, liked && { color: color.likeRed }]}>
          {fmtNumber(displayLikes)}
        </Text>
      </Pressable>
      <Pressable
        style={st2.act}
        onPress={onToggleComments}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={t('a11y_toggle_comments')}
        accessibilityState={{ selected: !!commentsExpanded }}
      >
        <Feather name="message-circle" size={16} color={commentsExpanded ? color.court : color.ink2} />
        {comments != null && (
          <Text style={[st2.actText, { fontFamily: 'IBMPlexMono_600SemiBold' }, commentsExpanded && { color: color.court }]}>
            {fmtNumber(comments)}
          </Text>
        )}
      </Pressable>
      <View style={{ flex: 1 }} />
      <Pressable style={st2.act} onPress={onShare} hitSlop={6} accessibilityRole="button">
        <Feather name="share" size={16} color={color.ink2} />
        <Text style={[st2.actText, { fontFamily: f.bodyMed }]}>{t('share')}</Text>
      </Pressable>
    </View>
  );
}

import { fmtNum as fmtNumber } from '@/i18n';

const st2 = StyleSheet.create({
  card: {
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.card, marginBottom: space.md, overflow: 'hidden',
  },
  role: {
    backgroundColor: color.courtSoft, borderRadius: radius.tag,
    paddingVertical: 2.5, paddingHorizontal: 6, marginStart: 6, alignSelf: 'center',
  },
  roleOrg: { backgroundColor: color.amberSoft },
  roleCoach: { backgroundColor: color.tealSoft },
  roleText: { fontSize: 9, color: color.court, textTransform: 'uppercase', letterSpacing: 0.6 },
  roleTextOrg: { color: color.amber },
  roleTextCoach: { color: color.teal },
  ctx: {
    backgroundColor: color.courtSoft, borderRadius: radius.chip,
    paddingVertical: 5, paddingHorizontal: 10, maxWidth: 132,
  },
  ctxText: { fontSize: 11, color: color.court, writingDirection: 'ltr' },
  kicker: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: space.md + 2, paddingTop: space.md,
  },
  kickerText: { fontSize: 10.5, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.9 },
  btn: {
    flex: 1, borderRadius: radius.btn, paddingVertical: 12, paddingHorizontal: 8,
    minHeight: 44, alignItems: 'center', justifyContent: 'center',
  },
  btnGhost: { backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  btnText: { fontSize: 13, color: color.white, textAlign: 'center' },
  actions: {
    flexDirection: 'row', alignItems: 'center', gap: 2,
    borderTopWidth: 1, borderTopColor: color.line,
    paddingVertical: 6, paddingHorizontal: 8, marginTop: space.md,
  },
  act: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10 },
  actText: { fontSize: 12, color: color.ink2 },
});

/* ================================================================
   Stage 3 appends — segmented control
   ================================================================ */
export function SegmentedControl({ segments, active, onChange }: {
  segments: Array<{ key: string; label: string }>; active: string; onChange: (key: string) => void;
}) {
  const f = useFonts2();
  return (
    <View style={st3.wrap}>
      {segments.map((s) => {
        const on = s.key === active;
        return (
          <Pressable
            key={s.key}
            onPress={() => onChange(s.key)}
            style={[st3.seg, on && st3.segOn]}
            hitSlop={4}
            accessibilityRole="tab"
            accessibilityLabel={s.label}
            accessibilityState={{ selected: on }}
          >
            <Text numberOfLines={1} style={[st3.segText, { fontFamily: f.bodyBold }, on && st3.segTextOn]}>
              {s.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const st3 = StyleSheet.create({
  wrap: {
    flexDirection: 'row', backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.chip, padding: 3, marginBottom: space.md,
  },
  seg: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, borderRadius: radius.chip - 3 },
  segOn: { backgroundColor: color.ink },
  segText: { fontSize: 12, color: color.ink2 },
  segTextOn: { color: color.white },
});

/* ================================================================
   Stage 6 appends — auth/onboarding/settings primitives
   ================================================================ */

/**
 * Instagram-style gesture navigation (2026-08-06) — overrides the earlier,
 * narrower §14.8 scope-down (see CLAUDE.md's dated section). Shared
 * PanResponder shape behind both `SheetHandle` (below) and `StepHeader`'s
 * own drag-down-to-back — core RN only, no gesture-handler/reanimated,
 * matching this codebase's existing precedent (C7, ImageCropModal) of
 * avoiding that native surface for gesture work. Deliberately NOT reused
 * as a whole-screen gesture: it's always attached to a small, non-
 * scrollable chrome region (the grip bar, or the header row), never to
 * scrollable body content — the same technique that already made
 * `SheetHandle` conflict-free with forms/carousels/scrolling is what makes
 * this safe to extend onto `StepHeader` too.
 */
function useDragDownGesture(onDismiss: () => void) {
  const translateY = useRef(new Animated.Value(0)).current;
  const dragDistance = useRef(0);
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, gesture) => Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderMove: (_evt, gesture) => {
        const dy = Math.max(0, gesture.dy); // only a downward pull dismisses
        dragDistance.current = dy;
        translateY.setValue(dy);
      },
      onPanResponderRelease: () => {
        const dismissed = dragDistance.current > 70;
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true, ...motion.spring.gentle }).start();
        if (dismissed) onDismiss();
      },
    }),
  ).current;
  return { translateY, panHandlers: panResponder.panHandlers };
}

/** Back-chevron + title chrome for pushed (non-modal) flow screens.
 *  Chevron direction flips for RTL — back always points toward the
 *  reading-start edge (i18n doc §4: "icons that flip: back/forward").
 *  `safeTop`: add the device safe-area inset — for full-screen push
 *  screens with no native header.
 *
 *  UX Reset Phase 1 — no longer wires a drag-down-to-back gesture. Every
 *  secondary screen is a plain horizontal card push now (see
 *  navigationOptions.ts); the `<` chevron tap plus the native/edge
 *  swipe-LEFT gesture are the only back affordances. */
export function StepHeader({ title, onBack, right, safeTop }: {
  title?: string; onBack?: () => void; right?: React.ReactNode; safeTop?: boolean;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const insets = useSafeAreaInsets();
  const rtl = useIsRTL();
  return (
    <View style={[st6.stepHeader, safeTop && { paddingTop: insets.top + space.sm }]}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={10}
          style={st6.stepBack}
          accessibilityRole="button"
          accessibilityLabel={t('a11y_back')}
        >
          <Feather name={rtl ? 'arrow-right' : 'arrow-left'} size={20} color={color.ink} />
        </Pressable>
      ) : <View style={st6.stepBack} />}
      {title ? <Text numberOfLines={1} style={[st6.stepTitle, { fontFamily: f.bodyBold }]}>{title}</Text> : null}
      <View style={st6.stepRight}>{right}</View>
    </View>
  );
}

/**
 * UX Reset Phase 1 — every real routed screen was converted off this onto
 * `StepHeader` (a `<` back button + swipe-left-back, no drag-down; see
 * navigationOptions.ts). `SheetHandle` now exists ONLY for true in-page
 * overlays that aren't routes at all — a plain `Modal` layered on top of
 * the current screen (e.g. the Instagram-style comments bottom sheet,
 * src/components/comments-modal.tsx) — where dismissing a popover isn't
 * "back" navigation, so a drag-to-dismiss grip is still the right,
 * standard mobile pattern. The gesture is scoped to the grip bar itself,
 * never the surrounding scrollable content, so it can never compete with
 * a ScrollView/FlatList for the same touch.
 *
 * `onDismiss` — required in practice now (every real caller is a non-route
 * overlay); falls back to `router.back()` only for a stray/legacy caller
 * that doesn't pass one.
 */
export function SheetHandle({ onDismiss }: { onDismiss?: () => void } = {}) {
  const router = useRouter();
  const { translateY, panHandlers } = useDragDownGesture(onDismiss ?? (() => router.back()));

  return (
    <Animated.View
      {...panHandlers}
      style={[st6.stepHandleWrap, { transform: [{ translateY }] }]}
    >
      <View style={st6.stepHandle} />
    </Animated.View>
  );
}

/** Progress dots for multi-step flows (onboarding). */
export function StepDots({ count, active }: { count: number; active: number }) {
  return (
    <LtrRow style={st6.dotsRow}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[st6.dot, i === active && st6.dotOn]} />
      ))}
    </LtrRow>
  );
}

/** Labeled text field. Relies on RN's automatic RTL mirroring of row
 *  layout/text alignment — never sets left/right or manual textAlign. */
export function TextField({ label, value, onChangeText, placeholder, error, secureTextEntry, keyboardType, autoCapitalize, multiline }: {
  label?: string; value: string; onChangeText: (v: string) => void; placeholder?: string; error?: string;
  secureTextEntry?: boolean; keyboardType?: 'default' | 'email-address' | 'phone-pad' | 'number-pad';
  autoCapitalize?: 'none' | 'words' | 'sentences'; multiline?: boolean;
}) {
  const f = useFonts2();
  return (
    <View style={st6.fieldWrap}>
      {label ? <Text style={[st6.fieldLabel, { fontFamily: f.bodyMed }]}>{label}</Text> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={color.ink3}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        multiline={multiline}
        accessibilityLabel={label ?? placeholder}
        style={[
          st6.field, { fontFamily: f.body, color: color.ink },
          multiline && st6.fieldMultiline, error && st6.fieldErrorBorder,
        ]}
      />
      {error ? <Text style={[st6.fieldErrorText, { fontFamily: f.body }]}>{error}</Text> : null}
    </View>
  );
}

/** Password complexity rules — kept in one place so every screen that
 *  collects a new password (signup, forgot-password) checks the identical
 *  set the backend enforces (api/src/auth/dto's shared PASSWORD_REGEX). */
export const PASSWORD_RULES: { key: string; test: (pw: string) => boolean }[] = [
  { key: 'password_req_length', test: (pw) => pw.length >= 8 },
  { key: 'password_req_uppercase', test: (pw) => /[A-Z]/.test(pw) },
  { key: 'password_req_lowercase', test: (pw) => /[a-z]/.test(pw) },
  { key: 'password_req_number', test: (pw) => /\d/.test(pw) },
  { key: 'password_req_special', test: (pw) => /[^A-Za-z0-9]/.test(pw) },
];

export function isPasswordValid(pw: string): boolean {
  return PASSWORD_RULES.every((r) => r.test(pw));
}

/** Live-ticking checklist shown below a new-password field — each rule
 *  turns green with a check the instant it's satisfied, stays red (a
 *  cross) otherwise. Rendered from the very first keystroke so a user
 *  never has to submit blind to discover a requirement they missed. */
export function PasswordRequirements({ password }: { password: string }) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View style={st6.pwReqList}>
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(password);
        return (
          <View key={rule.key} style={st6.pwReqRow}>
            <Feather name={ok ? 'check-circle' : 'x-circle'} size={14} color={ok ? color.win : color.loss} />
            <Text style={[st6.pwReqText, { fontFamily: f.body }, ok ? st6.pwReqTextOk : st6.pwReqTextBad]}>
              {t(rule.key)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Stage 8 deliverable 6 — a real user-directory picker backed by
 * `GET /users/search` (deliverable 1), replacing the pick-opponent/
 * coach-contact/entries pickers' mock arrays and pasted-raw-id workarounds
 * (APP-BACKEND-WIRED.md finding #2). Debounced, minimum 2 characters
 * (matches the backend's "not a general search feature" scope — this
 * resolves a name to a user id, nothing more).
 */
export function UserSearchPicker({ role, onPick }: {
  role?: 'coach'; onPick: (user: UserSearchResult) => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<UserSearchResult[]>([]);
  const [searched, setSearched] = React.useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearched(false);
      return;
    }
    let cancelled = false;
    const handle = setTimeout(() => {
      searchUsers(trimmed, role)
        .then((r) => { if (!cancelled) { setResults(r); setSearched(true); } })
        .catch(() => { if (!cancelled) { setResults([]); setSearched(true); } });
    }, 300);
    return () => { cancelled = true; clearTimeout(handle); };
  }, [query, role]);

  return (
    <View>
      <TextField value={query} onChangeText={setQuery} placeholder={t('user_search_placeholder')} autoCapitalize="none" />
      {query.trim().length < 2 ? (
        <Text style={[st6.searchHint, { fontFamily: f.body }]}>{t('user_search_hint')}</Text>
      ) : searched && results.length === 0 ? (
        <Text style={[st6.searchHint, { fontFamily: f.body }]}>{t('user_search_empty')}</Text>
      ) : (
        results.map((u) => (
          <Pressable
            key={u.id}
            style={[st6.searchRow, shadow.card]}
            onPress={() => onPick(u)}
            accessibilityRole="button"
            accessibilityLabel={u.name}
          >
            <Avatar initials={u.initials} tone={u.tone} photoUrl={u.avatarUrl} size={36} />
            <View>
              <Text style={[st6.searchName, { fontFamily: f.bodyMed }]}>{u.name}</Text>
              <Text style={[st6.searchUsername, { fontFamily: f.body }]}>{`@${u.username}`}</Text>
            </View>
          </Pressable>
        ))
      )}
    </View>
  );
}

/** 6-digit OTP entry — individual boxes with auto-advance, kept as an
 *  LTR island (i18n doc §4: codes stay LTR even inside RTL layouts). */
export function OTPInput({ length = 6, value, onChange }: { length?: number; value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  const refs = React.useRef<Array<TextInput | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? '');

  const setDigit = (i: number, raw: string) => {
    const clean = raw.replace(/[^0-9]/g, '').slice(-1);
    const next = digits.slice();
    next[i] = clean;
    onChange(next.join(''));
    if (clean && i < length - 1) refs.current[i + 1]?.focus();
  };

  return (
    <LtrRow style={st6.otpRow}>
      {digits.map((d, i) => (
        <TextInput
          key={i}
          ref={(r) => { refs.current[i] = r; }}
          value={d}
          onChangeText={(t) => setDigit(i, t)}
          onKeyPress={(e) => { if (e.nativeEvent.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus(); }}
          keyboardType="number-pad"
          maxLength={1}
          accessibilityLabel={t('a11y_otp_digit', { n: i + 1 })}
          style={st6.otpBox}
        />
      ))}
    </LtrRow>
  );
}

/** Checkbox row (terms consent). Row auto-mirrors under RTL — the box
 *  lands on the reading-start side without any manual left/right logic. */
export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  const f = useFonts2();
  // C7 — the checkmark pops in/out rather than just appearing; the box's
  // own background flip stays instant (matches the common WhatsApp/
  // Telegram-style checkbox feel — one animated element, not two).
  const checkScale = useRef(new Animated.Value(checked ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(checkScale, { toValue: checked ? 1 : 0, ...motion.spring.soft, useNativeDriver: true }).start();
  }, [checked, checkScale]);
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      style={st6.checkRow}
      hitSlop={4}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
    >
      <View style={[st6.checkbox, checked && st6.checkboxOn]}>
        <Animated.View style={{ transform: [{ scale: checkScale }] }}>
          <Feather name="check" size={13} color={color.white} />
        </Animated.View>
      </View>
      <Text style={[st6.checkLabel, { fontFamily: f.body }]}>{label}</Text>
    </Pressable>
  );
}

/** Settings list row — label, optional value/icon, optional nav chevron
 *  (flips for RTL, same reasoning as StepHeader's back arrow). */
export function ListRow({ label, value, icon, onPress, danger }: {
  label: string; value?: string; icon?: keyof typeof Feather.glyphMap; onPress?: () => void; danger?: boolean;
}) {
  const f = useFonts2();
  const rtl = useIsRTL();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={st6.listRow}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={value ? `${label}, ${value}` : label}
    >
      {icon ? <Feather name={icon} size={17} color={danger ? color.loss : color.ink2} /> : null}
      <Text numberOfLines={1} style={[st6.listRowLabel, { fontFamily: f.body }, danger && { color: color.loss }]}>{label}</Text>
      <View style={{ flex: 1 }} />
      {value ? <Text numberOfLines={1} style={[st6.listRowValue, { fontFamily: f.body }]}>{value}</Text> : null}
      {onPress ? <Feather name={rtl ? 'chevron-left' : 'chevron-right'} size={18} color={color.ink3} /> : null}
    </Pressable>
  );
}

// Track inner width (44 - 2*3 padding) minus knob width (20) — how far the
// knob slides. Kept alongside the styles it's derived from, below.
const TOGGLE_KNOB_TRAVEL = 44 - 3 * 2 - 20;

/** Toggle switch. The knob's resting side is still the direction-agnostic
 *  `justifyContent: 'flex-start'` (auto-mirrors under RTL along with the
 *  row itself, same as every other logical-property use in this file) —
 *  only the ANIMATED offset on top of that needs a manual RTL flip, same
 *  reasoning as StepHeader's back-chevron choice (`useIsRTL()`), since
 *  `transform: translateX` is a physical, not logical, property.
 *  `label` is accessibility-only (every call site already renders its own
 *  visible `<Text>` label as a sibling, per this component's own design —
 *  passing it here just gives a screen reader something to announce
 *  alongside the switch's on/off state, it renders nothing extra). */
export function Toggle({ value, onChange, disabled, label }: {
  value: boolean; onChange?: (v: boolean) => void; disabled?: boolean; label?: string;
}) {
  const rtl = useIsRTL();
  const anim = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: value ? 1 : 0, duration: motion.duration.base, easing: motion.easing.out, useNativeDriver: true }).start();
  }, [value, anim]);
  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: rtl ? [0, -TOGGLE_KNOB_TRAVEL] : [0, TOGGLE_KNOB_TRAVEL],
  });
  return (
    <Pressable
      onPress={() => !disabled && onChange?.(!value)}
      disabled={disabled}
      hitSlop={6}
      style={[st6.toggle, value && !disabled && st6.toggleOn, disabled && st6.toggleDisabled]}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
    >
      <Animated.View style={[st6.toggleKnob, { transform: [{ translateX }] }]} />
    </Pressable>
  );
}

const st6 = StyleSheet.create({
  stepHeader: { flexDirection: 'row', alignItems: 'center', paddingTop: space.sm, paddingBottom: space.md, gap: space.sm },
  stepBack: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  stepTitle: { fontSize: 16, color: color.ink, flexShrink: 1 },
  stepRight: { flex: 1, alignItems: 'flex-end' },

  dotsRow: { gap: 6, marginBottom: space.md },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: color.line },
  dotOn: { backgroundColor: color.court, width: 18 },

  // §14.8 — SheetHandle. Wrapper carries extra vertical hit-area (the
  // visible grip bar stays visually identical to the old bare `s.handle`
  // View it replaces) so the drag gesture is easy to grab without
  // widening the visible bar itself.
  stepHandleWrap: { paddingVertical: 8, marginBottom: 8, alignItems: 'center' },
  stepHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line },

  fieldWrap: { marginBottom: space.md },
  fieldLabel: { fontSize: 12.5, color: color.ink2, marginBottom: space.sm },
  field: {
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line, borderRadius: radius.btn,
    paddingHorizontal: space.md, paddingVertical: 12,
    // Mobile browsers auto-zoom the viewport on focusing any <input> whose
    // computed font-size is below 16px — bump to 16 on web only so the PWA
    // never triggers that zoom (native keeps the smaller 14 design size).
    fontSize: Platform.OS === 'web' ? 16 : 14,
    minHeight: 44,
  },
  fieldMultiline: { minHeight: 88, textAlignVertical: 'top', paddingTop: 12 },
  fieldErrorBorder: { borderColor: color.loss },
  fieldErrorText: { fontSize: 11.5, color: color.loss, marginTop: 6 },

  pwReqList: { marginTop: -space.sm, marginBottom: space.md, gap: 4 },
  pwReqRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pwReqText: { fontSize: 12 },
  pwReqTextOk: { color: color.win },
  pwReqTextBad: { color: color.loss },

  searchHint: { fontSize: 12.5, color: color.ink3, marginTop: space.sm },
  searchRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    backgroundColor: color.card, borderRadius: radius.card, padding: space.md, marginTop: space.sm,
  },
  searchName: { fontSize: 14, color: color.ink },
  searchUsername: { fontSize: 12, color: color.ink3, marginTop: 1 },

  otpRow: { gap: space.sm, justifyContent: 'center' },
  otpBox: {
    width: 44, height: 52, borderRadius: radius.btn, borderWidth: 1, borderColor: color.line,
    backgroundColor: color.card, fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 20, color: color.ink,
    textAlign: 'center', paddingHorizontal: 0,
  },

  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: space.sm },
  checkbox: {
    width: 21, height: 21, borderRadius: 5, borderWidth: 1.5, borderColor: color.line,
    alignItems: 'center', justifyContent: 'center', marginTop: 1,
  },
  checkboxOn: { backgroundColor: color.court, borderColor: color.court },
  checkLabel: { flex: 1, fontSize: 13, color: color.ink, lineHeight: 19 },

  listRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: color.card, paddingHorizontal: space.md, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: color.line,
  },
  listRowLabel: { fontSize: 14, color: color.ink },
  listRowValue: { fontSize: 13, color: color.ink3, maxWidth: 140 },

  toggle: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: color.line, flexDirection: 'row', justifyContent: 'flex-start' },
  toggleOn: { backgroundColor: color.court },
  toggleDisabled: { opacity: 0.5 },
  toggleKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: color.white },
});

/* ---------- Toast (Stage 7.5 — network-error surfacing) ---------- */
/** Global, ephemeral, self-dismissing banner. `message` is stored as an
 *  i18n key (never a frozen string) by src/api/client.ts, so it re-
 *  localizes correctly and never bypasses the zero-hardcoded-strings rule.
 *  Mount ToastHost exactly once, at the root layout. */
export function ToastHost() {
  const { t } = useTranslation();
  const f = useFonts2();
  const insets = useSafeAreaInsets();
  const { message, kind, dismiss } = useToastStore();
  // C7 — slides/fades in on show, out on dismiss, instead of just
  // appearing/disappearing. `rendered` keeps the last non-null
  // message/kind on screen for the duration of the exit animation, since
  // `message` itself already flips to null the instant `dismiss()` runs.
  const [rendered, setRendered] = useState<{ message: string; kind: typeof kind } | null>(null);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(dismiss, 4000);
    return () => clearTimeout(timer);
  }, [message, dismiss]);

  useEffect(() => {
    if (message) {
      setRendered({ message, kind });
      anim.setValue(0);
      Animated.timing(anim, { toValue: 1, duration: motion.duration.slowIn, easing: motion.easing.outCubic, useNativeDriver: true }).start();
      return;
    }
    Animated.timing(anim, { toValue: 0, duration: motion.duration.slowOut, easing: motion.easing.inCubic, useNativeDriver: true }).start();
    // Animated's own completion callback is the normal unmount path, but
    // it's not guaranteed to fire — e.g. a second toast interrupting this
    // exit animation before it finishes calls back with `finished: false`
    // (confirmed: the previous version of this component relied on
    // `finished` alone and could get stuck showing stale text forever if
    // that happened, or if the callback was simply delayed/dropped for any
    // other reason). A plain timer bounded to the animation's own duration
    // clears `rendered` regardless — harmless to call twice, since
    // `setRendered(null)` is idempotent.
    const timer = setTimeout(() => setRendered(null), 160);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message]);

  if (!rendered) return null;
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] });
  return (
    <Animated.View
      style={[st7.toastWrap, { top: insets.top + space.sm, opacity: anim, transform: [{ translateY }] }]}
    >
      <Pressable
        onPress={dismiss}
        style={[st7.toast, rendered.kind === 'error' && st7.toastError]}
      >
        <Feather name={rendered.kind === 'error' ? 'wifi-off' : 'info'} size={16} color={color.white} />
        <Text style={[st7.toastText, { fontFamily: f.body }]}>{t(rendered.message)}</Text>
      </Pressable>
    </Animated.View>
  );
}

const st7 = StyleSheet.create({
  toastWrap: { position: 'absolute', start: space.md, end: space.md, zIndex: 999 },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: color.ink, borderRadius: radius.btn, paddingHorizontal: space.md, paddingVertical: 12,
    ...shadow.card,
  },
  toastError: { backgroundColor: color.loss },
  toastText: { flex: 1, fontSize: 13, color: color.white },
  devHint: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: color.amberSoft, borderWidth: 1, borderColor: color.amber,
    borderRadius: radius.card, padding: space.md, marginTop: space.md,
  },
  devHintLabel: { fontSize: 12.5, color: color.amber },
  devHintCode: { fontSize: 15, color: color.amber, letterSpacing: 1 },
});

/** Dev-only OTP code banner — there's no real SMS/email delivery yet
 *  (api/src/auth/otp.service.ts logs the code server-side instead), so
 *  without this a dev/tester has no way to complete signup/login short of
 *  querying Postgres or reading server logs by hand. `code` comes from the
 *  `/auth/otp/request` response's `devCode` field, which the backend only
 *  ever populates outside production — the `__DEV__` check here is a second,
 *  belt-and-suspenders gate so this can never render in a production build
 *  even if a caller forgets to check for a missing code first. */
export function DevOtpHint({ code }: { code?: string }) {
  const { t } = useTranslation();
  const f = useFonts2();
  if (!__DEV__ || !code) return null;
  return (
    <View style={st7.devHint}>
      <Feather name="terminal" size={14} color={color.amber} />
      <Text style={[st7.devHintLabel, { fontFamily: f.bodyMed }]}>{t('otp_dev_hint_label')}</Text>
      <LtrRow>
        <Text style={[st7.devHintCode, { fontFamily: 'IBMPlexMono_600SemiBold' }]}>{code}</Text>
      </LtrRow>
    </View>
  );
}

/* ---------- Popover (anchored dropdown) ---------- */
/** Generic anchored popover primitive — renders `anchor` in place, and on
 *  open, `children` in a Modal-hosted panel positioned just under/aligned
 *  to the anchor's measured on-screen rect. Modal (not a plain absolute
 *  View) is what makes the panel escape any parent's overflow/stacking
 *  context on both native and web (react-native-web portals Modal to
 *  document.body). Tapping anywhere outside the panel closes it; tapping
 *  an item inside is expected to close it too (callers should call
 *  `onClose` from their own item handlers — native doesn't bubble touches
 *  the way DOM does, so this can't be done generically here). */
export function Popover({
  visible, onClose, anchor, children, align = 'end',
}: {
  visible: boolean; onClose: () => void; anchor: React.ReactNode; children: React.ReactNode;
  align?: 'start' | 'end';
}) {
  const anchorRef = useRef<View>(null);
  const [rect, setRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  useEffect(() => {
    if (!visible) return;
    anchorRef.current?.measureInWindow((x, y, width, height) => setRect({ top: y, left: x, width, height }));
  }, [visible]);

  return (
    <View ref={anchorRef} collapsable={false}>
      {anchor}
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose}>
          {rect ? (
            <View
              style={[
                st8.popoverPanel,
                shadow.card,
                {
                  top: rect.top + rect.height + space.xs,
                  ...(align === 'end'
                    ? { right: Dimensions.get('window').width - (rect.left + rect.width) }
                    : { left: rect.left }),
                },
              ]}
            >
              {children}
            </View>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

/** Quick inline language switcher — a small "EN ▾" chip that opens a Popover
 *  listing all five `LOCALES` (src/i18n/index.ts), checkmarked on the active
 *  one, applying immediately via `setLocale`. Reusable anywhere a fast
 *  language switch is useful (currently: Landing's corner) — no navigation
 *  away from the current screen. */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const activeId = (i18n.language as LocaleId) in LOCALES ? (i18n.language as LocaleId) : 'en';

  const choose = async (id: LocaleId) => {
    setOpen(false);
    const needsReload = await setLocale(id);
    if (needsReload) {
      Alert.alert('Rally', t('restart_needed'));
    }
  };

  return (
    <Popover
      visible={open}
      onClose={() => setOpen(false)}
      anchor={<Chip label={`${LOCALES[activeId].code} ▾`} onPress={() => setOpen(true)} />}
    >
      <View style={st8.langMenu}>
        {(Object.keys(LOCALES) as LocaleId[]).map((id, i) => {
          const L = LOCALES[id];
          const on = id === activeId;
          return (
            <Pressable
              key={id}
              onPress={() => choose(id)}
              style={[st8.langMenuRow, i > 0 && st8.langMenuDivider]}
            >
              <Text style={[st8.langMenuCode, on && st8.langMenuCodeOn]}>{L.code}</Text>
              {on ? <Feather name="check" size={16} color={color.court} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Popover>
  );
}

const st8 = StyleSheet.create({
  popoverPanel: {
    position: 'absolute', backgroundColor: color.card, borderRadius: radius.card,
    borderWidth: 1, borderColor: color.line, overflow: 'hidden',
  },
  langMenu: {},
  langMenuRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 24,
    paddingVertical: 12, paddingHorizontal: space.md,
  },
  langMenuDivider: { borderTopWidth: 1, borderTopColor: color.line },
  langMenuCode: {
    fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 13, color: color.ink2, letterSpacing: 0.5,
  },
  langMenuCodeOn: { color: color.court },
});
