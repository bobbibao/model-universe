import type { ModuleMetadata } from '@nestjs/common';
import { IdentityModule } from './modules/customers/identity/index.js';
import { ProfileModule } from './modules/customers/profile/index.js';
import { CategoriesModule } from './modules/catalog/categories/index.js';
import { ConditionsModule } from './modules/catalog/conditions/index.js';
import { InventoryModule } from './modules/catalog/inventory/index.js';
import { MediaModule } from './modules/catalog/media/index.js';
import { PartsModule } from './modules/catalog/parts/index.js';
import { PricingModule } from './modules/catalog/pricing/index.js';
import { ProductsModule } from './modules/catalog/products/index.js';
import { EngagementModule } from './modules/customers/engagement/index.js';
import { LoyaltyModule } from './modules/customers/loyalty/index.js';
import { MarketModule } from './modules/growth/market/index.js';
import { MarketingModule } from './modules/growth/marketing/index.js';
import { McpModule } from './modules/growth/mcp/index.js';
import { AccountMcpModule } from './modules/operations/account-mcp/index.js';
import { AdminMcpModule } from './modules/operations/admin-mcp/index.js';
import { AgentGatewayModule } from './modules/operations/agent-gateway/index.js';
import { AuditModule } from './modules/operations/audit/index.js';
import { ApiBridgeModule } from './modules/operations/api-bridge/index.js';
import { ConnectionsModule } from './modules/operations/connections/index.js';
import { CapitalModule } from './modules/operations/capital/index.js';
import { FinanceModule } from './modules/operations/finance/index.js';
import { ReconciliationModule } from './modules/operations/reconciliation/index.js';
import { NotificationsModule } from './modules/operations/notifications/index.js';
import { PoliciesModule } from './modules/operations/policies/index.js';
import { ReportingModule } from './modules/operations/reporting/index.js';
import { MarketplaceModule } from './modules/partners/marketplace/index.js';
import { TradeInModule } from './modules/partners/trade-in/index.js';
import { GiftsModule } from './modules/sales/gifts/index.js';
import { ShippingModule } from './modules/sales/shipping/index.js';
import { CheckoutModule } from './modules/sales/checkout/index.js';
import { OrdersModule } from './modules/sales/orders/index.js';
import { PaymentsModule } from './modules/sales/payments/index.js';
import { RefundsModule } from './modules/sales/refunds/index.js';
import { ReturnsModule } from './modules/sales/returns/index.js';
import { ReservationsModule } from './modules/sales/reservations/index.js';

/** The business modules, the same in the api and the worker process. */
export const FEATURE_MODULES: NonNullable<ModuleMetadata['imports']> = [
  IdentityModule,
  ProfileModule,
  CategoriesModule,
  ConditionsModule,
  ProductsModule,
  InventoryModule,
  PricingModule,
  LoyaltyModule,
  EngagementModule,
  CheckoutModule,
  GiftsModule,
  ShippingModule,
  OrdersModule,
  MediaModule,
  PaymentsModule,
  RefundsModule,
  ReturnsModule,
  PartsModule,
  ReservationsModule,
  MarketplaceModule,
  TradeInModule,
  AuditModule,
  FinanceModule,
  PoliciesModule,
  MarketModule,
  MarketingModule,
  ReconciliationModule,
  NotificationsModule,
  AgentGatewayModule,
  ReportingModule,
  CapitalModule,
  McpModule,
  ConnectionsModule,
  ApiBridgeModule,
  AccountMcpModule,
  AdminMcpModule,
];
