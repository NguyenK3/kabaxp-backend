import { Body, Controller, Post } from '@nestjs/common';
import { AiCvService } from './ai-cv.service';
import { AiCvDesignBrief } from './schema/ai-cv.schema';
import { aiCvDesignBriefSchema } from '../shared/zod';

@Controller('ai-cv')
export class AiCvController {
  constructor(private readonly aiCvService: AiCvService) {}

  @Post('design-template')
  async designTemplate(@Body() bodyRaw: unknown) {
    const body: AiCvDesignBrief = aiCvDesignBriefSchema.parse(bodyRaw);
    return await this.aiCvService.generateDesign(body);
  }

  @Post('fill-content')
  async fillContent(@Body('description') description: string) {
    // có thể thêm validate string.length > 10 nếu muốn
    return this.aiCvService.generateContent(description);
  }
}
