import { processCharterJob } from './charter-post-worker';
import { bot } from './bot';

jest.mock('./bot', () => ({
  bot: { api: { sendDocument: jest.fn(), pinChatMessage: jest.fn() } },
}));
jest.mock('./config', () => ({
  config: { miniAppUrl: 'https://example-tunnel.trycloudflare.com' },
}));

const mockedSendDocument = bot.api.sendDocument as jest.Mock;
const mockedPinChatMessage = bot.api.pinChatMessage as jest.Mock;

function makeFakePage() {
  const pdfBuffer = Buffer.from('fake-pdf-bytes');
  const page = {
    goto: jest.fn().mockResolvedValue(undefined),
    waitForFunction: jest.fn().mockResolvedValue(undefined),
    pdf: jest.fn().mockResolvedValue(pdfBuffer),
    close: jest.fn().mockResolvedValue(undefined),
  };
  return { page, pdfBuffer };
}

function makeFakeBrowser(page: unknown) {
  return { newPage: jest.fn().mockResolvedValue(page) } as unknown as import('puppeteer').Browser;
}

const job = {
  competitionId: 'comp-123',
  groupId: '-100123',
  groupLanguage: 'de',
  captionText: '📋 Riverside Ladder rules are set — read the full charter.',
};

describe('processCharterJob', () => {
  afterEach(() => jest.clearAllMocks());

  it('navigates to the charter-render route, waits for the ready flag, and sends the PDF with the caption together', async () => {
    const { page, pdfBuffer } = makeFakePage();
    const browser = makeFakeBrowser(page);
    mockedSendDocument.mockResolvedValueOnce({ message_id: 42 });

    await processCharterJob(job, browser);

    expect(page.goto).toHaveBeenCalledWith(
      'https://example-tunnel.trycloudflare.com/charter-render/comp-123?locale=de',
      expect.objectContaining({ waitUntil: 'networkidle0' }),
    );
    expect(page.waitForFunction).toHaveBeenCalledWith(
      'window.__RALLY_CARD_READY__ === true',
      expect.anything(),
    );
    expect(page.pdf).toHaveBeenCalledWith(expect.objectContaining({ format: 'a4' }));
    expect(mockedSendDocument).toHaveBeenCalledTimes(1);
    const [chatId, document, opts] = mockedSendDocument.mock.calls[0] as [
      string,
      unknown,
      { caption: string },
    ];
    expect(chatId).toBe('-100123');
    expect(document).toBeDefined();
    expect(opts.caption).toBe(job.captionText);
    void pdfBuffer;
  });

  it('pins the posted document', async () => {
    const { page } = makeFakePage();
    const browser = makeFakeBrowser(page);
    mockedSendDocument.mockResolvedValueOnce({ message_id: 42 });

    await processCharterJob(job, browser);

    expect(mockedPinChatMessage).toHaveBeenCalledWith(
      '-100123',
      42,
      expect.objectContaining({ disable_notification: true }),
    );
  });

  it('does not fail the job when pinning fails (bot may not be a group admin)', async () => {
    const { page } = makeFakePage();
    const browser = makeFakeBrowser(page);
    mockedSendDocument.mockResolvedValueOnce({ message_id: 42 });
    mockedPinChatMessage.mockRejectedValueOnce(new Error('not enough rights'));

    await expect(processCharterJob(job, browser)).resolves.toBeUndefined();
  });

  it('always closes the page, even when sendDocument throws', async () => {
    const { page } = makeFakePage();
    mockedSendDocument.mockRejectedValueOnce(new Error('telegram down'));
    const browser = makeFakeBrowser(page);

    await expect(processCharterJob(job, browser)).rejects.toThrow('telegram down');
    expect(page.close).toHaveBeenCalled();
  });
});
