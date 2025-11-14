import { Module } from '@nestjs/common';
import { ApplicationsService } from './applications.service';
import { ApplicationsController } from './applications.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { HttpModule, HttpService } from '@nestjs/axios';
import { TokenService } from '../auth/token.service';
import { FilesService } from '../files/files.service';
import { InterviewService } from '../interview/interview.service';
import { CalendarService } from '../interview/integrations/calendar/calendar.service';
import { InterviewQueue } from '../interview/interviews/queue/interview.queue';
import { InterviewKitService } from '../interview/interviews/kit/interview-kit.service';
import { GoogleCalendarProvider } from '../interview/integrations/calendar/providers/google-calendar.provider';
import { MicrosoftCalendarProvider } from '../interview/integrations/calendar/providers/microsoft-calendar.provider';
import { NotificationService } from '../interview/interviews/integrations/notifications/notification.service';

@Module({
  imports: [HttpModule],
  controllers: [ApplicationsController],
  providers: [
    ApplicationsService,
    PrismaService,
    TokenService,
    FilesService,
    InterviewService,
    CalendarService,
    InterviewQueue,
    InterviewKitService,
    GoogleCalendarProvider,
    MicrosoftCalendarProvider,
    NotificationService,
  ],
})
export class ApplicationsModule {}
