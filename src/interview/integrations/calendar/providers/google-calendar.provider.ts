// src/calendar/providers/google-calendar.provider.ts
import { Injectable, Logger } from '@nestjs/common';
import { google, calendar_v3, Auth } from 'googleapis';

export interface GoogleCreateArgs {
  title: string;
  start: Date;
  end: Date;
  timezone: string;
  attendees: Array<{ email: string; name?: string }>;
  createMeet?: boolean;
  /** Tuỳ chọn: ghi đè calendarId, mặc định 'primary' hoặc env GOOGLE_CALENDAR_ID */
  calendarId?: string;
}
export interface GoogleCreateResult {
  eventId?: string;
  meetingLink?: string;
}

type GAuthClient =
  | Auth.OAuth2Client
  | Auth.JWT
  | Auth.Compute
  | Auth.UserRefreshClient
  | Auth.BaseExternalAccountClient;

@Injectable()
export class GoogleCalendarProvider {
  private readonly log = new Logger(GoogleCalendarProvider.name);
  private authClient?: GAuthClient;

  /** Lấy client tuỳ theo cấu hình: OAuth2 (refresh_token) hoặc SA + DWD */
  // google-calendar.provider.ts (bổ sung trong getAuth)
  // google-calendar.provider.ts
  // ...
  private async getAuth(): Promise<GAuthClient> {
    if (this.authClient) return this.authClient;

    // 1) Ưu tiên OAuth2 nếu có refresh token (giống cách bạn test ở Playground)
    if (process.env.GOOGLE_REFRESH_TOKEN) {
      const oauth = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_REDIRECT_URI,
      );
      console.log(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_REDIRECT_URI,
      );
      oauth.setCredentials({
        refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
      });

      try {
        await oauth.getAccessToken(); // kiểm tra sớm token, báo lỗi rõ ràng nếu invalid_grant
        this.authClient = oauth;
        this.log.log('GoogleCalendarProvider auth: OAuth2 (refresh_token)');
        return oauth;
      } catch (e) {
        this.log.error(
          'OAuth2 refresh_token invalid. Xem lại ClientID/Secret/Redirect URI hoặc lấy token mới.',
        );
        throw e;
      }
    }

    // 2) Không có OAuth2 → dùng Service Account + DWD
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      const subject = process.env.GOOGLE_IMPERSONATE_SUBJECT;
      if (!subject) {
        // Bắt buộc subject để mạo danh một user có calendar
        throw new Error(
          'Service Account yêu cầu GOOGLE_IMPERSONATE_SUBJECT (DWD).',
        );
      }
      const ga = new google.auth.GoogleAuth({
        scopes: ['https://www.googleapis.com/auth/calendar'],
        clientOptions: { subject },
      });
      const sa = (await ga.getClient()) as GAuthClient;
      this.authClient = sa;
      this.log.log(
        `GoogleCalendarProvider auth: ServiceAccount (impersonate ${subject})`,
      );
      return sa;
    }

    throw new Error(
      'Google Calendar auth chưa cấu hình (không có refresh token hoặc SA key).',
    );
  }

  private calendar(auth: GAuthClient): calendar_v3.Calendar {
    return google.calendar({ version: 'v3', auth });
  }

  /** Tạo event + (tuỳ chọn) Meet link */
  async createEvent(args: GoogleCreateArgs): Promise<GoogleCreateResult> {
    const auth = await this.getAuth();
    console.log('Create Event', auth);
    const calendarId =
      args.calendarId || process.env.GOOGLE_CALENDAR_ID || 'primary';

    // Lọc trùng & bỏ attendee rỗng
    const attendees: calendar_v3.Schema$EventAttendee[] = (args.attendees ?? [])
      .filter((a) => Boolean(a?.email))
      .map((a) => ({ email: a.email, displayName: a.name }))
      .filter((v, i, arr) => arr.findIndex((x) => x.email === v.email) === i);

    const req: calendar_v3.Params$Resource$Events$Insert = {
      calendarId,
      conferenceDataVersion: args.createMeet ? 1 : undefined,
      requestBody: {
        summary: args.title,
        start: { dateTime: args.start.toISOString(), timeZone: args.timezone },
        end: { dateTime: args.end.toISOString(), timeZone: args.timezone },
        attendees,
        conferenceData: args.createMeet
          ? {
              createRequest: {
                requestId: `iv-${Date.now()}-${Math.random()
                  .toString(36)
                  .slice(2, 8)}`,
              },
            }
          : undefined,
      },
    };

    const { data: ev } = await this.calendar(auth).events.insert(req);

    const meetingLink =
      ev.hangoutLink ||
      ev.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')
        ?.uri;

    return {
      eventId: ev.id ?? undefined,
      meetingLink: meetingLink ?? undefined,
    };
  }
}
