import { resolveChallengeResponse, resolveRelationshipResponse } from './actions';
import { callApiAsUser, getUserSession } from '../api-client';
import { t } from '../i18n';

jest.mock('../api-client', () => ({
  ...jest.requireActual('../api-client'),
  callApiAsUser: jest.fn(),
  getUserSession: jest.fn(),
}));

const mockedCallApiAsUser = callApiAsUser as jest.Mock;
const mockedGetUserSession = getUserSession as jest.Mock;

describe('resolveChallengeResponse', () => {
  afterEach(() => jest.resetAllMocks());

  it('accepts by calling the real respond endpoint with accept:true', async () => {
    mockedGetUserSession.mockResolvedValue({ user: { locale: 'en' } });
    mockedCallApiAsUser.mockResolvedValue({});
    const reply = await resolveChallengeResponse('tg1', 'fa', 'c1', true);
    expect(reply).toBe(t('action_challenge_accepted', 'en'));
    expect(mockedCallApiAsUser).toHaveBeenCalledWith('tg1', '/challenges/c1/respond', {
      method: 'POST',
      body: { accept: true },
    });
  });

  it('declines by calling the real respond endpoint with accept:false', async () => {
    mockedGetUserSession.mockResolvedValue({ user: { locale: 'de' } });
    mockedCallApiAsUser.mockResolvedValue({});
    const reply = await resolveChallengeResponse('tg1', 'en', 'c1', false);
    expect(reply).toBe(t('action_challenge_declined', 'de'));
    expect(mockedCallApiAsUser).toHaveBeenCalledWith('tg1', '/challenges/c1/respond', {
      method: 'POST',
      body: { accept: false },
    });
  });

  it('falls back to a generic error on failure', async () => {
    mockedGetUserSession.mockResolvedValue({ user: { locale: 'ar' } });
    mockedCallApiAsUser.mockRejectedValue(new Error('boom'));
    const reply = await resolveChallengeResponse('tg1', 'en', 'c1', true);
    expect(reply).toBe(t('action_error', 'ar'));
  });
});

describe('resolveRelationshipResponse', () => {
  afterEach(() => jest.resetAllMocks());

  it('calls the real accept endpoint', async () => {
    mockedGetUserSession.mockResolvedValue({ user: { locale: 'tr' } });
    mockedCallApiAsUser.mockResolvedValue({});
    const reply = await resolveRelationshipResponse('tg1', 'en', 'r1', true);
    expect(reply).toBe(t('action_relationship_accepted', 'tr'));
    expect(mockedCallApiAsUser).toHaveBeenCalledWith('tg1', '/relationships/r1/accept', {
      method: 'POST',
    });
  });

  it('calls the real decline endpoint', async () => {
    mockedGetUserSession.mockResolvedValue({ user: { locale: 'en' } });
    mockedCallApiAsUser.mockResolvedValue({});
    const reply = await resolveRelationshipResponse('tg1', 'en', 'r1', false);
    expect(reply).toBe(t('action_relationship_declined', 'en'));
    expect(mockedCallApiAsUser).toHaveBeenCalledWith('tg1', '/relationships/r1/decline', {
      method: 'POST',
    });
  });
});
