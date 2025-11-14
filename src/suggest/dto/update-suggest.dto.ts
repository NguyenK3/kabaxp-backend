import { PartialType } from '@nestjs/mapped-types';
import { CreateSuggestDto } from './create-suggest.dto';

export class UpdateSuggestDto extends PartialType(CreateSuggestDto) {}
