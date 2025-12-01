import { Injectable } from '@nestjs/common';
import { CreateHomeDto } from './dto/create-home.dto';
import { UpdateHomeDto } from './dto/update-home.dto';
import {
  HomeCategoriesRes,
  HomeStatsRes,
  HomeTagsRes,
} from './schema/home.schema';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class HomeService {
  constructor(private prisma: PrismaService) {}
  async getPopularCategories(): Promise<HomeCategoriesRes> {
    const [topDomains, topMajors] = await Promise.all([
      this.prisma.job.groupBy({
        by: ['domain'],
        where: { deletedDate: null, domain: { not: null } },
        _count: { domain: true },
        orderBy: { _count: { domain: 'desc' } },
        take: 6,
      }),
      this.prisma.job.groupBy({
        by: ['major'],
        where: { deletedDate: null, major: { not: null } },
        _count: { major: true },
        orderBy: { _count: { major: 'desc' } },
        take: 6,
      }),
    ]);

    // type guard để loại null và TS hiểu là string
    const isString = (v: string | null): v is string => v !== null;

    const categories = [
      ...topDomains.map((d) => d.domain).filter(isString),
      ...topMajors.map((m) => m.major).filter(isString),
    ]
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .slice(0, 6);

    return { categories };
  }

  async getHeroStats(): Promise<HomeStatsRes> {
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    // Việc đang tuyển = JobPost còn hạn (validUntil null hoặc >= now)
    // và thuộc company/job chưa bị xoá mềm
    const jobsTotal = await this.prisma.jobPost.count({
      where: {
        OR: [{ validUntil: null }, { validUntil: { gte: now } }],
        company: { deletedDate: null },
        jobDescription: { job: { deletedDate: null } },
      },
    });

    // Việc mới hôm nay = JobPost postedDate >= startOfToday, vẫn còn hạn
    const jobsToday = await this.prisma.jobPost.count({
      where: {
        postedDate: { gte: startOfToday },
        OR: [{ validUntil: null }, { validUntil: { gte: now } }],
        company: { deletedDate: null },
        jobDescription: { job: { deletedDate: null } },
      },
    });

    return { jobsTotal, jobsToday };
  }

  async getHeroTags(): Promise<HomeTagsRes> {
    // Lấy top tag theo nameJob (đúng schema Jobs hiện tại)
    const topTitles = await this.prisma.job.groupBy({
      by: ['nameJob'],
      where: { deletedDate: null, nameJob: { not: null } },
      _count: { nameJob: true },
      orderBy: { _count: { nameJob: 'desc' } },
      take: 8,
    });

    // type guard để loại null
    const isString = (v: string | null): v is string => v !== null;

    const tags = topTitles.map((t) => t.nameJob).filter(isString);

    return { tags };
  }
}
