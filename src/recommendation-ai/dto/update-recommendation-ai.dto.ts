import { PartialType } from '@nestjs/swagger';
import { CreateRecommendationAiDto } from './create-recommendation-ai.dto';

export class UpdateRecommendationAiDto extends PartialType(CreateRecommendationAiDto) {}
