import { BadRequestException } from '@nestjs/common';
import { FormatType } from '@prisma/client';
import {
  BracketRules,
  BracketVariant,
  defaultBracketRules,
} from './bracket-rules';
import { LadderRules, defaultLadderRules } from './ladder-rules';
import { PoolRules, PoolVariant, defaultPoolRules } from './pool-rules';

export type FormatRulesConfig = LadderRules | BracketRules | PoolRules;

/**
 * Merges organizer overrides onto the "Standard Ladder"/bracket/pool preset
 * — v2.3 §2.7 / v2.4: ship filled-in defaults, the organizer edits only
 * what they want to change, never a wall of blank fields. `formatType` is
 * validated here rather than trusting the caller; `swiss`/`team` are typed
 * in the schema (Competition.formatType) but their engine logic is a
 * documented Phase 3 fast-follow, not built yet.
 */
export function resolveFormatRulesConfig(
  formatType: FormatType,
  overrides: Record<string, unknown> = {},
): FormatRulesConfig {
  if (formatType === 'ladder') {
    return { ...defaultLadderRules(), ...overrides };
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
  throw new BadRequestException(
    `formatType '${formatType}' is not implemented yet in Stage 7 Phase 3 — Ladder, Bracket, and Pool are built; Swiss/Team are a documented fast-follow (BACKEND-PROGRESS.md).`,
  );
}

export * from './ladder-rules';
export * from './bracket-rules';
export * from './pool-rules';
export * from './scoring-format';
export * from './types';
