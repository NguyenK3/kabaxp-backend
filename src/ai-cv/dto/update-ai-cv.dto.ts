import { PartialType } from '@nestjs/swagger';
import { CreateAiCvDto } from './create-ai-cv.dto';

export class UpdateAiCvDto extends PartialType(CreateAiCvDto) {}
