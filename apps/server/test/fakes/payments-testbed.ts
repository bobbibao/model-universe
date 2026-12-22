import { EventEmitterModule } from '@nestjs/event-emitter';
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { Sequelize } from 'sequelize-typescript';
import { EVENT_PUBLISHER } from '../../src/common/application/event-publisher.interface.js';
import { type IInbox, INBOX } from '../../src/common/application/inbox.interface.js';
import { UNIT_OF_WORK } from '../../src/common/application/unit-of-work.interface.js';
import { PAYMENT_GATEWAY } from '../../src/modules/sales/payments/application/ports/payment-gateway.interface.js';
import { PaymentsFacade, PaymentsModule } from '../../src/modules/sales/payments/index.js';
import { SequelizeUnitOfWork } from '../../src/platform/database/sequelize-unit-of-work.js';
import { FakePayableSource } from './fake-payable-source.js';
import { FakePaymentGateway } from './fake-payment-gateway.js';
import { RecordingEventPublisher } from './recording-event-publisher.js';

/** Stands in for the inbox table: it only remembers what finished. */
class MemoryInbox implements IInbox {
  private readonly finished = new Set<string>();

  async once(eventId: string, handlerName: string, work: () => Promise<unknown>): Promise<void> {
    const key = `${eventId}:${handlerName}`;
    if (this.finished.has(key)) return;
    await work();
    this.finished.add(key);
  }
}

/** The payments module on a real database, with payOS, the outbox and the selling modules replaced by fakes. */
export const createPaymentsTestbed = async (databaseUrl: string) => {
  const events = new RecordingEventPublisher();
  const gateway = new FakePaymentGateway();

  @Global()
  @Module({
    providers: [
      { provide: UNIT_OF_WORK, useClass: SequelizeUnitOfWork },
      { provide: EVENT_PUBLISHER, useValue: events },
      { provide: INBOX, useClass: MemoryInbox },
    ],
    exports: [UNIT_OF_WORK, EVENT_PUBLISHER, INBOX],
  })
  class PlatformStub {}

  const testing = Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ PAYOS_LINK_MINUTES: 30, SHOP_PUBLIC_URL: 'https://shop.test' })],
      }),
      SequelizeModule.forRoot({ dialect: 'postgres', uri: databaseUrl, autoLoadModels: true, logging: false }),
      CqrsModule.forRoot(),
      EventEmitterModule.forRoot(),
      PlatformStub,
      PaymentsModule,
    ],
  });
  testing.overrideProvider(PAYMENT_GATEWAY).useValue(gateway);
  const module = await testing.compile();

  const sequelize = module.get(Sequelize);
  await FakePayableSource.createTable(sequelize);
  const orders = new FakePayableSource('order', sequelize);
  const sessions = new FakePayableSource('checkout_session', sequelize);
  module.get(PaymentsFacade).registerPayable(orders);
  module.get(PaymentsFacade).registerPayable(sessions);
  return { module, sequelize, events, gateway, orders, sessions };
};
