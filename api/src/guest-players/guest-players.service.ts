import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GuestPlayer, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { normalizePhone } from '../common/phone';
import type { EntryInput } from '../competitions/seeding.service';

export interface GuestRef {
  guestPlayerId?: string;
  name?: string;
  nameEn?: string;
  phone?: string;
}

export type EntryWithGuests = EntryInput & { guests?: GuestRef[] };

export interface GuestPlayerDto {
  id: string;
  name: string;
  nameEn: string | null;
  phone: string | null;
  avatarUrl: string | null;
  createdAt: Date;
}

/** Separator of an auto-composed entry name ("Ali + Sara"). */
const NAME_JOINER = ' + ';

function toDto(g: GuestPlayer): GuestPlayerDto {
  return {
    id: g.id,
    name: g.name,
    nameEn: g.nameEn,
    phone: g.phone,
    avatarUrl: g.avatarUrl,
    createdAt: g.createdAt,
  };
}

function parsePhone(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  const phone = normalizePhone(raw);
  if (!phone) {
    throw new BadRequestException(
      `"${raw}" is not a valid mobile number — use 09… or the international +… form`,
    );
  }
  return phone;
}

function parseName(raw: string): string {
  const name = raw.trim();
  if (!name) throw new BadRequestException('A guest player needs a name');
  return name;
}

/** '' or null clears it; anything else is trimmed. */
function parseNameEn(raw: string | null | undefined): string | null {
  return raw?.trim() || null;
}

function duplicatePhone(): ConflictException {
  return new ConflictException(
    'You already have a guest player with this mobile number',
  );
}

/**
 * Participants who have no account. Everything here is scoped to the owner:
 * one organizer can never read another's guests or their numbers.
 */
@Injectable()
export class GuestPlayersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ownerUserId: string): Promise<GuestPlayerDto[]> {
    const rows = await this.prisma.guestPlayer.findMany({
      where: { ownerUserId },
      orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toDto);
  }

  async create(
    ownerUserId: string,
    input: { name: string; nameEn?: string | null; phone?: string | null },
  ): Promise<GuestPlayerDto> {
    const data = {
      ownerUserId,
      name: parseName(input.name),
      nameEn: parseNameEn(input.nameEn),
      phone: parsePhone(input.phone),
    };
    try {
      return toDto(await this.prisma.guestPlayer.create({ data }));
    } catch (e) {
      if ((e as Prisma.PrismaClientKnownRequestError).code === 'P2002') {
        throw duplicatePhone();
      }
      throw e;
    }
  }

  private async findOwned(ownerUserId: string, id: string) {
    const guest = await this.prisma.guestPlayer.findFirst({
      where: { id, ownerUserId },
    });
    if (!guest) throw new NotFoundException('Guest player not found');
    return guest;
  }

  /** `phone: null` (or '') removes the number; an omitted field is kept. */
  async update(
    ownerUserId: string,
    id: string,
    input: { name?: string; nameEn?: string | null; phone?: string | null },
  ): Promise<GuestPlayerDto> {
    const current = await this.findOwned(ownerUserId, id);
    const data: {
      name?: string;
      nameEn?: string | null;
      phone?: string | null;
    } = {};
    if (input.name !== undefined) data.name = parseName(input.name);
    if (input.nameEn !== undefined) data.nameEn = parseNameEn(input.nameEn);
    if (input.phone !== undefined) data.phone = parsePhone(input.phone);

    let updated: GuestPlayer;
    try {
      updated = await this.prisma.guestPlayer.update({ where: { id }, data });
    } catch (e) {
      if ((e as Prisma.PrismaClientKnownRequestError).code === 'P2002') {
        throw duplicatePhone();
      }
      throw e;
    }
    if (updated.name !== current.name) {
      await this.renameInEntries(id, current.name, updated.name);
    }
    return toDto(updated);
  }

  /** `null` removes the photo. */
  async setAvatar(
    ownerUserId: string,
    id: string,
    avatarUrl: string | null,
  ): Promise<GuestPlayerDto> {
    await this.findOwned(ownerUserId, id);
    return toDto(
      await this.prisma.guestPlayer.update({
        where: { id },
        data: { avatarUrl },
      }),
    );
  }

  /** Entry.name is a snapshot — a corrected typo has to reach the draws. */
  private async renameInEntries(
    guestId: string,
    oldName: string,
    newName: string,
  ) {
    const entries = await this.prisma.entry.findMany({
      where: { guestPlayerIds: { array_contains: [guestId] } },
      select: { id: true, name: true },
    });
    for (const entry of entries) {
      if (!entry.name) continue;
      const name = entry.name
        .split(NAME_JOINER)
        .map((part) => (part === oldName ? newName : part))
        .join(NAME_JOINER);
      if (name === entry.name) continue; // organizer-chosen team name
      await this.prisma.entry.update({
        where: { id: entry.id },
        data: { name },
      });
    }
  }

