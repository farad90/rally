import { resolveStartReply } from './start';
import { callApi, getUserSession, RallyApiError } from '../api-client';
import { t } from '../i18n';

jest.mock('../api-client', () => {
  const actual = jest.requireActual('../api-client');
  return {
    ...actual,
    callApi: jest.fn(),
    getUserSession: jest.fn(),
  };
});

const mockedCallApi = callApi as jest.Mock;
const mockedGetUserSession = getUserSession as jest.Mock;

describe('resolveStartReply', () => {
  afterEach(() => jest.resetAllMocks());

  it('replies with the welcome message for a plain /start (no payload)', async () => {
    const reply = await resolveStartReply(undefined, 'tg1', 'fa');
    expect(reply.text).toBe(t('start_welcome', 'fa'));
    expect(mockedGetUserSession).not.toHaveBeenCalled();
  });

  it('tells an unlinked telegram user to link their account (404)', async () => {
    mockedGetUserSession.mockRejectedValue(new RallyApiError(404, 'not found'));
    const reply = await resolveStartReply('join_community-1', 'tg1', 'de');
    expect(reply.text).toBe(t('start_not_linked', 'de'));
    expect(mockedCallApi).not.toHaveBeenCalled();
  });

  it('reports verified:true using the real user locale, not the telegram language guess', async () => {
    mockedGetUserSession.mockResolvedValue({
      accessToken: 'tok',
      userId: 'u1',
      user: { id: 'u1', name: 'A', locale: 'tr' },
    });
    mockedCallApi.mockResolvedValue({ verified: true });

    const reply = await resolveStartReply('join_community-1', 'tg1', 'en');
    expect(reply.text).toBe(t('start_join_verified', 'tr'));
    expect(mockedCallApi).toHaveBeenCalledWith(
      '/communities/community-1/telegram/verify-member',
      expect.objectContaining({
        method: 'POST',
        body: { telegramUserId: 'tg1' },
        accessToken: 'tok',
      }),
    );
  });

  it('reports verified:false distinctly from verified:true', async () => {
    mockedGetUserSession.mockResolvedValue({
      accessToken: 'tok',
      userId: 'u1',
      user: { id: 'u1', name: 'A', locale: 'en' },
    });
    mockedCallApi.mockResolvedValue({ verified: false });

    const reply = await resolveStartReply('join_community-1', 'tg1', 'en');
    expect(reply.text).toBe(t('start_join_not_verified', 'en'));
  });

  it('falls back to a generic error on any other failure', async () => {
    mockedGetUserSession.mockResolvedValue({
      accessToken: 'tok',
      userId: 'u1',
      user: { id: 'u1', name: 'A', locale: 'ar' },
    });
    mockedCallApi.mockRejectedValue(new Error('boom'));

    const reply = await resolveStartReply('join_community-1', 'tg1', 'en');
    expect(reply.text).toBe(t('start_error', 'ar'));
  });
});
