import { Module } from '@nestjs/common';
import { AiCvService } from './ai-cv.service';
import { AiCvController } from './ai-cv.controller';
import { OpenRouterClient } from '../common-ai/openrouter.client';

@Module({
  controllers: [AiCvController],
  providers: [AiCvService, OpenRouterClient],
})
export class AiCvModule {}
