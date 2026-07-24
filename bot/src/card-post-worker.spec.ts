import { processCardJob } from './card-post-worker';
import { bot } from './bot';

jest.mock('./bot', () => ({
  bot: { api: { sendPhoto: jest.fn() } },
}));
jest.mock('./config', () => ({
  config: { miniAppUrl: 'https://example-tunnel.trycloudflare.com' },
}));

const mockedSendPhoto = bot.api.sendPhoto as jest.Mock;

function makeFakePage(opts: { hasCard?: boolean } = {}) {
  const screenshotBuffer = Buffer.from('fake-png-bytes');
  const cardElement = { screenshot: jest.fn().mockResolvedValue(screenshotBuffer) };
  const page = {
    goto: jest.fn().mockResolvedValue(undefined),
    waitForFunction: jest.fn().mockResolvedValue(undefined),
    $: jest.fn().mockResolvedValue(opts.hasCard === false ? null : cardElement),
    close: jest.fn().mockResolvedValue(undefined),
  };
  return { page, cardElement, screenshotBuffer };
}

function makeFakeBrowser(page: unknown) {
  return { newPage: jest.fn().mockResolvedValue(page) } as unknown as import('puppeteer').Browser;
}

const job = {
  activityId: 'EVT-ABC1',
  groupId: '-100123',
  groupLanguage: 'de',
  captionText: '🏆 A defeated B\nEVT-ABC1',
};

describe('processCardJob', () => {
  afterEach(() => jest.clearAllMocks());

  it('navigates to the card-render route, waits for the ready flag, and sends the screenshot with the caption together', async () => {
    const { page, cardElement, screenshotBuffer } = makeFakePage();
    const browser = makeFakeBrowser(page);

    await processCardJob(job, browser);

    expect(page.goto).toHaveBeenCalledWith(
      'https://example-tunnel.trycloudflare.com/card-render/EVT-ABC1?locale=de',
      expect.objectContaining({ waitUntil: 'networkidle0' }),
    );
    expect(page.waitForFunction).toHaveBeenCalledWith(
      'window.__RALLY_CARD_READY__ === true',
      expect.anything(),
    );
    expect(cardElement.screenshot).toHaveBeenCalledWith({ type: 'png' });
    expect(mockedSendPhoto).toHaveBeenCalledTimes(1);
    const [chatId, photo, opts] = mockedSendPhoto.mock.calls[0] as [
      string,
      unknown,
      { caption: string },
    ];
    expect(chatId).toBe('-100123');
    expect(photo).toBeDefined();
    // Both delivered in ONE call — no separate caption-only step exists to race.
    expect(opts.caption).toBe(job.captionText);
    void screenshotBuffer;
  });

  it('always closes the page, even when sendPhoto throws', async () => {
    const { page } = makeFakePage();
    mockedSendPhoto.mockRejectedValueOnce(new Error('telegram down'));
    const browser = makeFakeBrowser(page);

    await expect(processCardJob(job, browser)).rejects.toThrow('telegram down');
    expect(page.close).toHaveBeenCalled();
  });

  it('throws (fails the job) when the render route produces no card element', async () => {
    const { page } = makeFakePage({ hasCard: false });
    const browser = makeFakeBrowser(page);

    await expect(processCardJob(job, browser)).rejects.toThrow(/no card element/);
    expect(mockedSendPhoto).not.toHaveBeenCalled();
  });
});
