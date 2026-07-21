import { IsString } from 'class-validator';

// Manager-only direct add — the practical "invite" mechanism for
// invite-only communities (no separate invite-token system this phase).
export class AddMemberDto {
  @IsString()
  userId!: string;
}
