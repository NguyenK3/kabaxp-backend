import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAccessGuard } from '../auth/guards/jwt.guard';
import { CurrentUser } from '../common/decorators/current-user';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PatchJobAlertsSchema } from '../shared/zod';
import * as userSchema from './schema/user.schema';

@Controller('me/job-alerts')
@UseGuards(JwtAccessGuard)
export class MeJobAlertsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: { id: number }) {
    const u = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { jobAlertsEnabled: true },
    });

    const enabled =
      typeof u?.jobAlertsEnabled === 'boolean' ? u.jobAlertsEnabled : true;

    return { enabled };
  }

  @Patch()
  async patch(
    @CurrentUser() user: { id: number },
    @Body(new ZodValidationPipe(PatchJobAlertsSchema))
    body: userSchema.PatchJobAlertsInput,
  ) {
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { jobAlertsEnabled: body.enabled },
      select: { jobAlertsEnabled: true },
    });

    const enabled =
      typeof updated.jobAlertsEnabled === 'boolean'
        ? updated.jobAlertsEnabled
        : body.enabled;

    return { enabled };
  }
}
