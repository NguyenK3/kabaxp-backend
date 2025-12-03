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

  // @Post()
  // create(@Body() createUserDto: CreateUserDto) {
  //   return this.usersService.create(createUserDto);
  // }
  //
  // @Get()
  // findAll() {
  //   return this.usersService.findAll();
  // }
  //
  // @Get(':id')
  // findOne(@Param('id') id: string) {
  //   return this.usersService.findOne(+id);
  // }
  //
  // @Patch(':id')
  // update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
  //   return this.usersService.update(+id, updateUserDto);
  // }
  //
  // @Delete(':id')
  // remove(@Param('id') id: string) {
  //   return this.usersService.remove(+id);
  // }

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
