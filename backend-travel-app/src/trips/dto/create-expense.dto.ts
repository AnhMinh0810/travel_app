import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

/**
 * Các danh mục chi tiêu trong một chuyến đi.
 */
export enum ExpenseCategory {
  FOOD = 'FOOD',
  TRANSPORT = 'TRANSPORT',
  TICKET = 'TICKET',
  ACCOMMODATION = 'ACCOMMODATION',
  OTHER = 'OTHER',
}

/**
 * DTO để tạo một khoản chi tiêu mới.
 */
export class CreateExpenseDto {
  /** Tên / mô tả ngắn của khoản chi tiêu */
  @IsString()
  @IsNotEmpty()
  title: string;

  /** Số tiền chi tiêu (không âm) */
  @IsNumber()
  @Min(0)
  amount: number;

  /** Danh mục chi tiêu */
  @IsEnum(ExpenseCategory)
  category: ExpenseCategory;

  /** ID của trip_item / địa điểm liên quan (tuỳ chọn) */
  @IsOptional()
  @IsString()
  trip_item_id?: string;

  /** Người chi trả (Mục 2.4) */
  @IsOptional()
  @IsString()
  paid_by?: string;
}
