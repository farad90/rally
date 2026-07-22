import { resolveCompetitionsReply } from './competitions';
import { callApi, getUserSession, RallyApiError } from '../api-client';
import { t } from '../i18n';

jest.mock('../api-client', () => ({
  ...jest.requireActual('../api-client'),
  callApi: jest.fn(),
  callApiAsUser: jest.fn(),
  getUserSession: jest.fn(),
}));

const mockedCallApi = callApi as jest.Mock;
const mockedGetUserSession = getUserSession as jest.Mock;

function mockApiRoutes(routes: Record<string, unknown>) {
  mockedCallApi.mockImplementation(async (path: string) => {
    for (const [prefix, value] of Object.entries(routes)) {
      if (path.startsWith(prefix)) return value;
    }
    throw new Error(`Unmocked path: ${path}`);
  });
}

describe('resolveCompetitionsReply', () => {
  afterEach(() => jest.resetAllMocks());

  it('tells an unlinked user to link their account', async () => {
    mockedGetUserSession.mockRejectedValue(new RallyApiError(404, 'not found'));
    const reply = await resolveCompetitionsReply('tg1', 'en', undefined);
    expect(reply.text).toBe(t('start_not_linked', 'en'));
  });

  it('shows the empty state when the user has no competitions', async () => {
    mockedGetUserSession.mockResolvedValue({
      accessToken: 'tok',
      userId: 'u1',
      user: { locale: 'en' },
    });
    mockApiRoutes({ '/me/competitions': [] });
    const reply = await resolveCompetitionsReply('tg1', 'en', undefined);
    expect(reply.text).toBe(t('comps_empty', 'en'));
  });

  it('skips the community picker when everything is in one bucket', async () => {
    mockedGetUserSession.mockResolvedValue({
      accessToken: 'tok',
      userId: 'u1',
      user: { locale: 'en' },
    });
    mockApiRoutes({
      '/me/competitions': [
        { id: 'comp1', name: 'Solo Ladder', communityId: null, role: 'player', stages: [{ id: 's1', type: 'ladder', order: 0 }] },
      ],
      '/competitions/comp1': {
        id: 'comp1',
        name: 'Solo Ladder',
        communityId: null,
        stages: [
          {
            id: 's1',
            type: 'ladder',
            order: 0,
            entries: [{ id: 'e1', memberUserIds: ['u1'], name: 'Me' }],
            fixtures: [],
          },
        ],
      },
      '/me/challenges': [],
      '/stages/s1/challengeable': [],
      '/stages/s1/leave-balance': { leaveDaysPerCycle: 14, daysUsed: 0, daysRemaining: 14, activeLeave: null },
    });
    const reply = await resolveCompetitionsReply('tg1', 'en', undefined);
    expect(reply.text).toContain('Solo Ladder');
    expect(reply.text).toContain(t('comps_state_free_none', 'en'));
    expect(reply.keyboard?.inline_keyboard.flat().length).toBeGreaterThan(0); // leave button offered
  });

  it('shows a community picker when competitions span more than one community', async () => {
    mockedGetUserSession.mockResolvedValue({
      accessToken: 'tok',
      userId: 'u1',
      user: { locale: 'en' },
    });
    mockApiRoutes({
      '/me/competitions': [
        { id: 'comp1', name: 'A', communityId: 'comm1', role: 'player', stages: [] },
        { id: 'comp2', name: 'B', communityId: 'comm2', role: 'player', stages: [] },
      ],
      '/communities/comm1': { id: 'comm1', name: 'Club One' },
      '/communities/comm2': { id: 'comm2', name: 'Club Two' },
    });
    const reply = await resolveCompetitionsReply('tg1', 'en', undefined);
    expect(reply.text).toBe(t('comps_pick_community', 'en'));
    const labels = reply.keyboard!.inline_keyboard.flat().map((b) => b.text);
    expect(labels).toEqual(['Club One', 'Club Two']);
  });

  it("reports need_respond for an incoming pending challenge on that stage", async () => {
    mockedGetUserSession.mockResolvedValue({
      accessToken: 'tok',
      userId: 'u1',
      user: { locale: 'en' },
    });
    mockApiRoutes({
      '/me/competitions': [
        { id: 'comp1', name: 'Ladder', communityId: null, role: 'player', stages: [{ id: 's1', type: 'ladder', order: 0 }] },
      ],
      '/competitions/comp1': {
        id: 'comp1',
        name: 'Ladder',
        communityId: null,
        stages: [
          { id: 's1', type: 'ladder', order: 0, entries: [{ id: 'e1', memberUserIds: ['u1'], name: 'Me' }], fixtures: [] },
        ],
      },
      '/me/challenges': [
        { stageId: 's1', direction: 'incoming', status: 'pending', opponentName: 'Rival' },
      ],
      '/stages/s1/leave-balance': { leaveDaysPerCycle: 14, daysUsed: 0, daysRemaining: 14, activeLeave: null },
    });
    const reply = await resolveCompetitionsReply('tg1', 'en', undefined);
    expect(reply.text).toContain(t('comps_state_need_respond', 'en', { opponent: 'Rival' }));
  });

  it('reports need_schedule for a pending Fixture involving my entry', async () => {
    mockedGetUserSession.mockResolvedValue({
      accessToken: 'tok',
      userId: 'u1',
      user: { locale: 'en' },
    });
    mockApiRoutes({
      '/me/competitions': [
        { id: 'comp1', name: 'Ladder', communityId: null, role: 'player', stages: [{ id: 's1', type: 'ladder', order: 0 }] },
      ],
      '/competitions/comp1': {
        id: 'comp1',
        name: 'Ladder',
        communityId: null,
        stages: [
          {
            id: 's1',
            type: 'ladder',
            order: 0,
            entries: [
              { id: 'e1', memberUserIds: ['u1'], name: 'Me' },
              { id: 'e2', memberUserIds: ['u2'], name: 'Rival' },
            ],
            fixtures: [{ id: 'f1', entryAId: 'e1', entryBId: 'e2', status: 'pending', result: null }],
          },
        ],
      },
      '/me/challenges': [],
      '/stages/s1/leave-balance': { leaveDaysPerCycle: 14, daysUsed: 0, daysRemaining: 14, activeLeave: null },
    });
    const reply = await resolveCompetitionsReply('tg1', 'en', undefined);
    expect(reply.text).toContain(t('comps_state_need_schedule', 'en', { opponent: 'Rival' }));
  });

  it('shows the leave-active line (no button) when currently on leave', async () => {
    mockedGetUserSession.mockResolvedValue({
      accessToken: 'tok',
      userId: 'u1',
      user: { locale: 'en' },
    });
    mockApiRoutes({
      '/me/competitions': [
        { id: 'comp1', name: 'Ladder', communityId: null, role: 'player', stages: [{ id: 's1', type: 'ladder', order: 0 }] },
      ],
      '/competitions/comp1': {
        id: 'comp1',
        name: 'Ladder',
        communityId: null,
        stages: [
          { id: 's1', type: 'ladder', order: 0, entries: [{ id: 'e1', memberUserIds: ['u1'], name: 'Me' }], fixtures: [] },
        ],
      },
      '/me/challenges': [],
      '/stages/s1/challengeable': [],
      '/stages/s1/leave-balance': {
        leaveDaysPerCycle: 14,
        daysUsed: 5,
        daysRemaining: 9,
        activeLeave: { startDate: '2030-01-01', endDate: '2030-01-06' },
      },
    });
    const reply = await resolveCompetitionsReply('tg1', 'en', undefined);
    expect(reply.text).toContain('🏖');
    expect(reply.keyboard?.inline_keyboard.flat().length ?? 0).toBe(0);
  });
});
