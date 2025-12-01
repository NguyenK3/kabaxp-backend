import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UsePipes,
} from '@nestjs/common';
import { HomeService } from './home.service';
import { CreateHomeDto } from './dto/create-home.dto';
import { UpdateHomeDto } from './dto/update-home.dto';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { HomeCategoriesSchema, HomeTagsSchema } from '../shared/zod';

@Controller('home')
export class HomeController {
  constructor(private readonly homeService: HomeService) {}

  @Get('categories')
  @UsePipes(new ZodValidationPipe(HomeCategoriesSchema))
  async categories() {
    return this.homeService.getPopularCategories();
  }

  @Get('stats')
  async stats() {
    return this.homeService.getHeroStats();
  }
  // ✅ NEW: tags gợi ý hero
  @Get('tags')
  @UsePipes(new ZodValidationPipe(HomeTagsSchema))
  async tags() {
    return this.homeService.getHeroTags();
  }
}
