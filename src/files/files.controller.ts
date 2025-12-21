import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  StreamableFile,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { FilesService } from './files.service';
import { JwtAccessGuard } from '../auth/guards/jwt.guard';
import { lookup as mimeLookup } from 'mime-types';

@UseGuards(JwtAccessGuard)
@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  /**
   * Upload CV lên Vercel Blob
   * Form-data key: file
   */
  @Post('cv')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        // Cảnh báo: upload qua Function có thể dính limit payload của Vercel (~4.5MB).
        // Nếu bạn cần upload lớn, nên dùng "client uploads" thay vì đi qua API này.
        fileSize: 10 * 1024 * 1024, // 10MB (tuỳ bạn chỉnh)
      },
    }),
  )
  async uploadCv(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Missing file');

    // Bạn có thể validate thêm mimetype tại đây (pdf, docx...)
    // Ví dụ: chỉ cho pdf
    // if (file.mimetype !== 'application/pdf') throw new BadRequestException('Only PDF is allowed');

    return await this.filesService.uploadCvToBlob(file);
  }

  /**
   * Stream CV từ Vercel Blob
   * mode=download: ép tải file (attachment)
   * mode=inline: cố gắng hiển thị nếu MIME hỗ trợ inline
   */
  @Get('cv/:filename')
  async getCv(
    @Param('filename') filename: string,
    @Query('mode') mode: 'inline' | 'download' = 'download',
  ): Promise<StreamableFile> {
    const { stream, contentType, resolvedFilename } =
      await this.filesService.streamCvFromBlob(filename);

    // Content-Type fallback
    const type =
      contentType ||
      (mimeLookup(resolvedFilename) as string) ||
      'application/octet-stream';

    const disp = mode === 'inline' ? 'inline' : 'attachment';

    return new StreamableFile(stream, {
      type,
      disposition: `${disp}; filename="${resolvedFilename}"`,
    });
  }
}
