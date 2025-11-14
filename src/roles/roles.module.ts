import { Module } from '@nestjs/common';
import { RolesService } from './roles.service';
import { RolesController } from './roles.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { HttpModule } from '@nestjs/axios';
import { TokenService } from '../auth/token.service';

@Module({
  imports: [HttpModule],
  controllers: [RolesController],
  providers: [RolesService, PrismaService, TokenService],
})
export class RolesModule {}
