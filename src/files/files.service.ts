import { BadRequestException, Injectable } from '@nestjs/common';
import { CreateFileDto } from './dto/create-file.dto';
import { UpdateFileDto } from './dto/update-file.dto';
import { createReadStream, statSync } from 'fs';
import { join, normalize, sep, basename as pathBasename } from 'path';

@Injectable()
export class FilesService {
  // create(createFileDto: CreateFileDto) {
  //   return 'This action adds a new file';
  // }
  //
  // findAll() {
  //   return `This action returns all files`;
  // }
  //
  // findOne(id: number) {
  //   return `This action returns a #${id} file`;
  // }
  //
  // update(id: number, updateFileDto: UpdateFileDto) {
  //   return `This action updates a #${id} file`;
  // }
  //
  // remove(id: number) {
  //   return `This action removes a #${id} file`;
  // }
  // private readonly base = join(process.cwd(), 'uploads', 'cv');
  private readonly base =
    process.env.CV_UPLOAD_DIR || join(process.cwd(), 'uploads', 'cv');
  // streamCv(filename: string) {
  //   const full = join(this.base, filename);
  //   try {
  //     const stat = statSync(full);
  //     if (!stat.isFile()) throw new Error('Not a file');
  //   } catch {
  //     throw new BadRequestException('File not found');
  //   }
  //   return createReadStream(full);
  // }
  streamCv(filename: string) {
    // Chỉ cho phép tên file (không slash)
    const safe = pathBasename(filename);
    const full = normalize(join(this.base, safe));

    // Chặn path traversal ra khỏi base
    const baseNorm = normalize(this.base + sep);
    if (!full.startsWith(baseNorm)) {
      throw new BadRequestException('Invalid filename');
    }

    try {
      const stat = statSync(full);
      if (!stat.isFile()) throw new Error('Not a file');
    } catch {
      throw new BadRequestException('File not found');
    }
    return createReadStream(full);
  }
}
