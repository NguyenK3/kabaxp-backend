import { Inject, Injectable, Logger } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';
import type { Env } from '../config/env.js';

// Import option types chuyên biệt để TS hiểu đúng các field
import SMTPTransport from 'nodemailer/lib/smtp-transport';
import JSONTransport from 'nodemailer/lib/json-transport';
import StreamTransport from 'nodemailer/lib/stream-transport';

type Driver = 'smtp' | 'console' | 'json';

@Injectable()
export class MailService {
  private transporter!: Transporter<unknown>;
  private readonly log = new Logger(MailService.name);
  private readonly driver: Driver;
  private readonly strict: boolean;
  private readonly debug: boolean;

  constructor(@Inject('ENV') private readonly env: Env) {
    this.driver = (process.env.MAIL_DRIVER as Driver) || 'smtp';
    this.strict = process.env.MAIL_STRICT === 'true';
    this.debug = process.env.MAIL_DEBUG === 'true';

    // Driver không mạng -> không còn TLS/SSL gì cả
    if (this.driver === 'console') {
      const options: StreamTransport.Options = {
        streamTransport: true,
        newline: 'unix',
      };
      this.transporter =
        nodemailer.createTransport<StreamTransport.SentMessageInfo>(options);
      this.log.warn('Mail driver: console (no real emails will be sent)');
      return;
    }
    if (this.driver === 'json') {
      const options: JSONTransport.Options = {
        jsonTransport: true,
      };
      this.transporter =
        nodemailer.createTransport<JSONTransport.SentMessageInfo>(options);
      this.log.warn('Mail driver: json (no real emails will be sent)');
      return;
    }

    // SMTP thật (default)
    // Ép IPv4 khi host là localhost để tránh ::1
    const resolvedHost =
      this.env.SMTP_HOST === 'localhost' ? '127.0.0.1' : this.env.SMTP_HOST;

    // Guard: các cổng plaintext phổ biến -> phải secure=false
    const plaintextPorts = new Set([25, 1025, 587]);
    let secure = this.env.SMTP_SECURE;
    if (plaintextPorts.has(this.env.SMTP_PORT) && secure === true) {
      this.log.warn(
        `Overriding SMTP_SECURE=true -> false for port ${this.env.SMTP_PORT} (plaintext/STARTTLS).`,
      );
      secure = false;
    }

    const options: SMTPTransport.Options = {
      host: resolvedHost,
      port: this.env.SMTP_PORT,
      secure, // 1025/587 => false; 465 => true
      auth: this.env.SMTP_USER
        ? { user: this.env.SMTP_USER, pass: this.env.SMTP_PASS ?? '' }
        : undefined,
      connectionTimeout: 2_000,
      greetingTimeout: 2_000,
      socketTimeout: 5_000,
      ...(this.debug ? { logger: true, debug: true } : {}),
      // TUYỆT ĐỐI không đặt requireTLS hoặc tls.* khi dùng Mailpit 1025
    };

    this.log.log(
      `SMTP init -> host=${options.host} port=${options.port} secure=${options.secure} driver=${this.driver}`,
    );

    this.transporter =
      nodemailer.createTransport<SMTPTransport.SentMessageInfo>(options);
  }

  /**
   * Gửi email. Dev (MAIL_STRICT=false) -> không throw khi lỗi SMTP.
   * Prod (MAIL_STRICT=true) -> throw để fail-fast.
   */
  async send(to: string, subject: string, html: string): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.env.MAIL_FROM,
        to,
        subject,
        html,
      });
      if (this.driver !== 'smtp') {
        this.log.log(
          `Mail (driver=${this.driver}) -> ${to} | subject="${subject}"`,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.log.error(`Email send failed: ${msg}`);
      if (this.strict) {
        throw err instanceof Error ? err : new Error(String(err));
      }
      // Dev: không làm gãy flow auth
    }
  }
}
