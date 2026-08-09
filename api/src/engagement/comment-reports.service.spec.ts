import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommentReportsService } from './comment-reports.service';

function makeService() {
  const prisma = {
    comment: { findUnique: jest.fn().mockResolvedValue({ id: 'comment-1' }) },
    commentReport: { create: jest.fn().mockResolvedValue({ id: 'report-1' }) },
  } as unknown as PrismaService;
  return { service: new CommentReportsService(prisma), prisma };
}

describe('CommentReportsService.report', () => {
  it('persists a report with the reason', async () => {
    const { service, prisma } = makeService();

    const result = await service.report('comment-1', 'user-reporter', 'spam');

    expect(prisma.commentReport.create).toHaveBeenCalledWith({
      data: {
        commentId: 'comment-1',
        reporterId: 'user-reporter',
        reason: 'spam',
      },
      select: { id: true },
    });
    expect(result).toEqual({ id: 'report-1' });
  });

  it('allows an omitted reason', async () => {
    const { service, prisma } = makeService();

    await service.report('comment-1', 'user-reporter', undefined);

    expect(prisma.commentReport.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ reason: undefined }),
      }),
    );
  });

  it('throws NotFoundException for a comment that does not exist', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(
      service.report('missing', 'user-reporter', undefined),
    ).rejects.toThrow(NotFoundException);
  });
});
