import { randomBytes } from 'node:crypto';
import { Module, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { InventoryModule } from '../../catalog/inventory/index.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { LoyaltyModule } from '../../customers/loyalty/index.js';
import { ProfileModule } from '../../customers/profile/index.js';
import { OrdersModule } from '../orders/index.js';
import { PaymentsFacade, PaymentsModule } from '../payments/index.js';
import { ShippingModule } from '../shipping/index.js';
import { CancelCheckoutHandler } from './application/checkout/commands/cancel-checkout/cancel-checkout.handler.js';
import { ExpireCheckoutsHandler } from './application/checkout/commands/expire-checkouts/expire-checkouts.handler.js';
import { FailPaidCheckoutHandler } from './application/checkout/commands/fail-paid-checkout/fail-paid-checkout.handler.js';
import { OpenCheckoutHandler } from './application/checkout/commands/open-checkout/open-checkout.handler.js';
import { PlaceOrderHandler } from './application/checkout/commands/place-order/place-order.handler.js';
import { FailCheckoutOnPaymentProblemHandler } from './application/checkout/event-handlers/fail-checkout-on-payment-problem.handler.js';
import { RememberAddressOnOrderPlacedHandler } from './application/checkout/event-handlers/remember-address-on-order-placed.handler.js';
import { CHECKOUT_OPTIONS, type ICheckoutOptions } from './application/checkout/ports/checkout-options.interface.js';
import { CHECKOUT_SESSION_REPOSITORY } from './application/checkout/ports/checkout-session.repository.interface.js';
import { GetCheckoutHandler } from './application/checkout/queries/get-checkout/get-checkout.handler.js';
import { ListOpenCheckoutsHandler } from './application/checkout/queries/list-open-checkouts/list-open-checkouts.handler.js';
import { QuoteDeliveryHandler } from './application/cart/queries/quote-delivery/quote-delivery.handler.js';
import { QuoteCartHandler } from './application/cart/queries/quote-cart/quote-cart.handler.js';
import { CartPricer } from './application/cart/services/cart.pricer.js';
import { CheckoutCloser } from './application/checkout/services/checkout.closer.js';
import { CheckoutPayableSource } from './application/checkout/services/checkout.payable-source.js';
import { CheckoutPresenter } from './application/checkout/services/checkout.presenter.js';
import { CheckoutRefresher } from './application/checkout/services/checkout.refresher.js';
import { DeliveryPlanner } from './application/cart/services/delivery.planner.js';
import { OrderMaker } from './application/checkout/services/order.maker.js';
import { QuoteSigner } from './application/cart/services/quote.signer.js';
import { CheckoutFacade } from './checkout.facade.js';
import { CheckoutSessionModel } from './infrastructure/persistence/checkout/checkout-session.model.js';
import { SequelizeCheckoutSessionRepository } from './infrastructure/persistence/checkout/sequelize-checkout-session.repository.js';
import { CartController } from './presentation/customer/cart.controller.js';
import { DirectSaleController } from './presentation/admin/direct-sale.controller.js';
import { SellDirectlyHandler } from './application/direct-sales/commands/sell-directly/sell-directly.handler.js';
import { CheckoutController } from './presentation/customer/checkout.controller.js';

@Module({
  imports: [
    CqrsModule,
    IdentityModule,
    InventoryModule,
    LoyaltyModule,
    OrdersModule,
    PaymentsModule,
    PricingModule,
    ProductsModule,
    ProfileModule,
    ShippingModule,
    SequelizeModule.forFeature([CheckoutSessionModel]),
  ],
  controllers: [CartController, CheckoutController, DirectSaleController],
  providers: [
    {
      provide: CHECKOUT_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ICheckoutOptions => {
        const key = config.get('CART_QUOTE_KEY', { infer: true });
        return {
          // Without a configured key, quotes end with the process that gave them.
          quoteKey: key === undefined ? randomBytes(32) : Buffer.from(key, 'base64'),
          sessionMinutes: config.get('PAYOS_LINK_MINUTES', { infer: true }),
          orderPaymentHours: config.get('ORDER_PAYMENT_HOURS', { infer: true }),
        };
      },
    },
    { provide: CHECKOUT_SESSION_REPOSITORY, useClass: SequelizeCheckoutSessionRepository },
    CartPricer,
    QuoteSigner,
    DeliveryPlanner,
    OrderMaker,
    CheckoutCloser,
    CheckoutRefresher,
    CheckoutPresenter,
    CheckoutPayableSource,
    OpenCheckoutHandler,
    CancelCheckoutHandler,
    PlaceOrderHandler,
    SellDirectlyHandler,
    ExpireCheckoutsHandler,
    FailPaidCheckoutHandler,
    FailCheckoutOnPaymentProblemHandler,
    RememberAddressOnOrderPlacedHandler,
    QuoteCartHandler,
    QuoteDeliveryHandler,
    GetCheckoutHandler,
    ListOpenCheckoutsHandler,
    CheckoutFacade,
  ],
  exports: [CheckoutFacade],
})
export class CheckoutModule implements OnModuleInit {
  constructor(
    private readonly payments: PaymentsFacade,
    private readonly payable: CheckoutPayableSource,
  ) {}

  onModuleInit(): void {
    this.payments.registerPayable(this.payable);
  }
}
