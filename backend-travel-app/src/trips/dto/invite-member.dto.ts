import { IsEmail, IsEnum, IsNotEmpty, IsOptional } from 'class-validator';

export enum TripMemberRole {
  EDITOR = 'EDITOR',
  VIEWER = 'VIEWER',
}

export class InviteMemberDto {
  @IsEmail({}, { message: 'Email không hợp lệ.' })
  @IsNotEmpty({ message: 'Email không được để trống.' })
  email: string;

  @IsOptional()
  @IsEnum(TripMemberRole, { message: 'Vai trò phải là EDITOR hoặc VIEWER.' })
  role?: TripMemberRole;
}
