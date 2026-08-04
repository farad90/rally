import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Stage 8 deliverable 1 — GET /venues/:venueId/availability?date=. The
 * court/time conflict-check the schedule-proposal flow lost at Stage 7.5
 * (BACKEND-DONE.md finding #8 — dropped outright, no real endpoint to defer
 * to). No `Venue` entity exists anywhere in the schema, so this reads real
 * busy slots straight off `Fixture.venueId`/`court`/`scheduledAt` for a
 * given calendar day.
 */
describe('Venue availability (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const createdUserNames: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    prisma = moduleFixture.get(PrismaService);
  });

  afterAll(async () => {
    const testUsers = await prisma.user.findMany({
      where: { name: { in: createdUserNames } },
    });
    await prisma.competition.deleteMany({
      where: { createdByUserId: { in: testUsers.map((u) => u.id) } },
    });
    await prisma.user.deleteMany({ where: { name: { in: createdUserNames } } });
    await app.close();
  });

  function server() {
    return app.getHttpServer();
  }

  async function requestOtpAndCapture(identifier: string): Promise<string> {
    const res = await request(server())
      .post('/auth/otp/request')
      .send({ method: 'email', identifier })
      .expect(200);
    const captured = (res.body as { devCode?: string }).devCode;
    if (!captured)
      throw new Error(
        'OTP request did not return a devCode (non-production only)',
      );
    return captured;
  }

  async function signUpPlayer(
    name: string,
  ): Promise<{ userId: string; token: string }> {
    createdUserNames.push(name);
    const email = `${name.replace(/\s+/g, '').toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
    const code = await requestOtpAndCapture(email);
    const res = await request(server())
      .post('/auth/signup')
      .send({ method: 'email', email, name, password: 'Secret123!', code })
      .expect(201);
    return { userId: res.body.user.id, token: res.body.tokens.accessToken };
  }

  it('is public (no auth required)', async () => {
    await request(server())
      .get('/venues/v1/availability')
      .query({ date: '2099-01-01' })
      .expect(200);
  });

  it('rejects an invalid date', async () => {
    await request(server())
      .get('/venues/v1/availability')
      .query({ date: 'not-a-date' })
      .expect(400);
  });

  it('returns real busy slots for scheduled fixtures at that venue/day, and none for an empty day', async () => {
    const organizer = await signUpPlayer('VenueAvailOrganizer');
    const opponent = await signUpPlayer('VenueAvailOpponent');

    const competitionRes = await request(server())
      .post('/competitions')
      .set('Authorization', `Bearer ${organizer.token}`)
      .send({
        sportId: 'tennis',
        name: 'E2E Venue Availability Ladder',
        formatType: 'ladder',
        entries: [
          {
            type: 'player',
            memberUserIds: [organizer.userId],
            name: 'VenueAvailOrganizer',
          },
          {
            type: 'player',
            memberUserIds: [opponent.userId],
            name: 'VenueAvailOpponent',
          },
        ],
        formatRulesConfig: { initialSeeding: 'registrationOrder' },
      })
      .expect(201);
    const stage = competitionRes.body.stages[0];
    const entryA = stage.entries[0].id;
    const entryB = stage.entries[1].id;

    const venueId = `e2e-venue-${Date.now()}`;
    // Local server time, matching messages.service.ts's slotToDate — the
    // same construction that populates Fixture.scheduledAt for real
    // schedule proposals (deliberately not a UTC timestamp).
    const scheduledAt = new Date(2030, 5, 15, 14, 0, 0);
    const dateStr = '2030-06-15';
    const nextDateStr = '2030-06-16';
    await prisma.fixture.create({
      data: {
        stageId: stage.id,
        entryAId: entryA,
        entryBId: entryB,
        venueId,
        court: 'Court 1',
        scheduledAt,
        status: 'scheduled',
      },
    });

    const busyDay = await request(server())
      .get(`/venues/${venueId}/availability`)
      .query({ date: dateStr })
      .expect(200);
    expect(busyDay.body).toMatchObject({ venueId, date: dateStr });
    expect(busyDay.body.busy).toEqual([{ court: 'Court 1', hour: 14 }]);

    const emptyDay = await request(server())
      .get(`/venues/${venueId}/availability`)
      .query({ date: nextDateStr })
      .expect(200);
    expect(emptyDay.body.busy).toEqual([]);
  });
});
