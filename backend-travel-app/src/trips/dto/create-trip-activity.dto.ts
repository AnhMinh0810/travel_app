import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CustomDestinationDto {
  @IsString()
  @IsNotEmpty({ message: 'Tên địa điểm không được để trống.' })
  name: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsNumber({}, { message: 'Vĩ độ latitude phải là số hợp lệ.' })
  latitude: number;

  @IsNumber({}, { message: 'Kinh độ longitude phải là số hợp lệ.' })
  longitude: number;

  @IsOptional()
  @IsString()
  category?: string;
}

export class CreateTripActivityDto {
  @IsOptional()
  @IsUUID('4', { message: 'destination_id phải là UUID hợp lệ.' })
  destination_id?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CustomDestinationDto)
  custom_destination?: CustomDestinationDto;

  @IsOptional()
  @IsString()
  start_time?: string; // HH:MM hoặc HH:MM:SS

  @IsOptional()
  @IsInt()
  @Min(0)
  order_index?: number;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsNumber({}, { message: 'Chi phí phải là số hợp lệ.' })
  cost?: number;
}
