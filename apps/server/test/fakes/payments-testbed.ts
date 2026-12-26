import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CheckoutPayableSource } from '#modules/sales/checkout/application/checkout/services/checkout.payable-source.js';
import { OrderPayableSource } from '#modules/sales/orders/application/services/order.payable-source.js';
import { PAYMENT_GATEWAY } from '#modules/sales/payments/application/ports/payment-gateway.interface.js';
import { PAYOUT_GATEWAY } from '#modules/sales/refunds/application/ports/payout-gateway.interface.js';
import {
  HOLD_REPOSITORY,
  type IHoldRepository,
} from '#modules/sales/reservations/application/ports/hold.repository.interface.js';
import { HoldRefundSource } from '#modules/sales/reservations/application/services/hold-refund.source.js';
import { HoldChanger } from '#modules/sales/reservations/application/services/hold.changer.js';
import { PaymentsModule } from '#modules/sales/payments/index.js';
import { TRANSFER_PHOTO_STORE } from '#modules/sales/refunds/application/ports/transfer-photo.store.interface.js';
import {
  type IPayosPayoutOptions,
  PAYOS_PAYOUT_OPTIONS,
} from '#modules/sales/refunds/infrastructure/payos/payos-payout-options.interface.js';
import { type IRefundSource, RefundsModule } from '#modules/sales/refunds/index.js';
import { startApi } from '../support/test-apps.js';
import { FakePayableSource } from './fake-payable-source.js';
import { FakePayoutGateway } from './fake-payout-gateway.js';
import { FakeTransferPhotoStore } from './fake-transfer-photo.store.js';
import { FakePaymentGateway } from './fake-payment-gateway.js';

/** The api on a real database, with payOS and the modules that sell something replaced by fakes. */
export const createPaymentsTestbed = async (holdRefunds?: IRefundSource) => {
  const gateway = new FakePaymentGateway();
  const photos = new FakeTransferPhotoStore();
  const app = await startApi({
    imports: [PaymentsModule, RefundsModule],
    override: (builder) =>
      builder
        .overrideProvider(PAYMENT_GATEWAY)
        .useValue(gateway)
        .overrideProvider(PAYOUT_GATEWAY)
        .useFactory({
          inject: [PAYOS_PAYOUT_OPTIONS],
          factory: ({ canSend }: IPayosPayoutOptions) => new FakePayoutGateway(canSend),
        })
        .overrideProvider(OrderPayableSource)
        .useFactory({ inject: [Sequelize], factory: (database: Sequelize) => new FakePayableSource('order', database) })
        .overrideProvider(CheckoutPayableSource)
        .useFactory({
          inject: [Sequelize],
          factory: (database: Sequelize) => new FakePayableSource('checkout_session', database),
        })
        .overrideProvider(HoldRefundSource)
        .useFactory({
          inject: [HOLD_REPOSITORY, HoldChanger],
          factory: (repository: IHoldRepository, changer: HoldChanger) =>
            holdRefunds ?? new HoldRefundSource(repository, changer),
        })
        .overrideProvider(TRANSFER_PHOTO_STORE)
        .useValue(photos),
  });
  const payoutGateway = app.get<FakePayoutGateway>(PAYOUT_GATEWAY);
  const sequelize = app.get(Sequelize);
  await FakePayableSource.createTable(sequelize);
  const orders = app.get<FakePayableSource>(OrderPayableSource);
  const sessions = app.get<FakePayableSource>(CheckoutPayableSource);

  /** The events in the outbox: only what was committed, the oldest first. */
  const publishedEvents = async (): Promise<object[]> => {
    const rows = await sequelize.query<{ topic: string; payload: object }>(
      'SELECT topic, payload FROM outbox.messages ORDER BY seq',
      { type: QueryTypes.SELECT },
    );
    return rows.map(({ topic, payload }) => ({ type: topic, ...payload }));
  };
  return { app, sequelize, gateway, payoutGateway, photos, orders, sessions, publishedEvents };
};
