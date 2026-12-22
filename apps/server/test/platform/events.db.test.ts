import { getQueueToken } from '@nestjs/bullmq';
import { Controller, Inject, Module, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { ClsService } from 'nestjs-cls';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import type { IDomainEvent } from '../../src/common/application/events/domain-event.interface.js';
import { DomainEventHandler } from '../../src/common/application/events/domain-event-handler.decorator.js';
import type { IEventHandler } from '../../src/common/application/events/event-handler.interface.js';
import {
  EVENT_PUBLISHER,
  type IEventPublisher,
} from '../../src/common/application/events/event-publisher.interface.js';
import { type IInbox, INBOX } from '../../src/common/application/events/inbox.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '../../src/common/application/unit-of-work.interface.js';
import { orderCancelledEvent } from '../../src/events/orders.events.js';
import { Public } from '../../src/platform/auth/access.decorator.js';
import { startApi, startWorker } from '../support/test-apps.js';

type OrderCancelled = z.infer<typeof orderCancelledEvent.schema>;

const cancelled = orderCancelledEvent.of({ orderId: 42, reason: 'expired' });
const stock = vi.fn<(requestId: string, event: IDomainEvent<OrderCancelled>) => Promise<void>>();
const mail = vi.fn<(requestId: string) => Promise<void>>();

@Controller('cancellations')
class CancellationsController {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  @Public()
  @Post()
  async cancel() {
    await this.unitOfWork.run((transaction) => this.events.publish([cancelled], { transaction }));
  }

  @Public()
  @Post('failing')
  async fail() {
    await this.unitOfWork.run(async (transaction) => {
      await this.events.publish([cancelled], { transaction });
      throw new Error('The order could not be saved.');
    });
  }
}

@DomainEventHandler(orderCancelledEvent)
class ReleaseStockHandler implements IEventHandler<OrderCancelled> {
  constructor(
    @Inject(INBOX) private readonly inbox: IInbox,
    private readonly cls: ClsService,
  ) {}

  async handle(event: IDomainEvent<OrderCancelled>): Promise<void> {
    await this.inbox.once(event.id, ReleaseStockHandler.name, () => stock(this.cls.getId(), event));
  }
}

@DomainEventHandler(orderCancelledEvent)
class SendMailHandler implements IEventHandler<OrderCancelled> {
  constructor(
    @Inject(INBOX) private readonly inbox: IInbox,
    private readonly cls: ClsService,
  ) {}

  async handle(event: IDomainEvent<OrderCancelled>): Promise<void> {
    await this.inbox.once(event.id, SendMailHandler.name, () => mail(this.cls.getId()));
  }
}

@Module({ controllers: [CancellationsController], providers: [ReleaseStockHandler, SendMailHandler] })
class CancellationsModule {}

let app: NestExpressApplication;
let worker: TestingModule;
let queue: Queue;
beforeAll(async () => {
  app = await startApi({ imports: [CancellationsModule] });
  worker = await startWorker({ imports: [CancellationsModule] });
  queue = worker.get<Queue>(getQueueToken('events'), { strict: false });
});
afterAll(async () => {
  await worker.close();
  await app.close();
});
beforeEach(() => {
  stock.mockReset().mockResolvedValue();
  mail.mockReset().mockResolvedValue();
});

const cancel = (requestId: string, path = '') =>
  request(app.getHttpServer()).post(`/api/v1/cancellations${path}`).set('X-Request-Id', requestId);
const timeout = 10_000;

// A handler that is still running would use up the mocks of the next test.
afterEach(async () => {
  await vi.waitFor(
    async () => {
      expect(await queue.getJobCountByTypes('active', 'waiting', 'delayed')).toBe(0);
    },
    { timeout },
  );
});

it('delivers a committed event to every handler with the id of the request', async () => {
  await cancel('request-1').expect(201);
  await vi.waitFor(
    () => {
      expect(mail).toHaveBeenCalledWith('request-1');
    },
    { timeout },
  );
  expect(stock).toHaveBeenCalledExactlyOnceWith('request-1', {
    id: expect.any(String),
    occurredAt: expect.any(Date),
    ...cancelled,
  });
});

it('leaves no event behind a transaction that was rolled back', async () => {
  await cancel('request-2', '/failing').expect(500);
  // Events of later transactions are delivered after those of earlier ones.
  await cancel('request-3').expect(201);
  await vi.waitFor(
    () => {
      expect(stock).toHaveBeenCalled();
    },
    { timeout },
  );
  expect(stock.mock.calls.map(([requestId]) => requestId)).toEqual(['request-3']);
});

it('runs only the failed handler again', async () => {
  mail.mockRejectedValueOnce(new Error('SMTP is down.'));
  await cancel('request-4').expect(201);
  await vi.waitFor(
    async () => {
      expect(await queue.getDelayedCount()).toBe(1);
    },
    { timeout },
  );
  await queue.promoteJobs();
  await vi.waitFor(
    () => {
      expect(mail).toHaveBeenCalledTimes(2);
    },
    { timeout },
  );
  await vi.waitFor(
    async () => {
      expect(await queue.getActiveCount()).toBe(0);
    },
    { timeout },
  );
  expect(stock).toHaveBeenCalledOnce();
});

it('handles an event once when it is delivered twice', async () => {
  const event = { id: 'event-5', occurredAt: new Date().toISOString(), requestId: 'request-5', ...cancelled };
  await queue.add(event.type, event, { jobId: 'delivery-1' });
  await vi.waitFor(
    async () => {
      expect(await queue.getJobState('delivery-1')).toBe('completed');
    },
    { timeout },
  );
  await queue.add(event.type, event, { jobId: 'delivery-2' });
  await vi.waitFor(
    async () => {
      expect(await queue.getJobState('delivery-2')).toBe('completed');
    },
    { timeout },
  );
  expect(stock).toHaveBeenCalledOnce();
  expect(mail).toHaveBeenCalledOnce();
});

it.each([
  ['of an unknown type', { type: 'orders.OrderVanished.v1', payload: {} }, 'Unknown event type'],
  ['with a wrong payload', { type: cancelled.type, payload: { orderId: 'x' } }, 'orderId'],
])('gives up an event %s at once', async (_, wrong, reason) => {
  const jobId = `wrong-${reason.length}`;
  await queue.add(wrong.type, { id: jobId, occurredAt: new Date().toISOString(), ...wrong }, { jobId });
  await vi.waitFor(
    async () => {
      expect(await queue.getJobState(jobId)).toBe('failed');
    },
    { timeout },
  );
  const job = await queue.getJob(jobId);
  expect(job).toMatchObject({ attemptsMade: 1, failedReason: expect.stringContaining(reason) });
  expect(stock).not.toHaveBeenCalled();
});

it('refuses to publish an event nobody defined', async () => {
  const publisher = worker.get<IEventPublisher>(EVENT_PUBLISHER, { strict: false });
  const unitOfWork = worker.get<IUnitOfWork>(UNIT_OF_WORK, { strict: false });
  await expect(
    unitOfWork.run((transaction) =>
      publisher.publish([{ type: 'orders.OrderVanished.v1', payload: {} }], { transaction }),
    ),
  ).rejects.toThrow('Unknown event type');
});
