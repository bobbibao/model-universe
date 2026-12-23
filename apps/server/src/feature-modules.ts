import type { ModuleMetadata } from '@nestjs/common';
import { MarketplaceModule } from './modules/partners/marketplace/index.js';
import { TradeInModule } from './modules/partners/trade-in/index.js';
import { PaymentsModule } from './modules/sales/payments/index.js';
import { RefundsModule } from './modules/sales/refunds/index.js';

/** The business modules, the same in the api and the worker process. */
export const FEATURE_MODULES: NonNullable<ModuleMetadata['imports']> = [
  PaymentsModule,
  RefundsModule,
  MarketplaceModule,
  TradeInModule,
];
