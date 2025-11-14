import { Injectable } from '@nestjs/common';

export interface MsCreateArgs {
  title: string;
  start: Date;
  end: Date;
  timezone: string;
  attendees: Array<{ email: string; name?: string }>;
  createOnlineMeeting?: boolean;
}
export interface MsCreateResult {
  eventId?: string;
  meetingLink?: string;
}

@Injectable()
export class MicrosoftCalendarProvider {
  // TODO: inject Graph client

  createEvent(args: MsCreateArgs): MsCreateResult {
    // const client = this.graphForUser(...);
    // const event = await client.api('/me/events').post({...});
    // return { eventId: event.id, meetingLink: event?.onlineMeeting?.joinUrl };

    return {
      eventId: 'stub-msft-event',
      meetingLink: 'https://teams.microsoft.com/l/meetup-join/stub',
    }; // STUB
  }
}
