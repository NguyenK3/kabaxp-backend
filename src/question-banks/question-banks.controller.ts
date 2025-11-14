import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { QuestionBanksService } from './question-banks.service';
import {
  BankAttachQuestionsDto,
  CreateQuestionBankDto,
  Id,
} from '../shared/zod';

@Controller('question-banks')
export class QuestionBanksController {
  constructor(private readonly questionBanksService: QuestionBanksService) {}

  @Post()
  create(@Body() raw: unknown) {
    const dto = CreateQuestionBankDto.parse(raw);
    return this.questionBanksService.create(dto);
  }

  @Get(':id')
  get(@Param('id') idRaw: string) {
    const id = Id.parse(idRaw);
    return this.questionBanksService.get(id);
  }

  @Post(':id/questions')
  attach(@Param('id') idRaw: string, @Body() raw: unknown) {
    const id = Id.parse(idRaw);
    const dto = BankAttachQuestionsDto.parse(raw);
    return this.questionBanksService.attachQuestions(id, dto.items);
  }
}
