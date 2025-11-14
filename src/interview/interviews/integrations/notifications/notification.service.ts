import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../../../../../prisma/prisma.service';

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  constructor(private readonly prisma: PrismaService) {}

  async beforeStart(interviewId: number): Promise<void> {
    const iv = await this.prisma.interview.findUnique({
      where: { id: interviewId },
      include: { assignments: true },
    });
    if (!iv) return;
    this.logger.log(
      `[Reminder] Interview #${interviewId} starts at ${iv.scheduledStart?.toISOString()}`,
    );
    // TODO: gửi Slack/email
  }

  async feedbackDue(interviewId: number): Promise<void> {
    const iv = await this.prisma.interview.findUnique({
      where: { id: interviewId },
      include: { assignments: true },
    });
    if (!iv) return;
    this.logger.log(`[Reminder] Feedback due for Interview #${interviewId}`);
    // TODO: gửi Slack/email cho interviewer chưa submit
  }
}
