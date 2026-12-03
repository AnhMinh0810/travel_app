// ============================================================================
// itinerary-algorithm.dto.ts
// DTO (Data Transfer Object) cho endpoint POST /itinerary/generate
// ============================================================================

import { IsArray, IsInt, IsNumber, IsOptional, IsString, Max, Min, ValidateNested, ArrayMinSize } from 'class-validator';
import { Type } from 'class-transformer';

export class DestinationDto {
  @IsString()
  id: string = '';

  @IsString()
  name: string = '';

  @IsNumber()
  lat: number = 0;

  @IsNumber()
  lng: number = 0;

  @IsInt()
  @Min(10)
  @Max(480)
  estimatedDurationMinutes: number = 60;

  @IsString()
  openTime: string = '08:00';

  @IsString()
  closeTime: string = '21:00';

  @IsNumber()
  @Min(0)
  cost: number = 0;
}

export class StartLocationDto {
  @IsNumber()
  lat: number = 0;

  @IsNumber()
  lng: number = 0;

  @IsOptional()
  @IsString()
  name?: string;
}

export class DayConfigDto {
  @IsOptional()
  @IsString()
  dayStartTime?: string;

  @IsOptional()
  @IsString()
  dayEndTime?: string;

  @IsOptional()
  @IsString()
  lunchBreakStart?: string;

  @IsOptional()
  @IsString()
  lunchBreakEnd?: string;

  @IsOptional()
  @IsString()
  dinnerBreakStart?: string;

  @IsOptional()
  @IsString()
  dinnerBreakEnd?: string;
}

export class GenerateItineraryDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => DestinationDto)
  destinations: DestinationDto[] = [];

  @IsInt()
  @Min(1)
  @Max(30)
  numberOfDays: number = 1;

  @ValidateNested()
  @Type(() => StartLocationDto)
  startLocation: StartLocationDto = new StartLocationDto();

  @IsOptional()
  @ValidateNested()
  @Type(() => DayConfigDto)
  dayConfig?: DayConfigDto;

  @IsOptional()
  @IsNumber()
  @Min(5)
  @Max(120)
  averageSpeedKmh?: number;
}
