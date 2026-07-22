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
      expect.anything(),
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
      expect.anything(),
    );
  });

  it('attaches an Accept/Decline keyboard for notif_challenge_received when a challengeId is present', async () => {
    await processNotificationJob({
      telegramUserId: 'tg-1',
      templateKey: 'notif_challenge_received',
      params: { challengeId: 'c1' },
      locale: 'en',
    });
    const [, , opts] = mockedSendMessage.mock.calls[0];
    expect(opts.reply_markup.inline_keyboard[0]).toEqual([
      { text: '✅', callback_data: 'chal:accept:c1' },
      { text: '❌', callback_data: 'chal:decline:c1' },
    ]);
  });

  it('sends no keyboard for an informational-only templateKey', async () => {
    await processNotificationJob({
      telegramUserId: 'tg-1',
      templateKey: 'notif_match_result_confirmed',
      params: {},
      locale: 'en',
    });
    const [, , opts] = mockedSendMessage.mock.calls[0];
    expect(opts.reply_markup).toBeUndefined();
  });
});
