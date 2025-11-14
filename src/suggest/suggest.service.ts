import { Injectable } from '@nestjs/common';
import { CreateSuggestDto } from './dto/create-suggest.dto';
import { UpdateSuggestDto } from './dto/update-suggest.dto';
import { PrismaService } from '../../prisma/prisma.service';
import { expandLocationKeys, isNationwide } from '../common/untils/normalize';

@Injectable()
export class SuggestService {
  constructor(private prisma: PrismaService) {}

  create(createSuggestDto: CreateSuggestDto) {
    return 'This action adds a new suggest';
  }

  // findAll() {
  //   return `This action returns all suggest`;
  // }

  // findOne(id: number) {
  //   return `This action returns a #${id} suggest`;
  // }

  update(id: number, updateSuggestDto: UpdateSuggestDto) {
    return `This action updates a #${id} suggest`;
  }

  remove(id: number) {
    return `This action removes a #${id} suggest`;
  }

  async hint(q: string, limit = 5, loc?: string) {
    const qTrim = q?.trim();
    if (!qTrim) return { jobs: [], companies: [] };

    const qLike = `%${qTrim}%`;
    const byLoc = !!(loc && !isNationwide(loc));
    const locKeys = byLoc ? expandLocationKeys(loc) : [];

    const [jobs, companies] = await Promise.all([
      // Job titles by q (case-insensitive contains)
      this.prisma.job.findMany({
        where: { nameJob: { contains: qTrim, mode: 'insensitive' } },
        select: { id: true, nameJob: true },
        take: limit,
      }),

      // Company names by q (+ optional location filter using normalized key)
      byLoc && locKeys.length
        ? this.prisma.$queryRaw<Array<{ id: number; name: string }>>`
          SELECT c.id, c.name
          FROM "Companies" c
          WHERE unaccent(lower(c."name")) ILIKE unaccent(lower(${qLike}))
            AND (
            -- Normalize JSON city/address and compare to any key in locKeys
            regexp_replace(unaccent(lower(coalesce(c.location->>'city',''))), '[^a-z0-9]+', '', 'g') = ANY (${locKeys})
             OR regexp_replace(unaccent(lower(coalesce(c.location->>'address',''))), '[^a-z0-9]+', '', 'g') = ANY (${locKeys})
            )
          ORDER BY c."name" ASC
            LIMIT ${limit}
        `
        : this.prisma.company.findMany({
            where: { name: { contains: qTrim, mode: 'insensitive' } },
            select: { id: true, name: true },
            take: limit,
          }),
    ]);

    return {
      jobs: (jobs || [])
        .filter((j) => j.nameJob)
        .map((j) => ({ id: j.id, title: j.nameJob! })),
      companies: (companies || [])
        .filter((c) => c.name)
        .map((c) => ({ id: c.id, name: c.name! })),
    };
  }
}
