/**
 * Tour registry — Phase 3 (Settings & Feature Additions: Onboarding Tour +
 * Help Menu). ONE file by design, same "append, don't scatter" rule as
 * src/i18n/index.ts / src/theme/tokens.ts: future phases (5/6/7, per the
 * executive spec) each add ONE new entry to `TOURS` below — never rewrite
 * this file, never scatter tour definitions elsewhere.
 *
 * `TourDefinition.key` MUST equal its own key in the `TOURS` record (kept
 * redundant on purpose — call sites that already hold a `TourDefinition`
 * value, e.g. TourProvider's active-tour state, can read `.key` without
 * also needing the record it came from).
 *
 * Every step's `titleKey`/`bodyKey` must have a real translation in all
 * five locales (src/i18n/index.ts) — tour copy is user-visible text like
 * any other, per CLAUDE.md's zero-hardcoded-strings rule.
 */
import { Feather } from '@expo/vector-icons';

/**
 * `legacy_connection_migrated` (Phase 5, Follow-Only Social Graph) — auto-
 * triggers for a user who has real evidence of having used the
 * now-removed Connection feature: at least one `Follow` row carrying
 * `migratedFromRelationshipId` (set only by that phase's data-backfill
 * migration on the two Follow rows it mirrors from a formerly-active
 * Connection Relationship — see schema.prisma's comment on that column
 * and CLAUDE.md's Phase 5 section). TourProvider.tsx checks this via
 * src/queries/social.ts's cached `following` list, the same data the
 * profile screen already fetches for its own Follow button state.
 */
export type TourAutoTrigger = 'first_app_open' | 'manual' | 'legacy_connection_migrated';

/**
 * `placement` drives TourStep.tsx's honestly-scoped overlay: NOT a
 * pixel-measured spotlight cutout around a real on-screen element (the
 * tab bar icons live inside expo-router's own Tabs navigator, which
 * doesn't expose stable native refs to measure across screens/platforms
 * without real fragility) — instead each step's card anchors near the
 * named UI region it's introducing: 'bottom' sits just above the tab bar
 * (every step about a tab), 'top' sits just below the TopBar, 'center' is
 * for an intro/closing step with no single on-screen target.
 */
export type TourStepPlacement = 'top' | 'bottom' | 'center';

export interface TourStepDef {
  key: string;
  titleKey: string;
  bodyKey: string;
  placement: TourStepPlacement;
  icon?: keyof typeof Feather.glyphMap;
}

export interface TourDefinition {
  key: string;
  /** i18n key for this tour's display name, shown in Settings > Help &
   *  Support's "Tours" list (see app/settings/help.tsx). */
  nameKey: string;
  autoTriggerOn: TourAutoTrigger;
  steps: TourStepDef[];
}

export const TOURS: Record<string, TourDefinition> = {
  main_onboarding: {
    key: 'main_onboarding',
    nameKey: 'tour_main_onboarding_name',
    autoTriggerOn: 'first_app_open',
    steps: [
      {
        key: 'welcome',
        titleKey: 'tour_main_onboarding_step_welcome_title',
        bodyKey: 'tour_main_onboarding_step_welcome_body',
        placement: 'center',
      },
      {
        key: 'home',
        titleKey: 'tour_main_onboarding_step_home_title',
        bodyKey: 'tour_main_onboarding_step_home_body',
        placement: 'bottom',
        icon: 'home',
      },
      {
        key: 'alerts',
        titleKey: 'tour_main_onboarding_step_alerts_title',
        bodyKey: 'tour_main_onboarding_step_alerts_body',
        placement: 'bottom',
        icon: 'bell',
      },
      {
        key: 'competitions',
        titleKey: 'tour_main_onboarding_step_competitions_title',
        bodyKey: 'tour_main_onboarding_step_competitions_body',
        placement: 'bottom',
        icon: 'award',
      },
      {
        key: 'explore',
        titleKey: 'tour_main_onboarding_step_explore_title',
        bodyKey: 'tour_main_onboarding_step_explore_body',
        placement: 'bottom',
        icon: 'compass',
      },
      {
        key: 'me',
        titleKey: 'tour_main_onboarding_step_me_title',
        bodyKey: 'tour_main_onboarding_step_me_body',
        placement: 'bottom',
        icon: 'user',
      },
    ],
  },
  // Phase 5 (Follow-Only Social Graph) — explains the Connection->Follow
  // simplification to users who actually used Connection before. Shown
  // only to users with real legacy-connection evidence (see
  // TourAutoTrigger's doc comment above), never to a brand-new signup.
  follow_system: {
    key: 'follow_system',
    nameKey: 'tour_follow_system_name',
    autoTriggerOn: 'legacy_connection_migrated',
    steps: [
      {
        key: 'intro',
        titleKey: 'tour_follow_system_step_intro_title',
        bodyKey: 'tour_follow_system_step_intro_body',
        placement: 'center',
      },
      {
        key: 'unified',
        titleKey: 'tour_follow_system_step_unified_title',
        bodyKey: 'tour_follow_system_step_unified_body',
        placement: 'center',
        icon: 'user-check',
      },
      {
        key: 'done',
        titleKey: 'tour_follow_system_step_done_title',
        bodyKey: 'tour_follow_system_step_done_body',
        placement: 'center',
        icon: 'check-circle',
      },
    ],
  },
  // Future phases (6/7 per the executive spec) add new entries HERE —
  // e.g. ladder_challenge_flow — edit this file, don't rewrite it. Each
  // new tour just needs a `key`/`nameKey`/`autoTriggerOn`/`steps`
  // following the same shape; no backend change is ever required
  // (UserTourProgress.tourKey is a plain string column, not an enum).
};
