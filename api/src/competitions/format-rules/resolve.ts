import { BadRequestException } from '@nestjs/common';
import { FormatType } from '@prisma/client';
import {
  BracketRules,
  BracketVariant,
  defaultBracketRules,
} from './bracket-rules';
import { LadderRules, defaultLadderRules } from './ladder-rules';
import { PoolRules, PoolVariant, defaultPoolRules } from './pool-rules';
import { LeagueRules, defaultLeagueRules } from './league-rules';
import { BoxLeagueRules, defaultBoxLeagueRules } from './box-league-rules';
import {
  TeamEntryShapeDefault,
  TeamRules,
  defaultTeamRules,
} from './team-rules';

export type FormatRulesConfig =
  | LadderRules
  | BracketRules
  | PoolRules
  | LeagueRules
  | BoxLeagueRules
  | TeamRules;

/**
 * Merges organizer overrides onto each family's preset — v2.3 §2.7 / v2.4:
 * ship filled-in defaults, the organizer edits only what they want to
 * change, never a wall of blank fields. `formatType` is validated here
 * rather than trusting the caller. `custom` has no single rules shape (the
 * organizer composes a stage graph instead — see
 * CompetitionsService.createCustom) and never reaches this function.
 * `sportTeamShape` is only read for `formatType === 'team'` — resolved by
 * the caller from `SportConfig.entryShapes.team`, never a sport
 * conditional here (CLAUDE.md hard rule).
 */
export function resolveFormatRulesConfig(
  formatType: FormatType,
  overrides: Record<string, unknown> = {},
  sportTeamShape?: TeamEntryShapeDefault,
): FormatRulesConfig {
  if (formatType === 'ladder') {
    const variant =
      (overrides.variant as LadderRules['variant']) ?? 'standard';
    return { ...defaultLadderRules(variant), ...overrides, variant };
  }
  if (formatType === 'bracket') {
    const variant =
      (overrides.variant as BracketVariant | undefined) ?? 'single';
    return {
      ...defaultBracketRules(variant),
      ...overrides,
      variant,
    };
  }
  if (formatType === 'pool') {
    const variant =
      (overrides.variant as PoolVariant | undefined) ?? 'roundRobin';
    return { ...defaultPoolRules(variant), ...overrides, variant };
  }
  if (formatType === 'league') {
    return { ...defaultLeagueRules(), ...overrides };
  }
  if (formatType === 'box') {
    return { ...defaultBoxLeagueRules(), ...overrides };
  }
  if (formatType === 'team') {
    return { ...defaultTeamRules(sportTeamShape), ...overrides };
  }
  throw new BadRequestException(
    `formatType '${formatType}' is not implemented yet — 'custom' is handled by CompetitionsService.createCustom, not resolveFormatRulesConfig; 'swiss' as a top-level formatType is superseded by { formatType: 'pool', variant: 'swiss' }.`,
  );
}

export * from './ladder-rules';
export * from './bracket-rules';
export * from './pool-rules';
export * from './league-rules';
export * from './box-league-rules';
export * from './team-rules';
export * from './scoring-format';
export * from './types';
