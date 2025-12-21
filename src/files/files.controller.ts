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
import { CurrentUserId } from '../common/current-user.decorator';
import { StatusParamsSchema } from '../shared/zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

@UseGuards(JwtAccessGuard)
@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  /**
   * Upload CV lên Vercel Blob
   * Form-data key: file
   */
  @Post('apply-file')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const ok = [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ];
        cb(null, ok.includes(file.mimetype));
      },
    }),
  )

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
