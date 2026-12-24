import type { ModuleMetadata } from '@nestjs/common';
import { IdentityModule } from './modules/customers/identity/index.js';
import { ProfileModule } from './modules/customers/profile/index.js';
import { CategoriesModule } from './modules/catalog/categories/index.js';
import { InventoryModule } from './modules/catalog/inventory/index.js';
import { MediaModule } from './modules/catalog/media/index.js';
import { PricingModule } from './modules/catalog/pricing/index.js';
import { ProductsModule } from './modules/catalog/products/index.js';
import { LoyaltyModule } from './modules/customers/loyalty/index.js';
import { MarketplaceModule } from './modules/partners/marketplace/index.js';
import { TradeInModule } from './modules/partners/trade-in/index.js';
import { CheckoutModule } from './modules/sales/checkout/index.js';
import { OrdersModule } from './modules/sales/orders/index.js';
import { PaymentsModule } from './modules/sales/payments/index.js';
import { RefundsModule } from './modules/sales/refunds/index.js';
import { ReservationsModule } from './modules/sales/reservations/index.js';

/** The business modules, the same in the api and the worker process. */
export const FEATURE_MODULES: NonNullable<ModuleMetadata['imports']> = [
  IdentityModule,
  ProfileModule,
  CategoriesModule,
  ProductsModule,
  InventoryModule,
  PricingModule,
  LoyaltyModule,
  CheckoutModule,
  OrdersModule,
  MediaModule,
  PaymentsModule,
  RefundsModule,
  ReservationsModule,
  MarketplaceModule,
  TradeInModule,
];
