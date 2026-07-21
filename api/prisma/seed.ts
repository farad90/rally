// Seeds SportConfig — sport differences live in this data, never in
// application code (CLAUDE.md: `if (sport === 'tennis')` anywhere is a bug).
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// Match scoring format presets — v2.3 §2.0 / v2.4 §1 (shared across every
// format, not ladder-specific).
const SPORT_CONFIGS = [
  {
    id: 'tennis',
    name: 'Tennis',
    scoringSchemas: {
      presets: [
        {
          id: 'standardBestOf3',
          setsToWin: 2,
          gameFormat: '6-game sets, win by 2, 7-point tiebreak at 6-6',
          decider: 'full 3rd set',
        },
        {
          id: 'bestOf3MatchTiebreak',
          setsToWin: 2,
          gameFormat: '6-game sets, win by 2, 7-point tiebreak at 6-6',
          decider: '10-point match tiebreak instead of a 3rd set',
        },
        {
          id: 'proSet',
          setsToWin: 1,
          gameFormat: 'first to 8 (or 10) games, win by 2',
          decider: null,
        },
      ],
      noAd: { available: true, description: 'deuce becomes sudden-death (next point wins)' },
      default: 'bestOf3MatchTiebreak',
    },
    entryShapes: { singles: { size: 1 }, doubles: { size: 2 } },
    ratingScale: { min: 1, max: 7, step: 0.5 },
    statCatalog: ['aces', 'doubleFaults', 'winners', 'unforcedErrors', 'breakPointsWon'],
  },
  {
    id: 'padel',
    name: 'Padel',
    scoringSchemas: {
      presets: [
        {
          id: 'bestOf3',
          setsToWin: 2,
          gameFormat: '6-game sets, win by 2, tiebreak at 6-6',
          decider: 'full 3rd set',
        },
      ],
      goldenPoint: { available: true, default: true, description: 'sudden-death at deuce' },
      default: 'bestOf3',
    },
    entryShapes: { doubles: { size: 2 } },
    ratingScale: { min: 1, max: 7, step: 0.5 },
    statCatalog: ['winners', 'unforcedErrors', 'smashesWon', 'lobsWon'],
  },
  {
    id: 'pickleball',
    name: 'Pickleball',
    scoringSchemas: {
      presets: [
        { id: 'casual', pointsToWin: 15, winBy2: true, gamesToWin: 1 },
        { id: 'competitive', pointsToWin: 11, winBy2: true, gamesToWin: 2 },
      ],
      pointsToWinOptions: [11, 15, 21],
      default: 'competitive',
    },
    entryShapes: { singles: { size: 1 }, doubles: { size: 2 } },
    ratingScale: { min: 1, max: 6, step: 0.5 },
    statCatalog: ['winners', 'unforcedErrors', 'dinksWon'],
  },
];

async function main() {
  for (const sport of SPORT_CONFIGS) {
    await prisma.sportConfig.upsert({
      where: { id: sport.id },
      update: sport,
      create: sport,
    });
  }
  console.log(`Seeded ${SPORT_CONFIGS.length} SportConfig rows.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
