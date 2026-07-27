/**
 * Team Competition — v2.4 §5. `rubbers` IS the SportConfig team-entry
 * shape (v2 §7) made concrete per competition — the default is read from
 * `SportConfig.entryShapes.team`, never a sport conditional here (CLAUDE.md
 * hard rule). `structureType` picks which existing Stage type paces the
 * ties among teams (bracket knockout or pool round-robin) — not a new
 * Stage type, the tie's nested rubbers are what's new (Fixture already
 * supports `parentFixtureId`/`childFixtures` for exactly this, schema-
 * ready since Stage 7, unused until now).
 */
export type RubberType = 'singles' | 'doubles';

export interface RubberSpec {
  type: RubberType;
  count: number;
}

export interface TeamRules {
  structureType: 'bracket' | 'pool';
  teamSize: number;
  rubbers: RubberSpec[];
  rubberOrder: 'fixed' | 'captainsChoice';
  tieDecisionRule: 'mostRubbersWon' | 'aggregateSets' | 'aggregateGames';
  substitutionPolicy: 'notAllowed' | 'betweenRubbersOnly';

  // §1 shared fields for organizer-scheduled fixtures
  walkoverPolicy: 'opponentAdvances' | 'organizerReview';
  resultReportingWindowHours: number;
}

export interface TeamEntryShapeDefault {
  teamSize: number;
  rubbers: RubberSpec[];
}

/** Fallback if a sport's SportConfig.entryShapes carries no `team` key yet. */
const FALLBACK_TEAM_SHAPE: TeamEntryShapeDefault = {
  teamSize: 4,
  rubbers: [
    { type: 'singles', count: 2 },
    { type: 'doubles', count: 1 },
  ],
};

export function defaultTeamRules(
  sportTeamShape?: TeamEntryShapeDefault,
): TeamRules {
  const shape = sportTeamShape ?? FALLBACK_TEAM_SHAPE;
  return {
    structureType: 'bracket',
    teamSize: shape.teamSize,
    rubbers: shape.rubbers,
    rubberOrder: 'fixed',
    tieDecisionRule: 'mostRubbersWon',
    substitutionPolicy: 'betweenRubbersOnly',
    walkoverPolicy: 'opponentAdvances',
    resultReportingWindowHours: 48,
  };
}
