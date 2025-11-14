import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Header,
  Res,
  StreamableFile,
  UseGuards,
  Query,
} from '@nestjs/common';
import { FilesService } from './files.service';
import { CreateFileDto } from './dto/create-file.dto';
import { UpdateFileDto } from './dto/update-file.dto';
import { JwtAccessGuard } from '../auth/guards/jwt.guard';
import { lookup as mimeLookup } from 'mime-types';

@UseGuards(JwtAccessGuard)
@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  // @Post()
  // create(@Body() createFileDto: CreateFileDto) {
  //   return this.filesService.create(createFileDto);
  // }
  //
  // @Get()
  // findAll() {
  //   return this.filesService.findAll();
  // }
  //
  // @Get(':id')
  // findOne(@Param('id') id: string) {
  //   return this.filesService.findOne(+id);
  // }
  //
  // @Patch(':id')
  // update(@Param('id') id: string, @Body() updateFileDto: UpdateFileDto) {
  //   return this.filesService.update(+id, updateFileDto);
  // }
  //
  // @Delete(':id')
  // remove(@Param('id') id: string) {
  //   return this.filesService.remove(+id);
  // }
  // @Get('cv/:filename')
  // getCv(@Param('filename') filename: string): StreamableFile {
  //   const stream = this.filesService.streamCv(filename); // NodeJS.Readable
  //   return new StreamableFile(stream, {
  //     type: 'application/octet-stream',
  //     disposition: `attachment; filename="${filename}"`,
  //   });
  // }

  @Get('cv/:filename')
  getCv(
    @Param('filename') filename: string,
    @Query('mode') mode: 'inline' | 'download' = 'download',
  ): StreamableFile {
    const stream = this.filesService.streamCv(filename);
    const type = (mimeLookup(filename) as string) || 'application/octet-stream';
    const disp = mode === 'inline' ? 'inline' : 'attachment';
    return new StreamableFile(stream, {
      type,
      disposition: `${disp}; filename="${filename}"`,
    });
  }
}
