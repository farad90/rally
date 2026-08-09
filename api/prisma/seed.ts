// Seeds SportConfig — sport differences live in this data, never in
// application code (CLAUDE.md: `if (sport === 'tennis')` anywhere is a bug).
import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { generateUniqueUsername, initialsFor, toneFor } from '../src/common/user-derived';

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
    entryShapes: {
      singles: { size: 1 },
      doubles: { size: 2 },
      team: {
        teamSize: 4,
        rubbers: [{ type: 'singles', count: 2 }, { type: 'doubles', count: 1 }],
      },
    },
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
    entryShapes: {
      doubles: { size: 2 },
      team: { teamSize: 6, rubbers: [{ type: 'doubles', count: 3 }] },
    },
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
    entryShapes: {
      singles: { size: 1 },
      doubles: { size: 2 },
      team: {
        teamSize: 4,
        rubbers: [{ type: 'singles', count: 2 }, { type: 'doubles', count: 1 }],
      },
    },
    ratingScale: { min: 1, max: 6, step: 0.5 },
    statCatalog: ['winners', 'unforcedErrors', 'dinksWon'],
  },
];

// One-line credential pair for quick manual testing — never seeded in
// production, and not a stand-in for OTP verification (this account is
// created pre-verified, same as a real signup would end up after OTP).
const DEV_TEST_EMAIL = 'test@rally.dev';
const DEV_TEST_PASSWORD = 'test1234';

async function seedDevTestAccount() {
  if (process.env.NODE_ENV === 'production') return;

  const passwordHash = await bcrypt.hash(DEV_TEST_PASSWORD, 10);
  const existing = await prisma.authMethod.findUnique({
    where: { type_identifier: { type: 'email', identifier: DEV_TEST_EMAIL } },
  });

  if (existing) {
    await prisma.authMethod.update({
      where: { id: existing.id },
      data: { passwordHash },
    });
  } else {
    const username = await generateUniqueUsername(prisma, 'Rally Test Account');
    await prisma.user.create({
      data: {
        name: 'Rally Test Account',
        username,
        initials: initialsFor('Rally Test Account'),
        tone: toneFor(DEV_TEST_EMAIL),
        avatarSource: 'initials',
        locale: 'en',
        calendarSystem: 'gregorian',
        onboarded: true,
        notifications: {
          challenges: true,
          messages: true,
          competitions: true,
          community: true,
        },
        authMethods: {
          create: {
            type: 'email',
            identifier: DEV_TEST_EMAIL,
            verifiedAt: new Date(),
            passwordHash,
          },
        },
      },
    });
  }
  console.log(`Seeded dev test account: ${DEV_TEST_EMAIL} / ${DEV_TEST_PASSWORD}`);
}

// Role-coverage test accounts for manual QA — one account per role plus a
// combined account, all sharing a fixed password. Never seeded in
// production. Roles are capabilities on one account (CLAUDE.md), so each
// entry just grants a different Role set on top of the same User shape.
const ROLE_TEST_PASSWORD = 'test1234';
const ROLE_TEST_ACCOUNTS: { name: string; email: string; roles: string[] }[] = [
  { name: 'Rally Player', email: 'qa.player@rally.dev', roles: ['player'] },
  { name: 'Rally Coach', email: 'qa.coach@rally.dev', roles: ['player', 'coach'] },
  { name: 'Rally Organizer', email: 'qa.organizer@rally.dev', roles: ['player', 'organizer'] },
  { name: 'Rally Club Manager', email: 'qa.clubmanager@rally.dev', roles: ['player', 'club_manager'] },
  { name: 'Rally Vendor', email: 'qa.vendor@rally.dev', roles: ['player', 'vendor'] },
  {
    name: 'Rally All Roles',
    email: 'qa.allroles@rally.dev',
    roles: ['player', 'coach', 'organizer', 'club_manager', 'vendor'],
  },
];

async function seedRoleTestAccounts() {
  if (process.env.NODE_ENV === 'production') return;

  const passwordHash = await bcrypt.hash(ROLE_TEST_PASSWORD, 10);

  for (const account of ROLE_TEST_ACCOUNTS) {
    const existingAuth = await prisma.authMethod.findUnique({
      where: { type_identifier: { type: 'email', identifier: account.email } },
    });

    const userId = existingAuth
      ? existingAuth.userId
      : (
          await prisma.user.create({
            data: {
              name: account.name,
              username: await generateUniqueUsername(prisma, account.name),
              initials: initialsFor(account.name),
              tone: toneFor(account.email),
              avatarSource: 'initials',
              locale: 'en',
              calendarSystem: 'gregorian',
              onboarded: true,
              notifications: {
                challenges: true,
                messages: true,
                competitions: true,
                community: true,
              },
              authMethods: {
                create: {
                  type: 'email',
                  identifier: account.email,
                  verifiedAt: new Date(),
                  passwordHash,
                },
              },
            },
          })
        ).id;

    if (existingAuth) {
      await prisma.authMethod.update({ where: { id: existingAuth.id }, data: { passwordHash } });
    }

    for (const role of account.roles) {
      await prisma.role.upsert({
        where: { userId_type: { userId, type: role as never } },
        update: {},
        create: { userId, type: role as never },
      });
    }

    if (account.roles.includes('coach')) {
      await prisma.coachProfile.upsert({
        where: { userId },
        update: {},
        create: { userId },
      });
    }

    await prisma.playerProfile.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
  }

  console.log(`Seeded ${ROLE_TEST_ACCOUNTS.length} role-coverage test accounts (password: ${ROLE_TEST_PASSWORD}):`);
  for (const account of ROLE_TEST_ACCOUNTS) {
    console.log(`  ${account.email} — roles: ${account.roles.join(', ')}`);
  }
}

async function main() {
  for (const sport of SPORT_CONFIGS) {
    await prisma.sportConfig.upsert({
      where: { id: sport.id },
      update: sport,
      create: sport,
    });
  }
  console.log(`Seeded ${SPORT_CONFIGS.length} SportConfig rows.`);

  await seedDevTestAccount();
  await seedRoleTestAccounts();
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
