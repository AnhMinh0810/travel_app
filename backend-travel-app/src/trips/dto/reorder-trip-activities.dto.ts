import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ReorderTripActivityItemDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsOptional()
  @IsString()
  itemId?: string;

  @IsInt()
  @Min(0)
  order_index: number;
}

export class ReorderTripActivitiesDto {
  @IsArray({ message: 'Danh sách activities phải là một mảng.' })
  @ArrayMinSize(1, { message: 'Cần ít nhất 1 phần tử để cập nhật thứ tự.' })
  @ValidateNested({ each: true })
  @Type(() => ReorderTripActivityItemDto)
  activities: ReorderTripActivityItemDto[];
}
