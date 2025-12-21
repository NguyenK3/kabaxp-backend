import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { put, list } from '@vercel/blob';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { Readable } from 'node:stream';

@Injectable()
export class FilesService {
  private readonly CV_PREFIX = 'cv/';
  private readonly logger = new Logger(FilesService.name);

  /**
   * Sanitize filename để tránh path traversal và ký tự lạ.
   * - giữ lại a-zA-Z0-9 . _ -
   * - thay các ký tự khác thành _
   */
  private sanitizeFilename(input: string): string {
    const base = input.split('/').pop()?.split('\\').pop() || input;
    const trimmed = base.trim();
    if (!trimmed) throw new BadRequestException('Invalid filename');

    const safe = trimmed.replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!safe) throw new BadRequestException('Invalid filename');

    return safe;
  }

  /**
   * Upload CV lên Vercel Blob
   * - access: 'public' để có URL public (dễ tải/stream)
   * - addRandomSuffix: false để pathname ổn định: cv/<filename>
   *
   * Lưu ý: Nếu bạn muốn chống trùng tên tốt hơn, có thể:
   * - addRandomSuffix: true, và lưu blob.url/blob.pathname vào DB
   */
  async uploadCvToBlob(file: Express.Multer.File) {
    const safeName = this.sanitizeFilename(file.originalname);
    const pathname = `${this.CV_PREFIX}${safeName}`;

    const blob = await put(pathname, file.buffer, {
      access: 'public',
      contentType: file.mimetype,
      addRandomSuffix: true,
    });
    this.logger.log(
      `[uploadCvToBlob] uploaded: originalname=${file.originalname} safeName=${safeName} blob.pathname=${blob.pathname}`,
    );

    // blob.downloadUrl dùng để "always force download" theo docs :contentReference[oaicite:2]{index=2}
    return {
      url: blob.url,
      downloadUrl: blob.downloadUrl,
      pathname: blob.pathname,
      contentType: file.mimetype,
      size: file.size,
      filename: safeName,
    };
  }

  /**
   * Stream CV từ Blob theo filename (không DB)
   * - Tìm blob bằng list(prefix=cv/) rồi match pathname chính xác
   * - fetch(blob.url) và trả về Readable stream
   *
   * Nếu số lượng file lớn, bạn nên lưu mapping filename -> blob.url/blob.pathname trong DB
   * để tránh list mỗi lần tải.
   */
  async streamCvFromBlob(filename: string): Promise<{
    stream: Readable;
    contentType?: string;
    resolvedFilename: string;
  }> {
    // Decode nếu client gửi tên file có encode
    const decoded = decodeURIComponent(filename);
    const safeName = this.sanitizeFilename(decoded);

    // Đây là pathname chính xác bạn cần match
    const targetPathname = `${this.CV_PREFIX}${safeName}`; // CV_PREFIX = 'cv/'

    // Lọc theo prefix đúng bằng pathname (để khỏi list cả folder)
    const result = await list({ prefix: targetPathname, limit: 10 });

    if (!result.blobs?.length) {
      this.logger.warn(
        `[streamCvFromBlob] list empty: filename=${filename} targetPathname=${targetPathname}`,
      );
      throw new NotFoundException({
        message: 'File not found',
        targetPathname,
      });
    }

    // 1) ưu tiên match exact
    // 2) nếu không có (do addRandomSuffix), fallback lấy blob đầu tiên theo prefix
    const found =
      result.blobs.find((b) => b.pathname === targetPathname) ??
      result.blobs[0];

    this.logger.warn(
      `[streamCvFromBlob] resolved by prefix: targetPathname=${targetPathname} found.pathname=${found.pathname}`,
    );
    const res = await fetch(found.url);
    if (!res.ok) throw new BadRequestException('Failed to fetch file');
    if (!res.body) throw new BadRequestException('Empty response body');

    const contentType = res.headers.get('content-type') || undefined;

    const webStream = res.body as unknown as WebReadableStream<Uint8Array>;
    const nodeStream = Readable.fromWeb(webStream);
    this.logger.log(
      `[streamCvFromBlob] found.url=${found.url} found.pathname=${found.pathname}`,
    );
    return { stream: nodeStream, contentType, resolvedFilename: safeName };
  }
}
