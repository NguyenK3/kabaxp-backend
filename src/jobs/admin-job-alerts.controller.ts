import { Controller, Post } from '@nestjs/common';
import { JobAlertsCronService } from './job-alerts-cron.service';

@Controller('admin/job-alerts')
export class AdminJobAlertsController {
  constructor(private readonly jobAlerts: JobAlertsCronService) {}

  /**
   * DEV ONLY
   * POST /admin/job-alerts/run
   */
  @Post('run')
  async runNow() {
    const data = await this.jobAlerts.runOnce();
    return { ok: true, data };
  }
}
