import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { EventEmitter2, EventEmitterReadinessWatcher } from '@nestjs/event-emitter';
import { type Job, UnrecoverableError } from 'bullmq';
import { CLS_ID, ClsService } from 'nestjs-cls';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import { type IIncidentLog, INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import { eventDefinition } from '#platform/events/event-definitions.js';
import { type EventJob, eventJobSchema } from '#platform/events/event-job.schema.js';
import { QUEUES } from '#platform/queue/queues.js';

/** Hands each event to its `@DomainEventHandler` classes. When one fails, the retry skips those that finished (inbox). */
@Processor('events', QUEUES.events)
export class EventsProcessor extends WorkerHost {
  private readonly logger = new Logger(EventsProcessor.name);

  constructor(
    private readonly emitter: EventEmitter2,
    private readonly handlers: EventEmitterReadinessWatcher,
    private readonly cls: ClsService,
    @Inject(INCIDENT_LOG) private readonly incidents: IIncidentLog,
  ) {
    super();
  }

  async process(job: Job<EventJob>): Promise<void> {
    // The queue starts before the handlers are subscribed; an event emitted earlier would be lost.
    await this.handlers.waitUntilReady();
    const { event, requestId } = this.parse(job.data);
    await this.cls.run(async () => {
      this.cls.set(CLS_ID, requestId);
      await this.emitter.emitAsync(event.type, event);
    });
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<EventJob> | undefined, error: Error): void {
    const event = { eventId: job?.id, eventType: job?.name, attempts: job?.attemptsMade };
    if (job?.finishedOn === undefined) this.logger.warn('An event handler failed and will run again.', event, error);
    else {
      this.logger.error('An event was given up after its last attempt.', event, error);
      // Each lost event is in the log; one kind is told once an hour.
      this.incidents.report({
        source: 'worker',
        where: 'queue events',
        code: `event_failed:${job.name}`,
        message: `Sự kiện "${job.name}" đã thử hết số lần mà vẫn không xử lý được.`,
        detail: `${job.id ?? ''} ${error.message}`,
      });
    }
  }

  /** Retrying cannot repair an event that is unknown or malformed. */
  private parse(data: unknown): { readonly event: IDomainEvent; readonly requestId: string } {
    try {
      const { id, type, occurredAt, payload, requestId = id } = eventJobSchema.parse(data);
      const event = {
        id,
        type,
        occurredAt: new Date(occurredAt),
        payload: eventDefinition(type).schema.parse(payload),
      };
      return { event, requestId };
    } catch (error) {
      throw new UnrecoverableError(error instanceof Error ? error.message : String(error));
    }
  }
}
