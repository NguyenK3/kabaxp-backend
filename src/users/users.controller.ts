import {
  Controller,
  Get,
  // Post,
  // Body,
  // Patch,
  // Param,
  // Delete,
  UseGuards,
  Query,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { CurrentUserId } from '../common/current-user.decorator';
import { adminDashboardQuerySchema } from '../shared/zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { TAdminDashboardQuery } from './schema/user.schema';
import { JwtAccessGuard } from '../auth/guards/jwt.guard';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('ai-admin-dashboard')
  // @UseGuards(RolesGuard)
  @UseGuards(JwtAccessGuard)
  // @Roles('admin') // TODO: tùy hệ thống role của bạn
  async getDashboard(
    @CurrentUserId() _adminId: number,
    @Query(new ZodValidationPipe(adminDashboardQuerySchema))
    query: TAdminDashboardQuery,
  ) {
    // ZodValidationPipe đã parse và validate query thành đúng shape
    return this.usersService.getDashboard(query);
  }
}
