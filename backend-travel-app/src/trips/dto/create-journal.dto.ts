import { IsArray, IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

/**
 * DTO để tạo một journal entry (nhật ký) cho trip_item.
 */
export class CreateJournalDto {
  /** Nội dung văn bản của nhật ký */
  @IsString()
  @IsNotEmpty()
  content: string;

  /** Danh sách URL media đính kèm (ảnh, video) — tuỳ chọn */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  mediaUrls?: string[];

  /** Mục 2.2: Đồng thời đăng làm Đánh giá công khai cho địa điểm này */
  @IsOptional()
  @IsBoolean()
  publishAsReview?: boolean;

  @IsOptional()
  @IsNumber()
  rating?: number;

  @IsOptional()
  @IsString()
  placeName?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}
