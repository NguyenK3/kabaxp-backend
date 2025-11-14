import { Module } from '@nestjs/common';
import { FilesService } from './files.service';
import { FilesController } from './files.controller';
import { TokenService } from '../auth/token.service';

@Module({
  controllers: [FilesController],
  providers: [FilesService, TokenService],
})
export class FilesModule {}
