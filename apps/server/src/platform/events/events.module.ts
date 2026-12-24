import { type DynamicModule, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OutboxModule, OutboxStorage } from '@nestjs/outbox';
import { PostgresOutboxStore } from '@nestjs/outbox/postgres';
import { Sequelize } from 'sequelize-typescript';
import { EVENT_PUBLISHER } from '#common/application/events/event-publisher.interface.js';
import { INBOX } from '#common/application/events/inbox.interface.js';
import type { Env } from '../config/env.schema.js';
import { QueueModule } from '../queue/queue.module.js';
import { BullmqOutboxTransport } from './bullmq.outbox-transport.js';
import { EventInbox } from './event.inbox.js';
import { OutboxEventPublisher } from './outbox-event.publisher.js';
import { SequelizeSqlExecutor } from './sequelize-sql.executor.js';

/** Events go to the outbox in the transaction of the change; the worker's relay moves them to the `events` queue. */
@Module({})
export class EventsModule {
  static register({ hasRelay }: { readonly hasRelay: boolean }): DynamicModule {
    return {
      module: EventsModule,
      global: true,
      imports: [
        OutboxModule.forRootAsync({
          imports: [QueueModule],
          transports: { events: BullmqOutboxTransport },
          inject: [ConfigService],
          useFactory: (config: ConfigService<Env, true>) => ({
            relay: { enabled: hasRelay && !config.get('DISABLE_BACKGROUND_JOBS', { infer: true }) },
          }),
        }),
      ],
      providers: [
        {
          provide: PostgresOutboxStore,
          inject: [Sequelize, OutboxStorage],
          useFactory: (sequelize: Sequelize, storage: OutboxStorage) =>
            new PostgresOutboxStore(
              { executor: new SequelizeSqlExecutor(sequelize), schema: 'outbox', migrate: false },
              storage,
            ),
        },
        { provide: EVENT_PUBLISHER, useClass: OutboxEventPublisher },
        { provide: INBOX, useClass: EventInbox },
      ],
      exports: [EVENT_PUBLISHER, INBOX, PostgresOutboxStore],
    };
  }
}
