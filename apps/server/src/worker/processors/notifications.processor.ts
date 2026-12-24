import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { NotificationsFacade } from '../../modules/operations/notifications/index.js';
import { QUEUES } from '#platform/queue/queues.js';

/** Sends the emails and Telegram messages that are saved and due, under the name in `SCHEDULES`. */
@Processor('notifications', QUEUES.notifications)
export class NotificationsProcessor extends WorkerHost {
  constructor(private readonly notifications: NotificationsFacade) {
    super();
  }

  async process({ name }: Pick<Job, 'name'>): Promise<void> {
    if (name === 'send-due-messages') await this.notifications.sendDue();
    else throw new Error(`Unknown notification job ${name}.`);
  }
}
