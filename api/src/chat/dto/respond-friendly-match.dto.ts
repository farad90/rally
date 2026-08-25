import { IsOptional, IsString } from 'class-validator';

// Only meaningful on accept, when the proposal's own `format` is
// 'doubles' — service-layer validated (MessagesService.respondToFriendlyMatch),
// since that depends on the stored proposal, not this request body alone.
export class RespondFriendlyMatchDto {
  @IsOptional()
  @IsString()
  partnerUserId?: string;
}
