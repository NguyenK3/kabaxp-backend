import { IsArray, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Transform } from 'class-transformer';

const toArray = (v: unknown) => {
  if (Array.isArray(v)) return v; // ?a=1&a=2
  if (typeof v === 'string')
    return v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean); // ?a=1,2
  return [];
};

export class JobFilterDto {
  @IsOptional()
  @Transform(({ value }) => toArray(value))
  @IsArray()
  industries?: string[]; // lọc theo Company.industryCompany

  @IsOptional()
  @Transform(({ value }) => toArray(value))
  @IsArray()
  workTypes?: string[]; // lọc theo Job.typeJob

  @IsOptional()
  @IsInt()
  @Min(0)
  experienceMinYears?: number; // ứng viên có >= số năm này

  @IsOptional()
  @IsInt()
  @Min(0)
  experienceMaxYears?: number; // ứng viên có <= số năm này

  @IsOptional()
  @IsInt()
  @Min(0)
  salaryMin?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  salaryMax?: number;

  @IsOptional()
  @Transform(({ value }) => toArray(value))
  @IsArray()
  benefits?: string[]; // mảng mã phúc lợi (Benefit.code)

  // phân trang & sắp xếp
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sort?: 'newest' | 'salary_desc' | 'salary_asc' = 'newest';
}
