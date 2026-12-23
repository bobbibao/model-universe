import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { PAYMENT_GATEWAY } from '../../src/modules/sales/payments/application/ports/payment-gateway.interface.js';
import { PAYOUT_GATEWAY } from '../../src/modules/sales/payments/application/ports/payout-gateway.interface.js';
import { PaymentsFacade } from '../../src/modules/sales/payments/index.js';
import { PaymentsModule } from '../../src/modules/sales/payments/payments.module.js';
import { startApi } from '../support/test-apps.js';
import { FakePayableSource } from './fake-payable-source.js';
import { FakePayoutGateway } from './fake-payout-gateway.js';
import { FakePaymentGateway } from './fake-payment-gateway.js';

/** The api on a real database, with payOS and the modules that sell something replaced by fakes. */
export const createPaymentsTestbed = async () => {
  const gateway = new FakePaymentGateway();
  const payoutGateway = new FakePayoutGateway();
  const app = await startApi({
    imports: [PaymentsModule],
    override: (builder) =>
      builder
        .overrideProvider(PAYMENT_GATEWAY)
        .useValue(gateway)
        .overrideProvider(PAYOUT_GATEWAY)
        .useValue(payoutGateway),
  });
  const sequelize = app.get(Sequelize);
  await FakePayableSource.createTable(sequelize);
  const orders = new FakePayableSource('order', sequelize);
  const sessions = new FakePayableSource('checkout_session', sequelize);
  app.get(PaymentsFacade).registerPayable(orders);
  app.get(PaymentsFacade).registerPayable(sessions);

  /** The events in the outbox: only what was committed, the oldest first. */
  const publishedEvents = async (): Promise<object[]> => {
    const rows = await sequelize.query<{ topic: string; payload: object }>(
      'SELECT topic, payload FROM outbox.messages ORDER BY seq',
      { type: QueryTypes.SELECT },
    );
    return rows.map(({ topic, payload }) => ({ type: topic, ...payload }));
  };
  return { app, sequelize, gateway, payoutGateway, orders, sessions, publishedEvents };
};
