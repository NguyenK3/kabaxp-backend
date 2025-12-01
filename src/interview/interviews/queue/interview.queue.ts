import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { Queue, Worker, QueueEvents, JobsOptions } from 'bullmq';
import IORedis, { RedisOptions } from 'ioredis';
import type { Interview as InterviewModel } from '../../../../generated/prisma/client';
import { NotificationService } from '../integrations/notifications/notification.service';

type ReminderJob = {
  interviewId: number;
  type: 'BEFORE_START' | 'FEEDBACK_DUE';
};

@Injectable()
export class InterviewQueue implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InterviewQueue.name);

  private connection!: IORedis;
  private queue?: Queue<ReminderJob>;
  private worker?: Worker<ReminderJob>;
  private events?: QueueEvents;
  private enabled = false;

  constructor(private readonly notify: NotificationService) {}

  async onModuleInit(): Promise<void> {
    if (process.env.QUEUE_DISABLED === 'true') {
      this.logger.warn('InterviewQueue disabled via QUEUE_DISABLED=true');
      return;
    }

    const redisUrl = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';
    const redisOpts: RedisOptions = {
      // Yêu cầu của BullMQ
      maxRetriesPerRequest: null,
      // Hữu ích cho dev/Docker
      retryStrategy: (times) => Math.min(times * 500, 10_000),
      connectTimeout: 10_000,
    };

    this.connection = new IORedis(redisUrl, redisOpts);

    this.connection.on('error', (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error('Redis error: ' + msg);
    });

    try {
      // Kiểm tra kết nối trước khi khởi tạo queue/worker
      const pong: string = await this.connection.ping();
      if (pong !== 'PONG') {
        throw new Error('Ping failed: ' + String(pong));
      }

      const prefix = process.env.BULLMQ_PREFIX ?? 'bull';

      this.queue = new Queue<ReminderJob>('interview-reminders', {
        connection: this.connection,
        prefix,
      });

      this.worker = new Worker<ReminderJob>(
        'interview-reminders',
        async (job) => {
          try {
            if (job.data.type === 'BEFORE_START') {
              await this.notify.beforeStart(job.data.interviewId);
            }
            if (job.data.type === 'FEEDBACK_DUE') {
              await this.notify.feedbackDue(job.data.interviewId);
            }
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            this.logger.error('Reminder job failed: ' + msg);
          }
        },
        { connection: this.connection, prefix },
      );

      this.events = new QueueEvents('interview-reminders', {
        connection: this.connection,
        prefix,
      });

      this.enabled = true;
      this.logger.log('InterviewQueue initialized');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error('Failed to initialize InterviewQueue: ' + msg);
      // Không throw: cho phép app vẫn chạy nếu thiếu Redis ở dev
      this.enabled = false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      this.worker?.close(),
      this.events?.close(),
      this.queue?.close(),
      this.connection?.quit(),
    ]);
  }

  async enqueueBeforeStartReminder(iv: InterviewModel): Promise<void> {
    if (!this.enabled || !this.queue || !iv.scheduledStart) return;
    const delayMs = Math.max(
      0,
      new Date(iv.scheduledStart).getTime() - Date.now() - 15 * 60 * 1000,
    );
    const opts: JobsOptions = {
      delay: delayMs,
      removeOnComplete: true,
      removeOnFail: true,
    };
    await this.queue.add(
      'reminder',
      { interviewId: iv.id, type: 'BEFORE_START' },
      opts,
    );
  }

  async enqueueFeedbackDueReminder(iv: InterviewModel): Promise<void> {
    if (!this.enabled || !this.queue || !iv.scheduledEnd) return;
    const delayMs = Math.max(
      0,
      new Date(iv.scheduledEnd).getTime() - Date.now() + 12 * 60 * 60 * 1000,
    );
    const opts: JobsOptions = {
      delay: delayMs,
      removeOnComplete: true,
      removeOnFail: true,
    };
    await this.queue.add(
      'reminder',
      { interviewId: iv.id, type: 'FEEDBACK_DUE' },
      opts,
    );
  }
}
