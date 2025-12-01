import { Injectable } from '@nestjs/common';
import { GoogleCalendarProvider } from './providers/google-calendar.provider';
import { MicrosoftCalendarProvider } from './providers/microsoft-calendar.provider';
import {
  Interview,
  MeetingProvider,
} from '../../../../generated/prisma/client';

type CreateEventArgs = {
  interview: Interview;
  provider:
    | keyof typeof MeetingProvider
    | 'GOOGLE_MEET'
    | 'TEAMS'
    | 'ZOOM'
    | 'OTHER';
  start: Date;
  end: Date;
};

@Injectable()
export class CalendarService {
  constructor(
    private google: GoogleCalendarProvider,
    private msft: MicrosoftCalendarProvider,
  ) {}

  async createEventForInterview(
    args: CreateEventArgs,
  ): Promise<{ eventId?: string; meetingLink?: string }> {
    const attendees = this.collectAttendees(args.interview.id);
    const title = this.buildTitle(args.interview);

    switch (args.provider) {
      case 'GOOGLE_MEET':
        return await this.google.createEvent({
          title,
          start: args.start,
          end: args.end,
          timezone: args.interview.timezone ?? 'UTC',
          attendees,
          createMeet: true,
        });
      case 'TEAMS':
        return this.msft.createEvent({
          title,
          start: args.start,
          end: args.end,
          timezone: args.interview.timezone ?? 'UTC',
          attendees,
          createOnlineMeeting: true,
        });
      default:
        return { eventId: undefined, meetingLink: undefined };
    }
  }

  // Hợp nhất free/busy (tuỳ chọn mở rộng)
  findCommonSlots(
    _emails: string[],
    _rangeStart: Date,
    _rangeEnd: Date,
    _durationMin: number,
  ) {
    // TODO: call providers
    return [];
  }

  private collectAttendees(
    _interviewId: number,
  ): { email: string; name?: string }[] {
    // TODO: PRISMA: join panel + candidate emails
    return [];
  }
  private buildTitle(iv: Interview) {
    return `Interview – ${iv.stageType} (Application #${iv.applicationId})`;
  }
}
