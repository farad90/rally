import { IsString, MinLength } from 'class-validator';

export class RequestDeletionDto {
  @IsString()
  @MinLength(1)
  confirmationText!: string;
}
