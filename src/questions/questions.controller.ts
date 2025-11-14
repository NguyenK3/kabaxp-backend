import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { QuestionsService } from './questions.service';
import { CreateQuestionDto, Id, UpdateQuestionDto } from '../shared/zod';

@Controller('questions')
export class QuestionsController {
  constructor(private readonly questionsService: QuestionsService) {}

  @Post()
  create(@Body() raw: unknown) {
    const dto = CreateQuestionDto.parse(raw);
    return this.questionsService.create(dto);
  }

  @Get()
  list(@Query('q') q?: string) {
    return this.questionsService.list({ q: q?.trim() || undefined });
  }

  @Patch(':id')
  update(@Param('id') idRaw: string, @Body() raw: unknown) {
    const id = Id.parse(idRaw);
    const dto = UpdateQuestionDto.parse(raw);
    return this.questionsService.update(id, dto);
  }
}
