import { processNotificationJob } from './notification-worker';
import { bot } from './bot';

jest.mock('./bot', () => ({
  bot: { api: { sendMessage: jest.fn() } },
}));

const mockedSendMessage = bot.api.sendMessage as jest.Mock;

describe('processNotificationJob', () => {
  afterEach(() => jest.resetAllMocks());

  it('renders a known templateKey in the recipient locale and sends it', async () => {
    await processNotificationJob({
      telegramUserId: 'tg-1',
      templateKey: 'notif_challenge_received',
      params: {},
      locale: 'de',
    });
    expect(mockedSendMessage).toHaveBeenCalledWith(
      'tg-1',
      expect.stringContaining('Forderung'),
    );
  });

  it('falls back to a generic message for an unrecognized templateKey', async () => {
    await processNotificationJob({
      telegramUserId: 'tg-1',
      templateKey: 'notif_some_future_key',
      params: {},
      locale: 'en',
    });
    expect(mockedSendMessage).toHaveBeenCalledWith(
      'tg-1',
      expect.stringContaining('open the app'),
    );
  });
});
