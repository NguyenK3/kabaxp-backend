import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
} from '@nestjs/common';
import { QuestionBanksService } from './question-banks.service';
import {
  BankAttachQuestionsDto,
  CreateQuestionBankDto,
  Id,
} from '../shared/zod';
import { CurrentUserId } from '../common/current-user.decorator';
import { JwtAccessGuard } from '../auth/guards/jwt.guard';
@UseGuards(JwtAccessGuard)
@Controller('question-banks')
export class QuestionBanksController {
  constructor(private readonly questionBanksService: QuestionBanksService) {}

  @Post()
  create(@Body() raw: unknown, @CurrentUserId() userId: number) {
    const dto = CreateQuestionBankDto.parse(raw);
    userId = Id.parse(userId);
    return this.questionBanksService.create(dto, userId);
  }

  @Get()
  findByTitle(
    @Query('title') title?: string,
    @CurrentUserId() userId?: number,
  ) {
    if (!title) {
      return [];
    }
    return this.questionBanksService.searchByTitle(title, userId!);
  }

  // @Get(':id')
  // get(@Param('id') idRaw: string, @CurrentUserId() userId: number) {
  //   const id = Id.parse(idRaw);
  //   const createdById = userId ? Id.parse(userId) : undefined;
  //   return this.questionBanksService.get(id, createdById);
  // }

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
