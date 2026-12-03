import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateTripDto {
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề chuyến đi không được để trống.' })
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsDateString({}, { message: 'start_date phải có định dạng ngày hợp lệ (YYYY-MM-DD).' })
  @IsNotEmpty({ message: 'Ngày bắt đầu không được để trống.' })
  start_date: string;

  @IsDateString({}, { message: 'end_date phải có định dạng ngày hợp lệ (YYYY-MM-DD).' })
  @IsNotEmpty({ message: 'Ngày kết thúc không được để trống.' })
  end_date: string;

  @IsOptional()
  @IsNumber()
  estimated_budget?: number;

  @IsOptional()
  @IsString()
  travel_style?: string;

  @IsOptional()
  @IsString()
  privacy?: string;
}
