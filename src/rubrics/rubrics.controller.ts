import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { RubricsService } from './rubrics.service';
import {
  CreateRubricTemplateDto,
  Id,
  UpdateRubricTemplateDto,
} from '../shared/zod';

@Controller('rubrics')
export class RubricsController {
  constructor(private readonly rubricsService: RubricsService) {}

  @Post()
  create(@Body() raw: unknown) {
    const dto = CreateRubricTemplateDto.parse(raw);
    return this.rubricsService.create(dto);
  }

  @Patch(':id')
  update(@Param('id') idRaw: string, @Body() raw: unknown) {
    const id = Id.parse(idRaw);
    const dto = UpdateRubricTemplateDto.parse(raw);
    return this.rubricsService.update(id, dto);
  }

  @Get(':id')
  get(@Param('id') idRaw: string) {
    const id = Id.parse(idRaw);
    return this.rubricsService.get(id);
  }
}
