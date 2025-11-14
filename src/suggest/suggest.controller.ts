import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UsePipes,
} from '@nestjs/common';
import { SuggestService } from './suggest.service';
import { CreateSuggestDto } from './dto/create-suggest.dto';
import { UpdateSuggestDto } from './dto/update-suggest.dto';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SuggestQuery } from './schema/suggest.schema';
import { SuggestQuerySchema } from '../shared/zod';

@Controller('suggest')
export class SuggestController {
  constructor(private readonly suggestService: SuggestService) {}

  @Post()
  create(@Body() createSuggestDto: CreateSuggestDto) {
    return this.suggestService.create(createSuggestDto);
  }

  // @Get()
  // findAll() {
  //   return this.suggestService.findAll();
  // }

  // @Get(':id')
  // findOne(@Param('id') id: string) {
  //   return this.suggestService.findOne(+id);
  // }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateSuggestDto: UpdateSuggestDto) {
    return this.suggestService.update(+id, updateSuggestDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.suggestService.remove(+id);
  }

  @Get('hint')
  @UsePipes(new ZodValidationPipe(SuggestQuerySchema))
  async hint(
    @Query(new ZodValidationPipe(SuggestQuerySchema)) query: SuggestQuery,
  ) {
    const { q, limit, loc } = query;
    return this.suggestService.hint(q, limit ?? 5, loc);
  }
}
