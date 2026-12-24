import { randomBytes } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import type { Env } from '#platform/config/env.schema.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { LoyaltyModule } from '../../customers/loyalty/index.js';
import { QUOTE_KEY, type QuoteKey } from './application/ports/quote-key.interface.js';
import { QuoteCartHandler } from './application/queries/quote-cart/quote-cart.handler.js';
import { CartPricer } from './application/services/cart.pricer.js';
import { QuoteSigner } from './application/services/quote.signer.js';
import { CartController } from './presentation/customer/cart.controller.js';

@Module({
  imports: [CqrsModule, LoyaltyModule, PricingModule, ProductsModule],
  controllers: [CartController],
  providers: [
    {
      provide: QUOTE_KEY,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): QuoteKey => {
        const key = config.get('CART_QUOTE_KEY', { infer: true });
        // Without a configured key, quotes end with the process that gave them.
        return key === undefined ? randomBytes(32) : Buffer.from(key, 'base64');
      },
    },
    CartPricer,
    QuoteSigner,
    QuoteCartHandler,
  ],
})
export class CheckoutModule {}
