import { Processor } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { NotificationsFacade } from '../../modules/operations/notifications/index.js';
import { WatchedWorkerHost } from '../watched-worker.host.js';
import { QUEUES } from '#platform/queue/queues.js';

/** Sends the emails and Telegram messages that are due and adds reminders, under the names in `SCHEDULES`. */
@Processor('notifications', QUEUES.notifications)
export class NotificationsProcessor extends WatchedWorkerHost {
  constructor(private readonly notifications: NotificationsFacade) {
    super();
  }

  async process({ name }: Pick<Job, 'name'>): Promise<void> {
    if (name === 'send-due-messages') await this.notifications.sendDue();
    else if (name === 'remind-of-late-orders') await this.notifications.remind();
    else throw new Error(`Unknown notification job ${name}.`);
  }
}
