import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service.js';
import { ConfigModule } from '../config/env.js';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
