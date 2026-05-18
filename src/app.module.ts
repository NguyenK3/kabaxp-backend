import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { JobsModule } from './jobs/jobs.module';
import { PrismaService } from '../prisma/prisma.service';
import { SuggestModule } from './suggest/suggest.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { MailModule } from './mail/mail.module';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from './config/env';
import { ApplicationsModule } from './applications/applications.module';
import { FilesModule } from './files/files.module';
import { RolesModule } from './roles/roles.module';
import { CompanyModule } from './company/company.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { PlanModule } from './plan/plan.module';
import { InterviewModule } from './interview/interview.module';
import { QuestionsModule } from './questions/questions.module';
import { QuestionBanksModule } from './question-banks/question-banks.module';
import { RubricsModule } from './rubrics/rubrics.module';
import { RecommendationAiModule } from './recommendation-ai/recommendation-ai.module';
import { HomeModule } from './home/home.module';
import { AppCacheModule } from './cache/cache.module';
import { AiCvModule } from './ai-cv/ai-cv.module';
import { ScheduleModule } from '@nestjs/schedule';

@Module({
  imports: [
    ConfigModule,
    JobsModule,
    SuggestModule,
    UsersModule,
    AuthModule,
    MailModule,
    HttpModule,
    ThrottlerModule.forRoot([{
      ttl: Number(process.env.THROTTLE_TTL ?? 60000),
      limit: Number(process.env.THROTTLE_LIMIT ?? 100),
    }]),
    ApplicationsModule,
    FilesModule,
    RolesModule,
    CompanyModule,
    SubscriptionsModule,
    PlanModule,
    InterviewModule,
    QuestionsModule,
    QuestionBanksModule,
    RubricsModule,
    RecommendationAiModule,
    HomeModule,
    AppCacheModule,
    AiCvModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    PrismaService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule { }
