import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type MatchRefType = 'fixture' | 'activity';

/**
 * Rally UX/Product PRD Phase 4 (Player Traits) — extracted verbatim out of
 * ReviewsService's two former private eligibility methods
 * (`assertEligibleForFixture`/`assertEligibleForActivity`), zero behavior
 * change (see reviews.service.spec.ts's own regression coverage). Both
 * Reviews and Player Traits need byte-identical "did these two users
 * genuinely play each other in a CONFIRMED match" semantics — this is the
 * one shared place that answers it, not two divergent copies.
 *
 * A real, CONFIRMED Fixture-backed result (any competition format): userA
 * and userB must have played on OPPOSITE sides (this is about post-match
 * opponent reputation, not rating your own doubles/team partner). A
 * confirmed Friendly Match matchResult Activity (§8.2): identified by
 * carrying winnerUserId/loserUserId directly (a Fixture-backed matchResult
 * carries winnerEntryId/loserEntryId instead, see
 * ActivityService.buildCardData's own branch for the same distinction).
 */
export async function assertPlayedEachOther(
  prisma: PrismaService,
  userA: string,
  userB: string,
  matchRef: string,
  matchRefType: MatchRefType,
): Promise<void> {
  if (matchRefType === 'fixture') {
    const fixture = await prisma.fixture.findUnique({
      where: { id: matchRef },
      include: { entryA: true, entryB: true, result: true },
    });
    if (!fixture) throw new NotFoundException('Match not found');
    if (!fixture.result?.confirmedByUserId) {
      throw new ForbiddenException('This match has no confirmed result yet');
    }
    const aIds = (fixture.entryA?.memberUserIds as string[] | undefined) ?? [];
    const bIds = (fixture.entryB?.memberUserIds as string[] | undefined) ?? [];
    const playedEachOther =
      (aIds.includes(userA) && bIds.includes(userB)) ||
      (bIds.includes(userA) && aIds.includes(userB));
    if (!playedEachOther) {
      throw new ForbiddenException(
        'You did not play against this user in this match',
      );
    }
    return;
  }

  const activity = await prisma.activity.findUnique({
    where: { id: matchRef },
  });
  if (!activity || activity.deletedAt || activity.type !== 'matchResult') {
    throw new NotFoundException('Match not found');
  }
  const payload = activity.payload as Record<string, unknown>;
  const winnerUserId = payload.winnerUserId as string | undefined;
  const loserUserId = payload.loserUserId as string | undefined;
  if (!winnerUserId || !loserUserId) {
    throw new ForbiddenException(
      'This match is not a confirmed Friendly Match result',
    );
  }
  // Doubles extension — a friendly matchResult's winnerPartnerUserId/
  // loserPartnerUserId (undefined for singles) belong on the SAME side as
  // winnerUserId/loserUserId respectively. Side-based, same shape as the
  // Fixture branch's aIds/bIds check above — this is what stops a doubles
  // player from "reviewing" their own partner as if they were an opponent.
  const winnerSide = [
    winnerUserId,
    payload.winnerPartnerUserId as string | undefined,
  ].filter((v): v is string => Boolean(v));
  const loserSide = [
    loserUserId,
    payload.loserPartnerUserId as string | undefined,
  ].filter((v): v is string => Boolean(v));
  const playedEachOther =
    (winnerSide.includes(userA) && loserSide.includes(userB)) ||
    (loserSide.includes(userA) && winnerSide.includes(userB));
  if (!playedEachOther) {
    throw new ForbiddenException(
      'You did not play against this user in this match',
    );
  }
}
