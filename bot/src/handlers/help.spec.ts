import { resolveHelpReply } from './help';
import { getUserSession } from '../api-client';
import { t } from '../i18n';

jest.mock('../api-client', () => ({
  ...jest.requireActual('../api-client'),
  getUserSession: jest.fn(),
}));

const mockedGetUserSession = getUserSession as jest.Mock;

describe('resolveHelpReply', () => {
  afterEach(() => jest.resetAllMocks());

  it('renders in the real user.locale when a session resolves', async () => {
    mockedGetUserSession.mockResolvedValue({ user: { locale: 'tr' } });
    const reply = await resolveHelpReply('tg1', 'en');
    expect(reply.text).toBe(t('help_text', 'tr'));
    expect(reply.locale).toBe('tr');
  });

  it('falls back to the Telegram language guess when no session exists yet', async () => {
    mockedGetUserSession.mockRejectedValue(new Error('not linked'));
    const reply = await resolveHelpReply('tg1', 'de');
    expect(reply.text).toBe(t('help_text', 'de'));
    expect(reply.locale).toBe('de');
  });
});
