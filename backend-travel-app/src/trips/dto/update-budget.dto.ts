import { IsNotEmpty, IsNumber, Min } from 'class-validator';

export class UpdateBudgetDto {
  @IsNumber({}, { message: 'Ngân sách phải là số.' })
  @Min(0, { message: 'Ngân sách không được âm.' })
  @IsNotEmpty({ message: 'Ngân sách không được để trống.' })
  estimated_budget: number;
}
