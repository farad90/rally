import { resolveNeedsReply } from './needs';
import { callApi, getUserSession, RallyApiError } from '../api-client';
import { t } from '../i18n';

jest.mock('../api-client', () => ({
  ...jest.requireActual('../api-client'),
  callApi: jest.fn(),
  getUserSession: jest.fn(),
}));

const mockedCallApi = callApi as jest.Mock;
const mockedGetUserSession = getUserSession as jest.Mock;

describe('resolveNeedsReply', () => {
  afterEach(() => jest.resetAllMocks());

  it('tells an unlinked user to link their account', async () => {
    mockedGetUserSession.mockRejectedValue(new RallyApiError(404, 'not found'));
    const reply = await resolveNeedsReply('tg1', 'fa');
    expect(reply.text).toBe(t('start_not_linked', 'fa'));
  });

  it('is empty when there are no incoming pending challenges', async () => {
    mockedGetUserSession.mockResolvedValue({ accessToken: 'tok', user: { locale: 'en' } });
    mockedCallApi.mockResolvedValue([
      { direction: 'outgoing', opponentName: 'X', competitionName: 'Y' },
    ]);
    const reply = await resolveNeedsReply('tg1', 'en');
    expect(reply.text).toBe(t('needs_empty', 'en'));
  });

  it('lists only incoming challenges, flat across competitions, in the real user locale', async () => {
    mockedGetUserSession.mockResolvedValue({ accessToken: 'tok', user: { locale: 'de' } });
    mockedCallApi.mockResolvedValue([
      { direction: 'incoming', opponentName: 'Alice', competitionName: 'Ladder A' },
      { direction: 'outgoing', opponentName: 'Bob', competitionName: 'Ladder B' },
      { direction: 'incoming', opponentName: 'Carol', competitionName: 'Ladder C' },
    ]);
    const reply = await resolveNeedsReply('tg1', 'en');
    expect(reply.text).toBe(
      [
        t('needs_item', 'de', { opponent: 'Alice', competition: 'Ladder A' }),
        t('needs_item', 'de', { opponent: 'Carol', competition: 'Ladder C' }),
      ].join('\n'),
    );
    expect(mockedCallApi).toHaveBeenCalledWith(
      '/me/challenges?status=pending',
      expect.objectContaining({ accessToken: 'tok' }),
    );
  });
});
