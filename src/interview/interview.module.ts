import { Module } from '@nestjs/common';
import { InterviewService } from './interview.service';
import { InterviewController } from './interview.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { CalendarService } from './integrations/calendar/calendar.service';
import { NotificationService } from './interviews/integrations/notifications/notification.service';
import { InterviewQueue } from './interviews/queue/interview.queue';
import { InterviewKitService } from './interviews/kit/interview-kit.service';
import { GoogleCalendarProvider } from './integrations/calendar/providers/google-calendar.provider';
import { MicrosoftCalendarProvider } from './integrations/calendar/providers/microsoft-calendar.provider';

@Module({
  controllers: [InterviewController],
  providers: [
    InterviewService,
    PrismaService,
    InterviewKitService,
    CalendarService,
    GoogleCalendarProvider,
    MicrosoftCalendarProvider,
    NotificationService,
    InterviewQueue,
  ],
  exports: [InterviewService],
})
export class InterviewModule {}
