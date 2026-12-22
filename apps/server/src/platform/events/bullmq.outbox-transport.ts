import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { type OutboxMessage, OutboxTransport } from '@nestjs/outbox';
import type { Queue } from 'bullmq';
import type { EventJob } from './event-job.schema.js';

/** The relay's last step: a message is "published" once Redis holds its job. */
@Injectable()
export class BullmqOutboxTransport extends OutboxTransport {
  constructor(@InjectQueue('events') private readonly queue: Queue<EventJob>) {
    super();
  }

  async publish({ id, topic, payload, headers, createdAt }: OutboxMessage): Promise<void> {
    await this.queue.add(
      topic,
      {
        id,
        type: topic,
        occurredAt: new Date(createdAt).toISOString(),
        payload,
        ...(headers.requestId !== undefined && { requestId: headers.requestId }),
      },
      { jobId: id },
    );
  }
}