  async remove(ownerUserId: string, id: string): Promise<{ ok: true }> {
    await this.findOwned(ownerUserId, id);
    const used = await this.prisma.entry.count({
      where: { guestPlayerIds: { array_contains: [id] } },
    });
    if (used > 0) {
      throw new ConflictException(
        'This guest player is part of a competition and cannot be deleted — you can still remove their number',
      );
    }
    await this.prisma.guestPlayer.delete({ where: { id } });
    return { ok: true };
  }

  /**
   * Turns the `guests` of each competition entry into `guestPlayerIds`,
   * creating (or reusing, matched by number) the organizer's guest records,
   * and fills in a display name. Everything is validated before anything is
   * written. Entries without guests pass through untouched.
   */
  async resolveEntries(
    ownerUserId: string,
    entries: EntryWithGuests[],
  ): Promise<EntryInput[]> {
    if (!entries.some((e) => e.guests?.length)) {
      return entries.map((e) => this.strip(e));
    }

    const savedIds = entries.flatMap((e) =>
      (e.guests ?? []).flatMap((g) => g.guestPlayerId ?? []),
    );
    const saved = new Map(
      (
        await this.prisma.guestPlayer.findMany({
          where: { ownerUserId, id: { in: savedIds } },
        })
      ).map((g) => [g.id, g]),
    );

    const seenGuests = new Set<string>();
    const seenPhones = new Set<string>();
    for (const entry of entries) {
      const guests = entry.guests ?? [];
      if (!guests.length) continue;
      const size = entry.memberUserIds.length + guests.length;
      const expected = { player: 1, pair: 2, team: null }[entry.type];
      if (expected !== null && size !== expected) {
        throw new BadRequestException(
          `A '${entry.type}' entry needs exactly ${expected} player(s), got ${size}`,
        );
      }
      for (const ref of guests) {
        let phone: string | null;
        if (ref.guestPlayerId) {
          const guest = saved.get(ref.guestPlayerId);
          if (!guest) throw new NotFoundException('Guest player not found');
          if (seenGuests.has(guest.id)) {
            throw new BadRequestException(`${guest.name} is listed twice`);
          }
          seenGuests.add(guest.id);
          phone = guest.phone;
        } else {
          parseName(ref.name ?? '');
          phone = parsePhone(ref.phone);
        }
        if (phone) {
          if (seenPhones.has(phone)) {
            throw new BadRequestException(`${phone} is listed twice`);
          }
          seenPhones.add(phone);
        }
      }
    }

    const memberIds = entries.flatMap((e) =>
      e.guests?.length && !e.name ? e.memberUserIds : [],
    );
    const memberNames = new Map(
      memberIds.length
        ? (
            await this.prisma.user.findMany({
              where: { id: { in: memberIds } },
              select: { id: true, name: true },
            })
          ).map((u) => [u.id, u.name])
        : [],
    );

    const resolved: EntryInput[] = [];
    for (const entry of entries) {
      if (!entry.guests?.length) {
        resolved.push(this.strip(entry));
        continue;
      }
      const guests: GuestPlayer[] = [];
      for (const ref of entry.guests) {
        guests.push(
          ref.guestPlayerId
            ? saved.get(ref.guestPlayerId)!
            : await this.findOrCreate(ownerUserId, ref),
        );
      }
      const names = [
        ...entry.memberUserIds.flatMap((id) => memberNames.get(id) ?? []),
        ...guests.map((g) => g.name),
      ];
      resolved.push({
        ...this.strip(entry),
        guestPlayerIds: guests.map((g) => g.id),
        name: entry.name || names.join(NAME_JOINER),
      });
    }
    return resolved;
  }

  /** The same number added again is the same person — reuse the record. */
  private async findOrCreate(ownerUserId: string, ref: GuestRef) {
    const phone = parsePhone(ref.phone);
    if (phone) {
      const existing = await this.prisma.guestPlayer.findFirst({
        where: { ownerUserId, phone },
      });
      if (existing) {
        const nameEn = parseNameEn(ref.nameEn);
        // Keep what the organizer already typed; only fill a gap.
        return nameEn && !existing.nameEn
          ? this.prisma.guestPlayer.update({
              where: { id: existing.id },
              data: { nameEn },
            })
          : existing;
      }
    }
    const nameEn = parseNameEn(ref.nameEn);
    return this.prisma.guestPlayer.create({
      data: {
        ownerUserId,
        name: parseName(ref.name ?? ''),
        ...(nameEn ? { nameEn } : {}),
        phone,
      },
    });
  }

  private strip(entry: EntryWithGuests): EntryInput {
    return {
      type: entry.type,
      memberUserIds: entry.memberUserIds,
      name: entry.name,
      rating: entry.rating,
      seed: entry.seed,
      qualifying: entry.qualifying,
      group: entry.group,
    };
  }
}
