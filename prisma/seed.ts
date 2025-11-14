// prisma/seed.ts — ESLint-friendly seed for Plan
import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient();

// helper cho JSON field (đúng kiểu Prisma.InputJsonValue)
const j = (v: unknown): Prisma.InputJsonValue => v as Prisma.InputJsonValue;

type PlanSeed = Pick<
  Prisma.PlanCreateInput,
  | 'code'
  | 'name'
  | 'planType'
  | 'priceCents'
  | 'currency'
  | 'durationDays'
  | 'jobPostQuota'
  | 'features'
  | 'isActive'
>;

const plans: ReadonlyArray<PlanSeed> = [
  {
    code: 'BASIC_30',
    name: 'Doanh nghiệp cơ bản (30 ngày)',
    planType: 'one_time',
    priceCents: 1_990_000,
    currency: 'VND',
    durationDays: 30,
    jobPostQuota: 10,
    features: j({ highlight: false, pinDays: 0 }),
    isActive: true,
  },
  {
    code: 'PRO_90',
    name: 'Doanh nghiệp Pro (90 ngày)',
    planType: 'recurring',
    priceCents: 4_990_000,
    currency: 'VND',
    durationDays: 90,
    jobPostQuota: 50,
    features: j({ highlight: true, pinDays: 7 }),
    isActive: true,
  },
];

async function main(): Promise<void> {
  for (const p of plans) {
    await prisma.plan.upsert({
      where: { code: p.code },
      create: p,
      update: {
        name: p.name,
        planType: p.planType,
        priceCents: p.priceCents,
        currency: p.currency,
        durationDays: p.durationDays,
        jobPostQuota: p.jobPostQuota,
        features: p.features,
        isActive: p.isActive,
      },
    });
  }
  console.log('✔ Seeded plans:', plans.map((p) => p.code).join(', '));
}

main()
  .catch((e: unknown) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(() => {
    // tránh no-misused-promises: không truyền async vào finally
    void prisma.$disconnect();
  });
