import { Inject, Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { Env } from '../config/env.js';

@Injectable()
export class MailService {
  private transporter;
  constructor(@Inject('ENV') private env: Env) {
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } : undefined,
    });
  }
  async send(to: string, subject: string, html: string) {
    await this.transporter.sendMail({ from: this.env.MAIL_FROM, to, subject, html });
  }
}
