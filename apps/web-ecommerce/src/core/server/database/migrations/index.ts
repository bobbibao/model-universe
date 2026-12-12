import MoneyOperationModel from '../client/models/MoneyOperation.Model';
import PaymentSourceModel from '../client/models/PaymentSource.Model';
import {
  FinanceCostTypeModel,
  FinanceExpenseModel,
  FinanceOrderReviewModel,
  FinanceConfigAuditModel,
} from '../client/models/Finance.Model';
import SaleCampaignModel from '../client/models/SaleCampaign.Model';
import UserModel from '../internal/models/User.Model';
import OrderRefundModel from '../client/models/OrderRefund.Model';
import PartnerProfileModel from '../client/models/PartnerProfile.Model';
import PartnerEventModel from '../client/models/PartnerEvent.Model';
import PartnerMediaModel from '../client/models/PartnerMedia.Model';
import PartnerListingEventModel from '../client/models/PartnerListingEvent.Model';
import PartnerGuaranteeModel from '../client/models/PartnerGuarantee.Model';
import PartnerGuaranteePaymentModel from '../client/models/PartnerGuaranteePayment.Model';
import CustomerAddressModel from '../client/models/CustomerAddress.Model';
import RestockSubscriptionModel from '../client/models/RestockSubscription.Model';
import BuybackRequestModel from '../client/models/BuybackRequest.Model';
import BuybackEventModel from '../client/models/BuybackEvent.Model';
import BuybackPayoutModel from '../client/models/BuybackPayout.Model';
import ListingQcReviewModel from '../client/models/ListingQcReview.Model';
import ProductConditionTypeModel from '../client/models/ProductConditionType.Model';
import ModelFamilyModel from '../client/models/ModelFamily.Model';
import ConditionNodeModel from '../client/models/ConditionNode.Model';
import ConditionUsageModel from '../client/models/ConditionUsage.Model';
import CatalogIntakeModel from '../client/models/CatalogIntake.Model';
import CatalogTreeService from '../../services/catalog/CatalogTreeService';
import PawnContractModel from '../client/models/PawnContract.Model';
import PawnEventModel from '../client/models/PawnEvent.Model';
import PawnPaymentModel from '../client/models/PawnPayment.Model';
import PawnDisposalEntryModel from '../client/models/PawnDisposalEntry.Model';
import OrderReceiptModel from '../client/models/OrderReceipt.Model';
import OrderPrepaymentModel from '../client/models/OrderPrepayment.Model';
import ReturnRequestModel from '../client/models/ReturnRequest.Model';
import ReturnEventModel from '../client/models/ReturnEvent.Model';
import LoyaltyLedgerModel from '../client/models/LoyaltyLedger.Model';
import LoyaltyClaimModel from '../client/models/LoyaltyClaim.Model';
import LoyaltyGiftModel from '../client/models/LoyaltyGift.Model';
import LoyaltyRedemptionModel from '../client/models/LoyaltyRedemption.Model';
import EvidenceModel from '../client/models/Evidence.Model';
import CommerceNotificationModel from '../client/models/CommerceNotification.Model';
import ProductSourceModel from '../client/models/ProductSource.Model';
import ProductCostProfileModel from '../client/models/ProductCostProfile.Model';
import ProductPriceApprovalModel from '../client/models/ProductPriceApproval.Model';
import PromotionReconciliationModel from '../client/models/PromotionReconciliation.Model';
import type { Sequelize } from 'sequelize-typescript';
import { ensureColumns, ensureTables } from './helpers';
import { slugify } from '../../../../shared/slug';
import { savedAddressKey } from '../../../../shared/fulfillment';
import ShippingCartonModel from '../client/models/ShippingCarton.Model';
import OrderPackagePlanModel from '../client/models/OrderPackagePlan.Model';
import VoucherClaimModel from '../client/models/VoucherClaim.Model';
import ProductModel from '../client/models/Product.Model';
import AgentSettingModel from '../client/models/AgentSetting.Model';
import AgentSettingAuditModel from '../client/models/AgentSettingAudit.Model';
import ConsentLogModel from '../client/models/ConsentLog.Model';
import OrderModel from '../client/models/Order.Model';
import CouponModel from '../client/models/Coupon.Model';
import ProductDiscountModel from '../client/models/ProductDiscount.Model';
import MarketingCampaignModel from '../client/models/MarketingCampaign.Model';
import MarketingPostModel from '../client/models/MarketingPost.Model';
import AdCampaignModel from '../client/models/AdCampaign.Model';
import AdMetricDailyModel from '../client/models/AdMetricDaily.Model';
import PostMetricDailyModel from '../client/models/PostMetricDaily.Model';
import MarketingBudgetPeriodModel from '../client/models/MarketingBudgetPeriod.Model';
import MarketingBudgetEntryModel from '../client/models/MarketingBudgetEntry.Model';
import MarketingOutcomeModel from '../client/models/MarketingOutcome.Model';
import MarketingAssetModel from '../client/models/MarketingAsset.Model';
import AdminMarketingModel from '../client/models/AdminMarketing.Model';
import MarketCompetitorModel from '../client/models/MarketCompetitor.Model';
import MarketCompetitorPriceModel from '../client/models/MarketCompetitorPrice.Model';
import MarketCompetitorCampaignModel from '../client/models/MarketCompetitorCampaign.Model';
import MarketTrendPointModel from '../client/models/MarketTrendPoint.Model';
import MarketEventModel from '../client/models/MarketEvent.Model';
import MarketSourceModel from '../client/models/MarketSource.Model';
import AgentActionModel from '../client/models/AgentAction.Model';
import ConversionEventModel from '../client/models/ConversionEvent.Model';
import AdminNotificationModel from '../client/models/AdminNotification.Model';
import AgentApprovalModel from '../client/models/AgentApproval.Model';
import { ensureAgentSettingDefaults } from '../client/seeders/AgentSetting.Seeder';
import { ensureMarketEvents } from '../client/seeders/Market.Seeder';
import { estimatedPricing, loadCatalogEntries, ownerCatalogValues } from '../client/seeders/ModelUniverseCatalog';
import { loadOwnerCatalog, ownerCatalogSeeded, syncOwnerCatalog } from '../client/seeders/OwnerCatalog';
import { CATEGORIES } from '../client/seeders/Category.Seeder';
import { RETURN_REASONS } from '../../../../shared/return-rules';
import { b17 } from '../../../../shared/buyback-pricing';
import { catalogPricing, placeholderPreownedReference } from '../../../../shared/sale-pricing';
import Logger from '../../../../shared/server/utils/logger';
import { purgeRows } from './purge';
import { QueryTypes } from 'sequelize';
import ReservationModel from '../client/models/Reservation.Model';
import ReservationPaymentModel from '../client/models/ReservationPayment.Model';
import ReservationEventModel from '../client/models/ReservationEvent.Model';
import CommercePolicyModel from '../client/models/CommercePolicy.Model';
import OrderItemModel from '../client/models/OrderItem.Model';
import OrderShipmentModel from '../client/models/OrderShipment.Model';
import OrderPaymentLinkModel from '../client/models/OrderPaymentLink.Model';
import CheckoutSessionModel from '../client/models/CheckoutSession.Model';
import ShipmentPrintBatchModel from '../client/models/ShipmentPrintBatch.Model';
import OrderShipmentEventModel from '../client/models/OrderShipmentEvent.Model';
import AdminAlertModel from '../client/models/AdminAlert.Model';
import NotificationDeliveryModel from '../client/models/NotificationDelivery.Model';
import PromotionAuditModel from '../client/models/PromotionAudit.Model';
import RecommendationEventModel from '../client/models/RecommendationEvent.Model';

export interface MigrationContext {
  sequelize: Sequelize;
}

export interface Migration {
  name: string;
  up: (params: { context: MigrationContext }) => Promise<void>;
}

// Applied in this order, each once per database (recorded in "SequelizeMeta"). Never edit or reorder an applied
// migration: add a new one.
export const MIGRATIONS: Migration[] = [
  {
    name: '2026-09-30-01-agent-settings',
    up: async () => {
      await ensureTables(AgentSettingModel, AgentSettingAuditModel);
      await ensureAgentSettingDefaults();
    },
  },
  {
    name: '2026-09-30-02-attribution-and-consent',
    up: async ({ context }) => {
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureColumns(queryInterface, OrderModel, [
        'utmSource',
        'utmMedium',
        'utmCampaign',
        'utmContent',
        'utmTerm',
        'clickId',
        'clickIdType',
        'landingPath',
      ]);
      await ensureTables(ConsentLogModel);
    },
  },
  {
    name: '2026-09-30-03-promotion-columns',
    up: async ({ context }) => {
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureColumns(queryInterface, CouponModel, ['minOrderVnd', 'source', 'agentActionId', 'campaignRef']);
      await ensureColumns(queryInterface, ProductDiscountModel, ['campaignRef']);
    },
  },
  {
    name: '2026-09-30-04-marketing-tables',
    up: async () => {
      await ensureTables(
        MarketingCampaignModel,
        MarketingPostModel,
        AdCampaignModel,
        AdMetricDailyModel,
        PostMetricDailyModel,
        MarketingBudgetPeriodModel,
        MarketingBudgetEntryModel,
        MarketingOutcomeModel,
        MarketingAssetModel,
      );
    },
  },
  {
    name: '2026-09-30-05-market-tables',
    up: async () => {
      await ensureTables(
        MarketCompetitorModel,
        MarketCompetitorPriceModel,
        MarketCompetitorCampaignModel,
        MarketTrendPointModel,
        MarketEventModel,
        MarketSourceModel,
      );
      await ensureMarketEvents();
    },
  },
  {
    name: '2026-10-01-06-agent-action-audit',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), AgentActionModel, [
        'threadId',
        'runId',
        'optionId',
        'actionId',
        'stepNo',
        'writeClass',
        'approvalMode',
        'approverUserId',
        'grantJti',
        'riskTier',
        'policyVersion',
        'modelProfile',
        'promptVersion',
        'traceId',
      ]);
    },
  },
  {
    name: '2026-10-01-07-marketing-details',
    up: async ({ context }) => {
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureColumns(queryInterface, MarketingCampaignModel, ['name', 'channels']);
      await ensureColumns(queryInterface, AdCampaignModel, ['activatedAt', 'linkPath', 'creative', 'platformData']);
      await ensureTables(ConversionEventModel, AdminNotificationModel);
    },
  },
  {
    name: '2026-10-02-01-agent-approval',
    up: async () => {
      await ensureTables(AgentApprovalModel);
    },
  },
  {
    name: '2026-10-07-01-admin-marketing-drafts',
    up: async () => {
      await ensureTables(AdminMarketingModel);
    },
  },
  {
    name: '2026-10-08-01-gunpla-catalog',
    up: async ({ context }) => {
      // `grade` and `series` were added here too; 2026-10-25-44 dropped them and the model no longer declares them.
      await ensureColumns(context.sequelize.getQueryInterface(), ProductModel, [
        'scale',
        'modelCode',
        'condition',
        'assemblyState',
        'boxCondition',
        'includedAccessories',
        'defects',
        'descriptionEn',
        'descriptionVi',
      ]);
    },
  },
  {
    name: '2026-10-08-02-reservations',
    up: async () => {
      await ensureTables(ReservationModel, ReservationPaymentModel, ReservationEventModel);
    },
  },
  {
    name: '2026-10-08-03-policy-and-condition-snapshots',
    up: async ({ context }) => {
      await ensureTables(CommercePolicyModel);
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureColumns(queryInterface, OrderModel, ['prepaidVnd', 'paymentSource']);
      await ensureColumns(queryInterface, OrderItemModel, ['modelSnapshot']);
      await ensureColumns(queryInterface, ReservationModel, ['policyVersion', 'modelSnapshot']);
    },
  },
  {
    name: '2026-10-08-04-private-evidence-and-reminders',
    up: async () => {
      await ensureTables(EvidenceModel, CommerceNotificationModel);
    },
  },
  {
    name: '2026-10-08-05-reservation-ledger-integrity',
    up: async ({ context }) => {
      await context.sequelize.query(
        `CREATE OR REPLACE FUNCTION commerce_reject_ledger_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Commerce ledger entries are append-only'; END $$`,
      );
      for (const table of ['reservation_payment', 'reservation_event', 'commerce_policy']) {
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = '${table}_immutable') THEN CREATE TRIGGER ${table}_immutable BEFORE UPDATE OR DELETE ON "${table}" FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; END $$`,
        );
      }
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservation_amounts_valid') THEN ALTER TABLE reservation ADD CONSTRAINT reservation_amounts_valid CHECK (quantity > 0 AND "unitPriceVnd" > 0 AND "totalVnd" > 0 AND "paidVnd" >= 0 AND "paidVnd" <= "totalVnd" AND "extensionDays" >= 0); END IF; IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservation_payment_valid') THEN ALTER TABLE reservation_payment ADD CONSTRAINT reservation_payment_valid CHECK ("amountVnd" > 0 AND kind IN ('receipt','refund','forfeit')); END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-08-06-checkout-idempotency',
    up: async ({ context }) => {
      const query = context.sequelize.getQueryInterface();
      await ensureColumns(query, OrderModel, ['checkoutKey', 'checkoutDigest']);
      await context.sequelize.query(
        'CREATE UNIQUE INDEX IF NOT EXISTS order_user_checkout_key ON "order" ("userId", "checkoutKey")',
      );
    },
  },
  {
    name: '2026-10-08-07-loyalty-ledger-and-owned-rewards',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), CouponModel, [
        'ownerUserId',
        'fixedAmountVnd',
        'maxDiscountVnd',
        'reservedOrderId',
        'usedAt',
        'policySnapshot',
      ]);
      await ensureTables(LoyaltyLedgerModel, LoyaltyClaimModel, LoyaltyGiftModel, LoyaltyRedemptionModel);
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'loyalty_ledger_immutable') THEN CREATE TRIGGER loyalty_ledger_immutable BEFORE UPDATE OR DELETE ON loyalty_ledger FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; END $$`,
      );
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'loyalty_redemption_cost_valid') THEN ALTER TABLE loyalty_redemption ADD CONSTRAINT loyalty_redemption_cost_valid CHECK ("pointsCost" > 0); END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-08-08-verified-order-refunds',
    up: async ({ context }) => {
      await ensureTables(OrderRefundModel);
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'order_refund_immutable') THEN CREATE TRIGGER order_refund_immutable BEFORE UPDATE OR DELETE ON order_refund FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; END $$`,
      );
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_refund_valid') THEN ALTER TABLE order_refund ADD CONSTRAINT order_refund_valid CHECK ("merchandiseVnd" >= 0 AND "shippingVnd" >= 0 AND "taxVnd" >= 0 AND "merchandiseVnd"+"shippingVnd"+"taxVnd" > 0); END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-08-09-order-benefit-snapshot',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), OrderModel, ['benefitSnapshot']);
    },
  },
  {
    name: '2026-10-08-10-issued-reward-integrity',
    up: async ({ context }) => {
      await context.sequelize.query(
        `CREATE OR REPLACE FUNCTION commerce_protect_reward_terms() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF OLD.source = 'loyalty' THEN IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Issued member rewards cannot be deleted'; END IF; IF ROW(NEW.code,NEW."ownerUserId",NEW."discountPercent",NEW."fixedAmountVnd",NEW."maxDiscountVnd",NEW."minOrderVnd",NEW."startDate",NEW."expirationDate",NEW."usageLimit",NEW."policySnapshot",NEW.source,NEW."isActive") IS DISTINCT FROM ROW(OLD.code,OLD."ownerUserId",OLD."discountPercent",OLD."fixedAmountVnd",OLD."maxDiscountVnd",OLD."minOrderVnd",OLD."startDate",OLD."expirationDate",OLD."usageLimit",OLD."policySnapshot",OLD.source,OLD."isActive") THEN RAISE EXCEPTION 'Issued member reward terms are immutable'; END IF; END IF; IF TG_OP = 'DELETE' THEN RETURN OLD; END IF; RETURN NEW; END $$`,
      );
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'coupon_reward_terms_immutable') THEN CREATE TRIGGER coupon_reward_terms_immutable BEFORE UPDATE OR DELETE ON coupon FOR EACH ROW EXECUTE FUNCTION commerce_protect_reward_terms(); END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-08-11-gift-configuration-audit',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), LoyaltyGiftModel, [
        'createdByUserId',
        'policyVersion',
      ]);
    },
  },
  {
    name: '2026-10-08-12-commerce-history-references',
    up: async ({ context }) => {
      // Add real database constraints to existing tables. Validation fails visibly on orphaned history;
      // migration never repairs it by deleting rows or guessing owners.
      const references: [string, string, string][] = [
        ['reservation', 'userId', 'user'],
        ['reservation', 'productId', 'product'],
        ['reservation', 'orderId', 'order'],
        ['reservation_payment', 'reservationId', 'reservation'],
        ['reservation_payment', 'confirmedByUserId', 'user'],
        ['reservation_event', 'reservationId', 'reservation'],
        ['reservation_event', 'actorUserId', 'user'],
        ['commerce_policy', 'approvedByUserId', 'user'],
        ['commerce_evidence', 'ownerUserId', 'user'],
        ['commerce_notification', 'userId', 'user'],
        ['loyalty_ledger', 'userId', 'user'],
        ['loyalty_ledger', 'actorUserId', 'user'],
        ['loyalty_claim', 'userId', 'user'],
        ['loyalty_claim', 'reviewedByUserId', 'user'],
        ['loyalty_gift', 'productId', 'product'],
        ['loyalty_gift', 'createdByUserId', 'user'],
        ['loyalty_redemption', 'userId', 'user'],
        ['loyalty_redemption', 'couponId', 'coupon'],
        ['loyalty_redemption', 'giftProductId', 'product'],
        ['loyalty_redemption', 'fulfilledByUserId', 'user'],
        ['order_refund', 'orderId', 'order'],
        ['order_refund', 'actorUserId', 'user'],
        ['coupon', 'ownerUserId', 'user'],
        ['coupon', 'reservedOrderId', 'order'],
      ];
      for (const [table, column, parent] of references) {
        const constraint = `${table}_${column}_history_fk`;
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${constraint}' AND conrelid = '"${table}"'::regclass) THEN ALTER TABLE "${table}" ADD CONSTRAINT "${constraint}" FOREIGN KEY ("${column}") REFERENCES "${parent}"(id) ON UPDATE RESTRICT ON DELETE RESTRICT; END IF; END $$`,
        );
      }
    },
  },
  {
    name: '2026-10-08-13-verified-cod-collection',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), OrderModel, ['requiresCollectionConfirmation']);
      await ensureTables(OrderReceiptModel);
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'order_receipt_immutable') THEN CREATE TRIGGER order_receipt_immutable BEFORE UPDATE OR DELETE ON order_receipt FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_receipt_amount_valid') THEN ALTER TABLE order_receipt ADD CONSTRAINT order_receipt_amount_valid CHECK ("amountVnd" > 0); END IF; IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_receipt_order_history_fk') THEN ALTER TABLE order_receipt ADD CONSTRAINT order_receipt_order_history_fk FOREIGN KEY ("orderId") REFERENCES "order"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_receipt_actor_history_fk') THEN ALTER TABLE order_receipt ADD CONSTRAINT order_receipt_actor_history_fk FOREIGN KEY ("confirmedByUserId") REFERENCES "user"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-08-14-model-return-reasons',
    up: async ({ context }) => {
      for (const reason of ['wrong_item', 'missing_accessories', 'undisclosed_defect', 'shipping_damage']) {
        await context.sequelize.query(`ALTER TYPE "enum_return_item_reason" ADD VALUE IF NOT EXISTS '${reason}'`);
      }
    },
  },
  {
    name: '2026-10-08-15-agreed-support-resolutions',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), ReturnRequestModel, [
        'resolutionVersion',
        'resolutionStatus',
        'resolutionTerms',
        'resolutionInventoryAllocated',
      ]);
      await ensureTables(ReturnEventModel);
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='return_event_immutable') THEN CREATE TRIGGER return_event_immutable BEFORE UPDATE OR DELETE ON return_event FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='return_event_request_history_fk') THEN ALTER TABLE return_event ADD CONSTRAINT return_event_request_history_fk FOREIGN KEY ("returnRequestId") REFERENCES return_request(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='return_event_actor_history_fk') THEN ALTER TABLE return_event ADD CONSTRAINT return_event_actor_history_fk FOREIGN KEY ("actorUserId") REFERENCES "user"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-08-16-support-replacement-history',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), ReturnEventModel, ['productId']);
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='return_event_product_history_fk') THEN ALTER TABLE return_event ADD CONSTRAINT return_event_product_history_fk FOREIGN KEY ("productId") REFERENCES product(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-08-17-buyback-custody-payout-intake',
    up: async ({ context }) => {
      await ensureTables(BuybackRequestModel, BuybackEventModel, BuybackPayoutModel);
      for (const [table, column, parent] of [
        ['buyback_request', 'userId', 'user'],
        ['buyback_request', 'productId', 'product'],
        ['buyback_event', 'buybackRequestId', 'buyback_request'],
        ['buyback_event', 'actorUserId', 'user'],
        ['buyback_payout', 'buybackRequestId', 'buyback_request'],
        ['buyback_payout', 'actorUserId', 'user'],
      ]) {
        const constraint = `${table}_${column}_history_fk`;
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='${constraint}') THEN ALTER TABLE "${table}" ADD CONSTRAINT "${constraint}" FOREIGN KEY ("${column}") REFERENCES "${parent}"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
        );
      }
      for (const table of ['buyback_event', 'buyback_payout']) {
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='${table}_immutable') THEN CREATE TRIGGER ${table}_immutable BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; END $$`,
        );
      }
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='buyback_payout_amount_valid') THEN ALTER TABLE buyback_payout ADD CONSTRAINT buyback_payout_amount_valid CHECK ("amountVnd" > 0); END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-08-18-pawn-custody-and-money',
    up: async ({ context }) => {
      await ensureTables(PawnContractModel, PawnEventModel, PawnPaymentModel);
      for (const [table, column, parent] of [
        ['pawn_contract', 'userId', 'user'],
        ['pawn_contract', 'productId', 'product'],
        ['pawn_event', 'pawnContractId', 'pawn_contract'],
        ['pawn_event', 'actorUserId', 'user'],
        ['pawn_payment', 'pawnContractId', 'pawn_contract'],
        ['pawn_payment', 'actorUserId', 'user'],
      ]) {
        const constraint = `${table}_${column}_history_fk`;
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='${constraint}') THEN ALTER TABLE "${table}" ADD CONSTRAINT "${constraint}" FOREIGN KEY ("${column}") REFERENCES "${parent}"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
        );
      }
      for (const table of ['pawn_event', 'pawn_payment'])
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='${table}_immutable') THEN CREATE TRIGGER ${table}_immutable BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; END $$`,
        );
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='pawn_payment_amount_valid') THEN ALTER TABLE pawn_payment ADD CONSTRAINT pawn_payment_amount_valid CHECK ("amountVnd" > 0 AND "principalVnd" >= 0 AND "interestVnd" >= 0 AND "amountVnd"="principalVnd"+"interestVnd" AND kind IN ('disbursement','redemption')); END IF; END $$`,
      );
      for (const table of ['reservation_payment', 'order_receipt', 'order_refund', 'buyback_payout', 'pawn_payment'])
        await context.sequelize.query(
          `CREATE INDEX IF NOT EXISTS ${table}_bank_reference_lookup ON ${table} (UPPER("externalReference"))`,
        );
    },
  },
  {
    name: '2026-10-08-19-archive-mismatched-demo-media',
    up: async ({ context }) => {
      // Keep prior merchandise, images and order snapshots intact; this verified mismatch must not remain for sale.
      await context.sequelize.query(
        `UPDATE product SET "isArchived"=TRUE WHERE sku='MU-UNICORN-CUSTOM' AND "imageUrl"='/images/catalog/gundam-unicorn.webp'`,
      );
    },
  },
  {
    name: '2026-10-08-20-archive-legacy-apparel-catalog',
    up: async ({ context }) => {
      // The original catalog used this apparel CDN. Retain every row and historical snapshot.
      await context.sequelize.query(
        `UPDATE product SET "isArchived"=TRUE, "isFeatured"=FALSE WHERE "imageUrl" LIKE 'https://images.asos-media.com/%'`,
      );
    },
  },
  {
    name: '2026-10-08-21-private-partner-verification',
    up: async ({ context }) => {
      await ensureTables(PartnerProfileModel, PartnerEventModel);
      for (const [table, column, parent] of [
        ['partner_profile', 'userId', 'user'],
        ['partner_event', 'partnerId', 'partner_profile'],
        ['partner_event', 'actorUserId', 'user'],
      ]) {
        const constraint = `${table}_${column}_history_fk`;
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='${constraint}') THEN ALTER TABLE "${table}" ADD CONSTRAINT "${constraint}" FOREIGN KEY ("${column}") REFERENCES "${parent}"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
        );
      }
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='partner_event_immutable') THEN CREATE TRIGGER partner_event_immutable BEFORE UPDATE OR DELETE ON partner_event FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-08-22-partner-catalog-ownership',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), ProductModel, [
        'partnerId',
        'listingStatus',
        'listingVersion',
      ]);
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='product_partnerId_history_fk') THEN ALTER TABLE product ADD CONSTRAINT "product_partnerId_history_fk" FOREIGN KEY ("partnerId") REFERENCES partner_profile(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-08-23-partner-listing-moderation',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), ProductModel, [
        'listingRequestKey',
        'listingRequestDigest',
        'dispatchDays',
      ]);
      await ensureTables(PartnerMediaModel, PartnerListingEventModel);
      await context.sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS product_partner_request_unique ON product ("partnerId","listingRequestKey") WHERE "partnerId" IS NOT NULL`,
      );
      for (const [table, column, parent] of [
        ['partner_media', 'ownerUserId', 'user'],
        ['partner_listing_event', 'productId', 'product'],
        ['partner_listing_event', 'partnerId', 'partner_profile'],
        ['partner_listing_event', 'actorUserId', 'user'],
      ]) {
        const constraint = `${table}_${column}_history_fk`;
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='${constraint}') THEN ALTER TABLE "${table}" ADD CONSTRAINT "${constraint}" FOREIGN KEY ("${column}") REFERENCES "${parent}"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
        );
      }
      for (const table of ['partner_media', 'partner_listing_event'])
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='${table}_immutable') THEN CREATE TRIGGER ${table}_immutable BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; END $$`,
        );
    },
  },
  {
    name: '2026-10-08-24-partner-guarantee-ledger',
    up: async ({ context }) => {
      await ensureTables(PartnerGuaranteeModel, PartnerGuaranteePaymentModel);
      for (const [table, column, parent] of [
        ['partner_guarantee', 'productId', 'product'],
        ['partner_guarantee', 'partnerId', 'partner_profile'],
        ['partner_guarantee', 'actorUserId', 'user'],
        ['partner_guarantee_payment', 'guaranteeId', 'partner_guarantee'],
        ['partner_guarantee_payment', 'actorUserId', 'user'],
      ]) {
        const constraint = table + '_' + column + '_history_fk';
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='${constraint}') THEN ALTER TABLE "${table}" ADD CONSTRAINT "${constraint}" FOREIGN KEY ("${column}") REFERENCES "${parent}"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
        );
      }
      for (const table of ['partner_guarantee', 'partner_guarantee_payment'])
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='${table}_immutable') THEN CREATE TRIGGER ${table}_immutable BEFORE UPDATE OR DELETE ON ${table} FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; END $$`,
        );
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='partner_guarantee_amount_valid') THEN ALTER TABLE partner_guarantee ADD CONSTRAINT partner_guarantee_amount_valid CHECK ("productValueVnd">0 AND "requiredVnd">0 AND "listingVersion">0); END IF; END $$`,
      );
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='partner_guarantee_payment_amount_valid') THEN ALTER TABLE partner_guarantee_payment ADD CONSTRAINT partner_guarantee_payment_amount_valid CHECK ("amountVnd">0 AND kind IN ('receipt','refund')); END IF; END $$`,
      );
      await context.sequelize.query(
        `CREATE INDEX IF NOT EXISTS partner_guarantee_payment_bank_reference_lookup ON partner_guarantee_payment (UPPER("externalReference"))`,
      );
    },
  },
  {
    name: '2026-10-09-25-partner-bank-review',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), PartnerProfileModel, ['pendingBankChange']);
    },
  },
  {
    name: '2026-10-09-26-customer-discovery-tools',
    up: async ({ context }) => {
      await ensureTables(CustomerAddressModel, RestockSubscriptionModel);
      for (const [table, column, parent] of [
        ['customer_address', 'userId', 'user'],
        ['restock_subscription', 'userId', 'user'],
        ['restock_subscription', 'productId', 'product'],
      ]) {
        const constraint = `${table}_${column}_history_fk`;
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='${constraint}') THEN ALTER TABLE "${table}" ADD CONSTRAINT "${constraint}" FOREIGN KEY ("${column}") REFERENCES "${parent}"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
        );
      }
    },
  },
  {
    name: '2026-10-09-27-pawn-disposal-accounting',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), PawnContractModel, [
        'disposalStatement',
        'disposalSettledAt',
      ]);
      await ensureColumns(context.sequelize.getQueryInterface(), OrderRefundModel, ['lineRefunds']);
      await ensureTables(PawnDisposalEntryModel);
      for (const [column, parent] of [
        ['pawnContractId', 'pawn_contract'],
        ['actorUserId', 'user'],
        ['orderItemId', 'order_item'],
        ['receiptId', 'order_receipt'],
      ]) {
        const constraint = `pawn_disposal_entry_${column}_history_fk`;
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='${constraint}') THEN ALTER TABLE pawn_disposal_entry ADD CONSTRAINT "${constraint}" FOREIGN KEY ("${column}") REFERENCES "${parent}"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
        );
      }
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='pawn_disposal_entry_immutable') THEN CREATE TRIGGER pawn_disposal_entry_immutable BEFORE UPDATE OR DELETE ON pawn_disposal_entry FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='pawn_disposal_entry_amount_valid') THEN ALTER TABLE pawn_disposal_entry ADD CONSTRAINT pawn_disposal_entry_amount_valid CHECK ("costsVnd">=0 AND ((kind='sale' AND "amountVnd">=0 AND "orderItemId" IS NOT NULL AND "receiptId" IS NOT NULL AND statement IS NOT NULL AND "externalReference" IS NULL) OR (kind='sale_revision' AND "costsVnd"=0 AND "orderItemId" IS NOT NULL AND "receiptId" IS NOT NULL AND statement IS NOT NULL AND "externalReference" IS NULL) OR (kind IN ('repayment','surplus') AND "amountVnd">0 AND "costsVnd"=0 AND "orderItemId" IS NULL AND "receiptId" IS NULL AND "externalReference" IS NOT NULL))); END IF; END $$`,
      );
      await context.sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS pawn_disposal_original_sale_unique ON pawn_disposal_entry ("orderItemId") WHERE kind='sale'`,
      );
      await context.sequelize.query(
        `CREATE INDEX IF NOT EXISTS pawn_disposal_entry_bank_reference_lookup ON pawn_disposal_entry (UPPER("externalReference"))`,
      );
    },
  },
  {
    name: '2026-10-11-28-product-source',
    up: async () => {
      // Provenance of the third-party mecha catalog (`yarn catalog:import` fills it on an existing database).
      await ensureTables(ProductSourceModel);
    },
  },
  {
    name: '2026-10-11-29-checkout-prepayment',
    up: async ({ context }) => {
      // Checkout payment plans: a deposit of at least 10% or full payment, verified before shipping (src/shared/payment.ts).
      await ensureColumns(context.sequelize.getQueryInterface(), OrderModel, ['paymentPlan', 'upfrontDueVnd']);
      await ensureTables(OrderPrepaymentModel);
      for (const [column, parent] of [
        ['orderId', 'order'],
        ['actorUserId', 'user'],
      ]) {
        const constraint = `order_prepayment_${column}_history_fk`;
        await context.sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='${constraint}') THEN ALTER TABLE order_prepayment ADD CONSTRAINT "${constraint}" FOREIGN KEY ("${column}") REFERENCES "${parent}"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
        );
      }
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='order_prepayment_immutable') THEN CREATE TRIGGER order_prepayment_immutable BEFORE UPDATE OR DELETE ON order_prepayment FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='order_prepayment_amount_valid') THEN ALTER TABLE order_prepayment ADD CONSTRAINT order_prepayment_amount_valid CHECK ("amountVnd" > 0 AND kind IN ('receipt','refund')); END IF; IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='order_upfront_due_valid') THEN ALTER TABLE "order" ADD CONSTRAINT order_upfront_due_valid CHECK ("upfrontDueVnd" >= 0 AND "upfrontDueVnd" <= total AND ("paymentPlan" IS NULL OR "paymentPlan" IN ('deposit','full'))); END IF; END $$`,
      );
      await context.sequelize.query(
        'CREATE INDEX IF NOT EXISTS order_prepayment_bank_reference_lookup ON order_prepayment (UPPER("externalReference"))',
      );
    },
  },
  {
    name: '2026-10-11-30-pawn-sale-prepayment',
    up: async ({ context }) => {
      // A pawn disposal sale paid in full upfront is evidenced by its verified prepayment instead of a COD receipt.
      await ensureColumns(context.sequelize.getQueryInterface(), PawnDisposalEntryModel, ['prepaymentId']);
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='pawn_disposal_entry_prepaymentId_history_fk') THEN ALTER TABLE pawn_disposal_entry ADD CONSTRAINT "pawn_disposal_entry_prepaymentId_history_fk" FOREIGN KEY ("prepaymentId") REFERENCES order_prepayment(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
      );
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='pawn_disposal_entry_amount_valid_v2') THEN ALTER TABLE pawn_disposal_entry DROP CONSTRAINT IF EXISTS pawn_disposal_entry_amount_valid; ALTER TABLE pawn_disposal_entry ADD CONSTRAINT pawn_disposal_entry_amount_valid_v2 CHECK ("costsVnd">=0 AND ((kind='sale' AND "amountVnd">=0 AND "orderItemId" IS NOT NULL AND ("receiptId" IS NOT NULL OR "prepaymentId" IS NOT NULL) AND statement IS NOT NULL AND "externalReference" IS NULL) OR (kind='sale_revision' AND "costsVnd"=0 AND "orderItemId" IS NOT NULL AND ("receiptId" IS NOT NULL OR "prepaymentId" IS NOT NULL) AND statement IS NOT NULL AND "externalReference" IS NULL) OR (kind IN ('repayment','surplus') AND "amountVnd">0 AND "costsVnd"=0 AND "orderItemId" IS NULL AND "receiptId" IS NULL AND "prepaymentId" IS NULL AND "externalReference" IS NOT NULL))); END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-16-31-deposit-delivery-vouchers-buyback-v2',
    up: async ({ context }) => {
      // Deposit orders with SPX/in-person delivery, voucher rules 4.0 and buyback pricing 2.0 (docs/business/).
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureColumns(queryInterface, OrderModel, [
        'fulfillmentMethod',
        'shippingFeePayer',
        'estimatedShippingFeeVnd',
        'meeting',
        'handoverCode',
      ]);
      await ensureColumns(queryInterface, CouponModel, [
        'kind',
        'profitGuard',
        'eligibleSkus',
        'excludedSkus',
        'cartType',
        'budgetVnd',
        'budgetUsedVnd',
        'isPublic',
        'templateId',
        'remindersSent',
      ]);
      await ensureColumns(queryInterface, BuybackRequestModel, [
        'referenceProductId',
        'declaredIssues',
        'estimate',
        'inspectedIssues',
        'comparison',
        'evidenceRequest',
        'reviewRequest',
      ]);
      await ensureTables(
        OrderShipmentModel,
        OrderShipmentEventModel,
        AdminAlertModel,
        NotificationDeliveryModel,
        PromotionAuditModel,
      );
      // Verified top-ups: several per order; still one receipt and at most one refund.
      await context.sequelize.query('DROP INDEX IF EXISTS order_prepayment_order_kind');
      await context.sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS order_prepayment_order_kind_once ON order_prepayment ("orderId", kind) WHERE kind IN ('receipt','refund')`,
      );
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='order_prepayment_amount_valid_v2') THEN ALTER TABLE order_prepayment DROP CONSTRAINT IF EXISTS order_prepayment_amount_valid; ALTER TABLE order_prepayment ADD CONSTRAINT order_prepayment_amount_valid_v2 CHECK ("amountVnd" > 0 AND kind IN ('receipt','topup','refund')); END IF; END $$`,
      );
      // One active waybill per order; carrier events are append-only.
      await context.sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS order_shipment_one_active ON order_shipment ("orderId") WHERE status NOT IN ('CANCELLED','RETURNED')`,
      );
      await context.sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='order_shipment_event_immutable') THEN CREATE TRIGGER order_shipment_event_immutable BEFORE UPDATE OR DELETE ON order_shipment_event FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='promotion_audit_immutable') THEN CREATE TRIGGER promotion_audit_immutable BEFORE UPDATE OR DELETE ON promotion_audit FOR EACH ROW EXECUTE FUNCTION commerce_reject_ledger_mutation(); END IF; IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='order_shipment_amounts_valid') THEN ALTER TABLE order_shipment ADD CONSTRAINT order_shipment_amounts_valid CHECK ("codAmountVnd" >= 0 AND "shippingFeeVnd" >= 0 AND "productBalanceVnd" >= 0); END IF; IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='coupon_budget_valid') THEN ALTER TABLE coupon ADD CONSTRAINT coupon_budget_valid CHECK ("budgetUsedVnd" >= 0 AND ("budgetVnd" IS NULL OR "budgetUsedVnd" <= "budgetVnd")); END IF; END $$`,
      );
    },
  },
  {
    name: '2026-10-17-32-ghn-delivery-payos',
    up: async ({ context }) => {
      // GHN replaces SPX (two-level addresses, fee in the order total) and payOS takes online upfront payments.
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureColumns(queryInterface, OrderModel, ['provinceId', 'wardId', 'latitude', 'longitude']);
      await ensureColumns(queryInterface, OrderShipmentModel, ['carrierStatus', 'expectedDeliveryAt', 'lastSyncedAt']);
      await ensureColumns(queryInterface, OrderShipmentEventModel, ['carrierStatus']);
      await ensureTables(OrderPaymentLinkModel);
      await context.sequelize.query('ALTER TABLE order_shipment ALTER COLUMN "createdByUserId" DROP NOT NULL');
      await context.sequelize.query(
        `UPDATE "order" SET "fulfillmentMethod"='COURIER_COD' WHERE "fulfillmentMethod"='SPX_COD'`,
      );
    },
  },
  {
    name: '2026-10-18-33-superai-checkout-sessions',
    up: async ({ context }) => {
      // SuperAI replaces GHN (three-level area codes, cheapest carrier), and online checkouts create the order only
      // after payOS confirms the payment (checkout_session); saved addresses keep the structured courier address.
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureTables(CheckoutSessionModel);
      await ensureColumns(queryInterface, OrderModel, ['provinceCode', 'districtCode', 'communeCode', 'shippingQuote']);
      await ensureColumns(queryInterface, OrderPaymentLinkModel, [
        'checkoutSessionId',
        'qrCode',
        'bankBin',
        'accountNumber',
        'accountName',
        'description',
      ]);
      await ensureColumns(queryInterface, CustomerAddressModel, ['delivery']);
      await ensureColumns(queryInterface, OrderShipmentModel, ['carrierId', 'carrierName', 'carrierCode']);
      await context.sequelize.query('ALTER TABLE order_payment_link ALTER COLUMN "orderId" DROP NOT NULL');
      await context.sequelize.query(
        `CREATE INDEX IF NOT EXISTS order_payment_link_checkout_session_id ON order_payment_link ("checkoutSessionId")`,
      );
      await context.sequelize.query(`ALTER TABLE order_shipment ALTER COLUMN carrier SET DEFAULT 'SUPERAI'`);
    },
  },
  {
    name: '2026-10-18-34-cancellation-reasons-deposit-amount',
    up: async ({ context }) => {
      // Every cancellation records its reason (customer requests for paid orders), and a checkout session knows its
      // single deposit amount (10% or full only).
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureColumns(queryInterface, CheckoutSessionModel, ['depositAmountVnd']);
      // Products get a public UUID and an SEO slug (unique); existing rows are filled before the constraints apply.
      const productColumns = await queryInterface.describeTable('product');
      if (!('uuid' in productColumns)) {
        await context.sequelize.query('ALTER TABLE product ADD COLUMN "uuid" UUID');
        await context.sequelize.query('UPDATE product SET "uuid" = gen_random_uuid() WHERE "uuid" IS NULL');
        await context.sequelize.query('ALTER TABLE product ALTER COLUMN "uuid" SET NOT NULL');
        await context.sequelize.query('CREATE UNIQUE INDEX IF NOT EXISTS product_uuid_key ON product ("uuid")');
      }
      if (!('slug' in productColumns)) {
        await context.sequelize.query('ALTER TABLE product ADD COLUMN "slug" VARCHAR(120)');
        const [rows] = (await context.sequelize.query('SELECT id, name, "uuid" FROM product ORDER BY id')) as [
          { id: number; name: string; uuid: string }[],
          unknown,
        ];
        const used = new Set<string>();
        for (const row of rows) {
          const base = slugify(row.name) || 'mo-hinh';
          const slug = used.has(base) ? `${base.slice(0, 110)}-${row.uuid.slice(0, 6)}` : base;
          used.add(slug);
          await context.sequelize.query('UPDATE product SET slug = :slug WHERE id = :id', {
            replacements: { slug, id: row.id },
          });
        }
        await context.sequelize.query('ALTER TABLE product ALTER COLUMN slug SET NOT NULL');
        await context.sequelize.query('CREATE UNIQUE INDEX IF NOT EXISTS product_slug_key ON product (slug)');
      }
      await ensureColumns(queryInterface, OrderModel, [
        'cancelReason',
        'cancelNote',
        'cancelledBy',
        'cancelledAt',
        'cancelRequest',
      ]);
    },
  },
  {
    name: '2026-10-19-35-shipment-print-batches',
    up: async ({ context }) => {
      // End-of-day label printing: print batches and, per waybill, when its label was printed.
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureTables(ShipmentPrintBatchModel);
      await ensureColumns(queryInterface, OrderShipmentModel, ['labelPrintedAt', 'printBatchId', 'printCount']);
    },
  },
  {
    name: '2026-10-19-36-stock-holds-payment-deadline',
    up: async ({ context }) => {
      // Checkout sessions hold stock while their QR is open; unpaid orders get a payment deadline.
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureColumns(queryInterface, CheckoutSessionModel, ['stockHolds', 'holdReleasedAt']);
      await ensureColumns(queryInterface, OrderModel, ['paymentDueAt']);
    },
  },
  {
    name: '2026-10-19-37-merge-duplicate-addresses',
    up: async () => {
      // The address book and paid checkouts used to save the same address twice; keep the most recent row of each.
      const rows = await CustomerAddressModel.findAll({
        order: [
          ['userId', 'ASC'],
          ['updatedAt', 'DESC'],
          ['id', 'DESC'],
        ],
      });
      const kept = new Map<string, CustomerAddressModel>();
      for (const row of rows) {
        const key = `${row.userId}:${savedAddressKey(row.shipping, row.delivery)}`;
        const keep = kept.get(key);
        if (!keep) {
          kept.set(key, row);
          continue;
        }
        if (!keep.delivery && row.delivery) await keep.update({ delivery: row.delivery });
        await row.destroy();
      }
    },
  },
  {
    name: '2026-10-20-auth-recovery-google',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), UserModel, ['googleSubject', 'sessionVersion']);
      await context.sequelize.query(
        'CREATE UNIQUE INDEX IF NOT EXISTS user_google_subject_key ON "user" ("googleSubject")',
      );
    },
  },
  {
    name: '2026-10-20-store-sale-campaigns',
    up: async ({ context }) => {
      await ensureTables(SaleCampaignModel);
      await ensureColumns(context.sequelize.getQueryInterface(), ProductModel, [
        'pricingReferenceMemberVnd',
        'pricingIssueCount',
        'buybackPriceVnd',
      ]);
      // Derive metadata from real existing public R; do not rewrite historical prices or actual acquisition cost.
      // Known defects need an inspected issue count, so those records remain pending appraisal.
      await context.sequelize.query(`
        WITH reference AS (
          SELECT id, (price - ROUND(price::numeric / 10)::integer) AS s
          FROM product WHERE "partnerId" IS NULL AND "pricingReferenceMemberVnd" IS NULL
            AND COALESCE(jsonb_array_length(defects), 0) = 0
        ), offers AS (
          SELECT id, s, s - CASE
            WHEN s <= 500000 THEN 100000 WHEN s <= 1000000 THEN 150000
            WHEN s <= 1500000 THEN 200000 WHEN s <= 2000000 THEN 300000
            WHEN s <= 3000000 THEN 400000 ELSE 500000 END AS b
          FROM reference WHERE s BETWEEN 1 AND 5000000
        )
        UPDATE product p SET "pricingReferenceMemberVnd" = o.s, "pricingIssueCount" = 0, "buybackPriceVnd" = o.b
        FROM offers o WHERE p.id = o.id AND o.b > 0
      `);
    },
  },
  {
    name: '2026-10-20-38-package-optimizer',
    up: async ({ context }) => {
      // Package optimizer: product packing sizes, the carton catalog, package plans, and several waybills per order
      // (one per parcel) instead of one.
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureColumns(queryInterface, ProductModel, ['packaging']);
      await ensureTables(ShippingCartonModel, OrderPackagePlanModel);
      await ShippingCartonModel.seedData();
      await ensureColumns(queryInterface, OrderShipmentModel, ['packagePlanId', 'parcelIndex', 'parcelCount']);
      await context.sequelize.query('DROP INDEX IF EXISTS order_shipment_one_active');
      await context.sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS order_shipment_one_active_parcel ON order_shipment ("orderId", "parcelIndex") WHERE status NOT IN ('CANCELLED','RETURNED')`,
      );
    },
  },
  {
    name: '2026-10-20-39-cancellation-fee',
    up: async ({ context }) => {
      // A customer who gives up a paid order forfeits 50% of the deposit: the amount kept is recorded on the order.
      await ensureColumns(context.sequelize.getQueryInterface(), OrderModel, ['cancellationFeeVnd']);
    },
  },
  {
    name: '2026-10-21-40-promotions-hub',
    up: async ({ context }) => {
      // Stacked benefits (discount + free-shipping code + points), voucher drops saved to the wallet, tier-only codes.
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureColumns(queryInterface, CouponModel, [
        'benefitType',
        'maxShippingVnd',
        'requiresClaim',
        'claimLimit',
        'claimedCount',
        'minTier',
      ]);
      await ensureColumns(queryInterface, OrderModel, ['freeshipCode', 'shippingDiscountVnd', 'pointsUsed']);
      await ensureTables(VoucherClaimModel);
    },
  },
  {
    name: '2026-10-23-41-buyback-table-v5',
    up: async ({ context }) => {
      // Owner rules v5.0 (2026-10-20): base deductions 100k/200k/250k/350k/450k/500k by reference S (buyback-pricing.ts).
      // Recompute the derived catalogue buyback price; a formula that is no longer positive goes back to appraisal.
      // Prices and actual acquisition cost are not touched. Running it again changes nothing.
      await context.sequelize.query(`
        WITH offers AS (
          SELECT id, "pricingReferenceMemberVnd" - CASE
            WHEN "pricingReferenceMemberVnd" <= 500000 THEN 100000 WHEN "pricingReferenceMemberVnd" <= 1000000 THEN 200000
            WHEN "pricingReferenceMemberVnd" <= 1500000 THEN 250000 WHEN "pricingReferenceMemberVnd" <= 2000000 THEN 350000
            WHEN "pricingReferenceMemberVnd" <= 3000000 THEN 450000 ELSE 500000 END
            - 50000 * COALESCE("pricingIssueCount", 0) AS b
          FROM product WHERE "pricingReferenceMemberVnd" BETWEEN 1 AND 5000000
        )
        UPDATE product p SET "buybackPriceVnd" = CASE WHEN o.b > 0 THEN o.b ELSE NULL END
        FROM offers o WHERE p.id = o.id AND p."buybackPriceVnd" IS DISTINCT FROM (CASE WHEN o.b > 0 THEN o.b ELSE NULL END)
      `);
    },
  },
  {
    name: '2026-10-23-42-catalog-owner-defaults',
    up: async ({ context }) => {
      // The owner's workbook "Danh mục 6 hãng" (2026-10-22): the default box and weight of each manufacturer code, and
      // the real buy-in and member price of CD-01. A box only fills an empty `packaging`; the price only replaces the
      // researched estimate the seed wrote (a price or cost staff changed is kept). Running it again changes nothing.
      await context.sequelize.transaction(async (transaction) => {
        const keys = new Map(
          (await ProductSourceModel.findAll({ attributes: ['catalogKey', 'productId'], transaction })).map((source) => [
            source.catalogKey,
            source.productId,
          ]),
        );
        for (const entry of loadCatalogEntries()) {
          const owner = ownerCatalogValues(entry),
            productId = keys.get(entry.id);
          if (!owner || !productId) continue;
          // Only the columns this migration reads: later migrations add columns an older database does not have yet.
          const product = await ProductModel.findByPk(productId, {
            attributes: ['id', 'partnerId', 'packaging', 'price', 'importPrice'],
            transaction,
            lock: transaction.LOCK.UPDATE,
          });
          if (!product || product.partnerId) continue;
          if (!product.packaging) await product.update({ packaging: owner.packaging }, { transaction });
          const estimate = estimatedPricing(entry);
          if (owner.pricing && product.price === estimate.price && product.importPrice === estimate.importPrice) {
            await product.update(owner.pricing, { transaction });
            await PromotionAuditModel.create(
              {
                actorUserId: null,
                entityType: 'product_pricing',
                entityId: product.id,
                action: 'owner_catalog',
                oldValue: { listPriceVnd: estimate.price, actualCostVnd: estimate.importPrice },
                newValue: {
                  referenceMemberVnd: owner.pricing.pricingReferenceMemberVnd,
                  buybackPriceVnd: owner.pricing.buybackPriceVnd,
                  listPriceVnd: owner.pricing.price,
                  actualCostVnd: owner.pricing.importPrice,
                  issues: 0,
                },
              },
              { transaction },
            );
          }
        }
      });
    },
  },
  {
    name: '2026-10-23-43-pricing-approvals-and-reconciliation',
    up: async () => {
      // Approved list prices and cost profiles (proposed by one admin, approved by another) and the nightly promotion
      // reconciliation. Nothing is backfilled: no price or cost is approved by a migration.
      await ensureTables(ProductCostProfileModel, ProductPriceApprovalModel, PromotionReconciliationModel);
    },
  },
  {
    name: '2026-10-25-44-product-conditions',
    up: async ({ context }) => {
      // One model in several conditions (condition options under a main listing), what an incomplete unit lacks and a
      // condition note; grade and series are no longer kept; a product may stay uncategorized; the received date
      // ("Ngày nhập") defaults to the day the product was added.
      const queryInterface = context.sequelize.getQueryInterface();
      await ensureColumns(queryInterface, ProductModel, ['missingAccessories', 'conditionNote', 'parentProductId']);
      const columns = await queryInterface.describeTable('product');
      for (const column of ['grade', 'series'])
        if (column in columns) await queryInterface.removeColumn('product', column);
      await context.sequelize.query('ALTER TABLE product ALTER COLUMN "categoryId" DROP NOT NULL');
      await context.sequelize.query('UPDATE product SET "productionDate" = "createdAt" WHERE "productionDate" IS NULL');
    },
  },
  {
    name: '2026-10-25-45-owner-catalog',
    up: async ({ context }) => {
      // The owner's workbook "Danh mục 6 hãng" exported on 2026-10-25 is the shop's whole own catalogue: its names,
      // scale, box and weight, buy-in B, selling price S (R by the catalogue formula), stock, condition and received date
      // replace what the researched seed estimated; every other shop-owned product is retired (OwnerCatalog.ts). A
      // development seed in this process already wrote the catalogue, with its demo stock and history: it is kept.
      if (ownerCatalogSeeded()) return;
      // The sync writes the price-approval columns of 2026-10-25-47 (added here first; that migration adds them too).
      await ensureColumns(context.sequelize.getQueryInterface(), ProductModel, [
        'targetPriceApprovedAt',
        'targetPriceApprovedByUserId',
        'listPriceVerified',
      ]);
      await context.sequelize.transaction((transaction) => syncOwnerCatalog(loadOwnerCatalog(), transaction));
    },
  },
  {
    name: '2026-10-25-46-purge-legacy-apparel',
    up: async ({ context }) => {
      // The owner asked for everything of the former clothing shop to be gone: its products (sized, gendered or with
      // asos images) with every order, receipt, return, review and stock import that refers to them, its categories,
      // and the clothing-only columns (product gender and sizes, order line and wishlist sizes, the "wrong size" return
      // reason). Model orders, customers and the shop's catalogue are kept.
      const { sequelize } = context;
      const queryInterface = sequelize.getQueryInterface();
      await sequelize.transaction(async (transaction) => {
        const product = await queryInterface.describeTable('product');
        const legacy = [
          `"imageUrl" LIKE 'https://images.asos-media.com/%'`,
          ...('gender' in product ? [`gender::text <> 'unisex'`] : []),
          ...('availableSizes' in product ? [`jsonb_array_length("availableSizes") > 0`] : []),
        ].join(' OR ');
        const select = (sql: string) =>
          sequelize
            .query<{ id: number }>(sql, { type: QueryTypes.SELECT, transaction })
            .then((rows) => rows.map((row) => row.id));
        const products = await select(`SELECT id FROM product WHERE "partnerId" IS NULL AND (${legacy})`);
        if (products.length > 0) {
          const list = products.join(',');
          // Whole orders and receipts: a document is not kept with some of its lines removed.
          const orders = await select(`SELECT DISTINCT "orderId" AS id FROM order_item WHERE "productId" IN (${list})`);
          const imports = await select(
            `SELECT DISTINCT "stockImportId" AS id FROM stock_import_item WHERE "productId" IN (${list})`,
          );
          const deleted = await purgeRows(
            sequelize,
            { order: orders, stock_import: imports, product: products },
            transaction,
          );
          Logger.INFO(`Legacy apparel purged: ${JSON.stringify(deleted)}.`);
        }
        const kept = CATEGORIES.map((category) => `'${category.slug}'`).join(',');
        await sequelize.query(
          `DELETE FROM category c WHERE c.slug NOT IN (${kept}) AND NOT EXISTS (SELECT 1 FROM product p WHERE p."categoryId" = c.id)`,
          { transaction },
        );
        // The agent's views read the columns changed below; they are recreated after the migrations.
        const views = await sequelize.query<{ name: string }>(
          `SELECT viewname AS name FROM pg_views WHERE schemaname = 'analytics'`,
          { type: QueryTypes.SELECT, transaction },
        );
        for (const view of views)
          await sequelize.query(`DROP VIEW IF EXISTS analytics."${view.name}" CASCADE`, { transaction });
        if ('gender' in product) await queryInterface.removeColumn('product', 'gender', { transaction });
        if ('availableSizes' in product)
          await queryInterface.removeColumn('product', 'availableSizes', { transaction });
        await sequelize.query('DROP TYPE IF EXISTS enum_product_gender', { transaction });
        if ('size' in (await queryInterface.describeTable('order_item')))
          await queryInterface.removeColumn('order_item', 'size', { transaction });
        if ('size' in (await queryInterface.describeTable('wishlist_item'))) {
          await sequelize.query(
            `DELETE FROM wishlist_item w USING wishlist_item k
              WHERE w."userId" = k."userId" AND w."productId" = k."productId" AND w.id > k.id`,
            { transaction },
          );
          await queryInterface.removeColumn('wishlist_item', 'size', { transaction });
        }
        await sequelize.query(
          'CREATE UNIQUE INDEX IF NOT EXISTS wishlist_item_user_id_product_id ON wishlist_item ("userId", "productId")',
          { transaction },
        );
        const [sized] = await sequelize.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
            WHERE t.typname = 'enum_return_item_reason' AND e.enumlabel = 'wrong_size'`,
          { type: QueryTypes.SELECT, transaction },
        );
        if (sized.n > 0) {
          await sequelize.query(`ALTER TYPE enum_return_item_reason RENAME TO enum_return_item_reason_old`, {
            transaction,
          });
          await sequelize.query(
            `CREATE TYPE enum_return_item_reason AS ENUM (${RETURN_REASONS.map((reason) => `'${reason}'`).join(', ')})`,
            { transaction },
          );
          await sequelize.query(
            `ALTER TABLE return_item ALTER COLUMN reason TYPE enum_return_item_reason
               USING (CASE WHEN reason::text = 'wrong_size' THEN 'other' ELSE reason::text END)::enum_return_item_reason`,
            { transaction },
          );
          await sequelize.query('DROP TYPE enum_return_item_reason_old', { transaction });
        }
      });
    },
  },
  {
    name: '2026-10-25-47-target-price-and-b17',
    up: async ({ context }) => {
      // Owner rule of 2026-10-25 (docs/business/source/vi/buyback-17-percent-specification.md): staff set a target
      // selling price S, approved by an admin; the buy-back reference is B17 = ROUND(0.17 × S) at every price; the
      // price charged is a real list price R approved with its proof, else S. The former list price R = S ÷ 0.9 was
      // derived, never published: a shop product whose price is not an approved record goes back to S (no member or
      // voucher code on top until a real R is approved). No S is approved by a migration. Running it again changes
      // nothing.
      const { sequelize } = context;
      await ensureColumns(sequelize.getQueryInterface(), ProductModel, [
        'targetPriceApprovedAt',
        'targetPriceApprovedByUserId',
        'listPriceVerified',
      ]);
      await sequelize.transaction(async (transaction) => {
        const approved = new Set(
          (await ProductPriceApprovalModel.findAll({ where: { status: 'APPROVED' }, transaction })).map(
            (row) => `${row.productId}:${row.listPriceVnd}`,
          ),
        );
        const products = await ProductModel.findAll({
          attributes: [
            'id',
            'price',
            'pricingReferenceMemberVnd',
            'pricingIssueCount',
            'buybackPriceVnd',
            'listPriceVerified',
          ],
          where: { partnerId: null },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        for (const product of products) {
          const target = product.pricingReferenceMemberVnd;
          const verified = approved.has(`${product.id}:${product.price}`);
          const values = {
            listPriceVerified: verified,
            ...(target && target > 0
              ? { buybackPriceVnd: b17(target), pricingIssueCount: 0, ...(verified ? {} : { price: target }) }
              : {}),
          };
          const oldValue = {
            listPriceVnd: product.price,
            buybackPriceVnd: product.buybackPriceVnd,
            listPriceVerified: product.listPriceVerified,
          };
          product.set(values);
          if (!product.changed()) continue;
          await product.save({ transaction });
          await PromotionAuditModel.create(
            {
              actorUserId: null,
              entityType: 'product_pricing',
              entityId: product.id,
              action: 'target_price_rule',
              oldValue,
              newValue: {
                referenceMemberVnd: target,
                listPriceVnd: product.price,
                buybackPriceVnd: product.buybackPriceVnd,
                listPriceVerified: product.listPriceVerified,
              },
            },
            { transaction },
          );
        }
      });
    },
  },
  {
    name: '2026-10-25-48-listing-qc-and-trade',
    up: async ({ context }) => {
      // Owner specification of 2026-10-25, §9 and §12-§13: the pre-listing QC review of a bought-back unit, a trade's
      // shop item and quote revision on its request, and who paid whom in a settlement (a trade's positive difference
      // is paid by the customer). Existing payouts are the shop's.
      const { sequelize } = context;
      const queryInterface = sequelize.getQueryInterface();
      await ensureTables(ListingQcReviewModel);
      await ensureColumns(queryInterface, BuybackRequestModel, ['tradeProductId', 'tradeQuote']);
      await ensureColumns(queryInterface, BuybackPayoutModel, ['direction']);
      for (const [table, column, parent] of [
        ['listing_qc_review', 'buybackRequestId', 'buyback_request'],
        ['listing_qc_review', 'productId', 'product'],
        ['listing_qc_review', 'reviewerUserId', 'user'],
        ['buyback_request', 'tradeProductId', 'product'],
      ]) {
        const constraint = `${table}_${column}_history_fk`;
        await sequelize.query(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='${constraint}') THEN ALTER TABLE "${table}" ADD CONSTRAINT "${constraint}" FOREIGN KEY ("${column}") REFERENCES "${parent}"(id) ON DELETE RESTRICT ON UPDATE RESTRICT; END IF; END $$`,
        );
      }
      await sequelize.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='buyback_payout_direction_valid') THEN ALTER TABLE buyback_payout ADD CONSTRAINT buyback_payout_direction_valid CHECK (direction IN ('shop_pays', 'customer_pays')); END IF; END $$`,
      );
    },
  },
  // Numbered 47 on its own branch, in parallel with the two above, and already recorded under this name: kept as is.
  {
    name: '2026-10-25-47-admin-direct-sales',
    up: async ({ context: { sequelize } }) => {
      await ensureColumns(sequelize.getQueryInterface(), OrderModel, [
        'salesChannel',
        'createdByUserId',
        'directSale',
        'directSaleKey',
      ]);
      await sequelize.query('ALTER TABLE "order" ALTER COLUMN "userId" DROP NOT NULL');
      await sequelize.query(
        'CREATE UNIQUE INDEX IF NOT EXISTS order_direct_sale_key ON "order" ("directSaleKey") WHERE "directSaleKey" IS NOT NULL',
      );
    },
  },
  {
    name: '2026-10-25-49-product-condition-types',
    up: async ({ context }) => {
      // Conditions become a list the owner extends in Admin (src/shared/product-conditions.ts): the four built-in ones
      // are recorded with the rules the code used to apply by name. `product.condition` already holds their keys.
      await ensureTables(ProductConditionTypeModel);
      await ProductConditionTypeModel.seedData();
      await context.sequelize.query(`CREATE INDEX IF NOT EXISTS product_condition ON product (condition)`);
    },
  },
  {
    name: '2026-10-26-50-three-prices-from-s',
    up: async ({ context }) => {
      // Owner rule of 2026-10-26 (docs/business/source/vi/three-prices-specification.md): staff enter only the real
      // selling price S; the web price R = ROUND(S / 0.9) is the product's price (MEMBER10 takes it back to S) and the
      // buyback price B follows S by 30% / 20% / 17% with a 100,000 minimum. The owner's workbook of 26/10 changes S of
      // 47 models (seeders/data/owner-catalog.json); its recorded costs H are not recalculated. Only the catalogue's
      // own products are updated: nothing is created or retired here. Running it again changes nothing.
      const { sequelize } = context;
      await sequelize.transaction(async (transaction) => {
        const keys = new Map(
          (await ProductSourceModel.findAll({ attributes: ['catalogKey', 'productId'], transaction })).map((source) => [
            source.catalogKey,
            source.productId,
          ]),
        );
        const sheet = new Map(loadOwnerCatalog().map((row) => [keys.get(row.key), row]));
        const products = await ProductModel.findAll({
          attributes: [
            'id',
            'price',
            'scale',
            'pricingReferenceMemberVnd',
            'buybackPriceVnd',
            'listPriceVerified',
            'targetPriceApprovedAt',
            'productionDate',
          ],
          where: { partnerId: null },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        for (const product of products) {
          const row = sheet.get(product.id);
          const target = row?.memberPriceVnd ?? product.pricingReferenceMemberVnd;
          if (!target || target < 1) continue;
          const pricing = catalogPricing(target);
          const oldValue = {
            referenceMemberVnd: product.pricingReferenceMemberVnd,
            listPriceVnd: product.price,
            buybackPriceVnd: product.buybackPriceVnd,
          };
          product.set({
            ...(row ? { scale: row.scale } : {}),
            pricingReferenceMemberVnd: target,
            price: pricing.listPriceVnd,
            buybackPriceVnd: pricing.buybackPriceVnd,
            pricingIssueCount: 0,
            listPriceVerified: true,
            ...(product.targetPriceApprovedAt && oldValue.referenceMemberVnd === target
              ? {}
              : { targetPriceApprovedAt: new Date('2026-10-26T00:00:00+07:00') }),
          });
          if (!product.changed()) continue;
          await product.save({ transaction });
          await PromotionAuditModel.create(
            {
              actorUserId: null,
              entityType: 'product_pricing',
              entityId: product.id,
              action: 'three_prices_rule',
              oldValue,
              newValue: {
                referenceMemberVnd: target,
                listPriceVnd: product.price,
                buybackPriceVnd: product.buybackPriceVnd,
              },
            },
            { transaction },
          );
        }
      });
    },
  },
  {
    name: '2026-10-26-51-pawn-web-quote',
    up: async ({ context }) => {
      // A pawn request records the catalogue model the customer chose and its web quote C50 = ROUND(S × 50%)
      // (pawn-rules.ts). Existing requests keep no quote: they are priced by staff as before.
      await ensureColumns(context.sequelize.getQueryInterface(), PawnContractModel, ['referenceProductId', 'webQuote']);
    },
  },
  {
    name: '2026-10-26-52-buyback-price-is-s-minus-margin',
    up: async ({ context }) => {
      // The workbook's "Giá lời B" (30% / 20% / 17% of S, at least 100,000) is the shop's margin, not the price paid:
      // the buyback price is S − B (its column H). Migration 50 stored B as the buyback price; this stores S − B.
      // Running it again changes nothing.
      const { sequelize } = context;
      await sequelize.transaction(async (transaction) => {
        const products = await ProductModel.findAll({
          attributes: ['id', 'pricingReferenceMemberVnd', 'buybackPriceVnd'],
          where: { partnerId: null },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        for (const product of products) {
          const target = product.pricingReferenceMemberVnd;
          if (!target || target < 1) continue;
          const buybackPriceVnd = catalogPricing(target).buybackPriceVnd;
          if (product.buybackPriceVnd === buybackPriceVnd) continue;
          const oldValue = { buybackPriceVnd: product.buybackPriceVnd };
          await product.update({ buybackPriceVnd }, { transaction });
          await PromotionAuditModel.create(
            {
              actorUserId: null,
              entityType: 'product_pricing',
              entityId: product.id,
              action: 'buyback_margin_rule',
              oldValue,
              newValue: { referenceMemberVnd: target, buybackPriceVnd },
            },
            { transaction },
          );
        }
      });
    },
  },
  {
    name: '2026-10-26-53-preowned-reference-and-service-condition',
    up: async ({ context }) => {
      // S 2hand next to S, and the condition (new or 2hand) a buyback or pawn request was priced in. Shop products get a
      // placeholder S 2hand (70% of S) until staff enter real ones, each recorded in the pricing audit. Running it again
      // changes nothing: a product that has an S 2hand keeps it.
      const { sequelize } = context;
      const queryInterface = sequelize.getQueryInterface();
      await ensureColumns(queryInterface, ProductModel, ['pricingReferencePreownedVnd']);
      await ensureColumns(queryInterface, BuybackRequestModel, ['referenceCondition']);
      await ensureColumns(queryInterface, PawnContractModel, ['referenceCondition']);
      await sequelize.transaction(async (transaction) => {
        const products = await ProductModel.findAll({
          attributes: ['id', 'pricingReferenceMemberVnd', 'pricingReferencePreownedVnd'],
          where: { partnerId: null, condition: 'new' },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        for (const product of products) {
          const target = product.pricingReferenceMemberVnd;
          if (!target || target <= 10_000 || product.pricingReferencePreownedVnd) continue;
          const pricingReferencePreownedVnd = placeholderPreownedReference(target);
          await product.update({ pricingReferencePreownedVnd }, { transaction });
          await PromotionAuditModel.create(
            {
              actorUserId: null,
              entityType: 'product_pricing',
              entityId: product.id,
              action: 'preowned_reference_placeholder',
              oldValue: { preownedReferenceVnd: null },
              newValue: { referenceMemberVnd: target, preownedReferenceVnd: pricingReferencePreownedVnd },
            },
            { transaction },
          );
        }
      });
    },
  },
  {
    name: '2026-10-27-54-product-condition-tree',
    up: async ({ context }) => {
      const qi = context.sequelize.getQueryInterface();
      await ensureTables(ModelFamilyModel, ConditionNodeModel, ConditionUsageModel);
      await ensureColumns(qi, ProductModel, [
        'modelFamilyId',
        'itemTypeKey',
        'conditionNodeIds',
        'combinationKey',
        'catalogReviewRequired',
        'catalogCanonicalId',
        'serviceReferenceEnabled',
        'publicationRequiresIntake',
      ]);
      await ensureTables(CatalogIntakeModel);
      await ensureColumns(qi, BuybackRequestModel, ['conditionCase', 'conditionCaseStatus', 'conditionCaseReviewNote']);
      await ensureColumns(qi, PawnContractModel, ['conditionCase', 'conditionCaseStatus', 'conditionCaseReviewNote']);
      // Product IDs are intentionally many-to-one now. Idempotency lives on the source receipt, not productId.
      for (const table of ['buyback_request', 'pawn_contract']) {
        const indexes = (await qi.showIndex(table)) as {
          name: string;
          unique: boolean;
          fields: { attribute: string }[];
        }[];
        for (const index of indexes)
          if (index.unique && index.fields.length === 1 && index.fields[0].attribute === 'productId') {
            await context.sequelize.query(
              `ALTER TABLE "${table}" DROP CONSTRAINT IF EXISTS "${index.name.replace(/"/g, '""')}"`,
            );
            await qi.removeIndex(table, index.name).catch(() => undefined);
          }
      }
      await new CatalogTreeService().seed();
      // No catalog/stock rewrite on server startup. The reviewed, opt-in migration command handles legacy rows.
    },
  },
  {
    name: '2026-10-27-55-condition-case-review-and-publication',
    up: async ({ context }) => {
      const qi = context.sequelize.getQueryInterface();
      await ensureColumns(qi, ProductModel, ['publicationRequiresIntake']);
      await ensureColumns(qi, BuybackRequestModel, ['conditionCaseReviewNote']);
      await ensureColumns(qi, PawnContractModel, ['conditionCaseReviewNote']);
      const indexes = (await qi.showIndex('product')) as { name: string }[];
      if (!indexes.some((index) => index.name === 'product_family_lookup'))
        await qi.addIndex('product', ['modelFamilyId', 'partnerId'], { name: 'product_family_lookup' });
      if (!indexes.some((index) => index.name === 'product_condition_nodes_gin'))
        await qi.addIndex('product', ['conditionNodeIds'], { name: 'product_condition_nodes_gin', using: 'gin' });
    },
  },
  {
    name: '2026-10-27-56-smart-product-recommendations',
    up: async ({ context }) => {
      // Behavioral and recommendation telemetry table (`recommendation_event`) for Smart Product Recommendations.
      // Idempotent: ensureTables creates the table if missing, and CREATE INDEX IF NOT EXISTS ensures fast lookups.
      await ensureTables(RecommendationEventModel);
      await context.sequelize.query(`
        CREATE INDEX IF NOT EXISTS "recommendation_event_user_created_idx"
          ON "recommendation_event" ("userId", "createdAt");
        CREATE INDEX IF NOT EXISTS "recommendation_event_session_created_idx"
          ON "recommendation_event" ("sessionKey", "createdAt");
        CREATE INDEX IF NOT EXISTS "recommendation_event_product_type_idx"
          ON "recommendation_event" ("productId", "eventType", "createdAt");
        CREATE INDEX IF NOT EXISTS "recommendation_event_type_created_idx"
          ON "recommendation_event" ("eventType", "createdAt");
      `);
    },
  },
  {
    name: '2026-10-27-57-finance-workspace',
    up: async ({ context }) => {
      await ensureTables(FinanceCostTypeModel, FinanceExpenseModel, FinanceOrderReviewModel, FinanceConfigAuditModel);
      await ensureColumns(context.sequelize.getQueryInterface(), FinanceExpenseModel, ['unitSnapshot']);
      await context.sequelize.query(`
        CREATE OR REPLACE FUNCTION finance_immutable_record() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Finance history is append-only; post a reversal or a new revision.'; END; $$;
        DO $$ DECLARE t text; BEGIN
          FOREACH t IN ARRAY ARRAY['finance_expense','finance_order_review','finance_config_audit'] LOOP
            IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = t || '_immutable') THEN
              EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION finance_immutable_record()', t || '_immutable', t);
            END IF;
          END LOOP;
        END; $$;
        CREATE INDEX IF NOT EXISTS finance_delivered_idx ON "order" ("deliveredAt") WHERE status = 'DELIVERED';
        CREATE INDEX IF NOT EXISTS finance_order_created_idx ON "order" ("createdAt");
        CREATE INDEX IF NOT EXISTS finance_order_items_idx ON order_item ("orderId");
        CREATE INDEX IF NOT EXISTS finance_refund_created_idx ON order_refund ("createdAt");
        CREATE INDEX IF NOT EXISTS finance_receipt_created_idx ON order_receipt ("createdAt");
        CREATE INDEX IF NOT EXISTS finance_prepayment_created_idx ON order_prepayment ("createdAt");
        CREATE INDEX IF NOT EXISTS finance_reservation_payment_created_idx ON reservation_payment ("createdAt");
        CREATE INDEX IF NOT EXISTS finance_restock_date_idx ON return_item ("restockedAt") WHERE "restockedAt" IS NOT NULL;
        CREATE INDEX IF NOT EXISTS finance_import_product_idx ON stock_import_item ("productId");
      `);
    },
  },
  {
    name: '2026-10-27-58-finance-cost-catalog-deletion',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), FinanceCostTypeModel, ['deletedAt']);
      await context.sequelize.query(`
        ALTER TABLE finance_cost_type DROP CONSTRAINT IF EXISTS finance_cost_type_name_key;
        DROP INDEX IF EXISTS finance_cost_type_name_key;
        CREATE UNIQUE INDEX IF NOT EXISTS finance_cost_type_live_name ON finance_cost_type (name) WHERE "deletedAt" IS NULL;
      `);
    },
  },
  {
    name: '2026-10-27-59-product-condition-percent',
    up: async ({ context }) => {
      const qi = context.sequelize.getQueryInterface();
      await ensureColumns(qi, ProductModel, ['conditionPercent']);
    },
  },
  {
    name: '2026-10-28-60-pawn-and-hold-ledgers',
    up: async ({ context }) => {
      await ensureTables(MoneyOperationModel);
      const qi = context.sequelize.getQueryInterface();
      await ensureColumns(qi, UserModel, ['commerceScopes']);
      await ensureColumns(qi, ProductModel, ['ownershipVerifiedAt', 'ownershipReference']);
      await ensureColumns(qi, CouponModel, ['reservedHoldId']);
      await ensureColumns(qi, PawnContractModel, ['governance']);
      await ensureColumns(qi, PawnPaymentModel, ['creditAppliedVnd', 'metadata']);
      await ensureColumns(qi, ReservationModel, [
        'ruleVersion',
        'acceptedTerms',
        'originalMerchandiseVnd',
        'discountVnd',
        'benefitSnapshot',
        'couponId',
        'couponBudgetVnd',
        'couponReserved',
        'depositTransferredAt',
        'depositTransferredVnd',
        'disputed',
        'paymentReversed',
        'reconciliationRequired',
      ]);
      await ensureColumns(qi, ReservationPaymentModel, ['metadata']);
      await ensureColumns(qi, OrderPaymentLinkModel, ['reservationId']);
      // SQL defaults also backfill existing rows and support older running writers.
      // Sequelize NOW defaults alone only apply when the new model constructs a row.
      await context.sequelize
        .query(`ALTER TABLE commerce_notification ADD COLUMN IF NOT EXISTS "availableAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
        ALTER TABLE notification_delivery ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;`);
      await ensureColumns(qi, CommerceNotificationModel, ['availableAt', 'cancelledAt']);
      await ensureColumns(qi, NotificationDeliveryModel, ['scheduledAt']);
      await context.sequelize.query(`ALTER TABLE pawn_event ALTER COLUMN "actorUserId" DROP NOT NULL;
        CREATE INDEX IF NOT EXISTS notification_due_idx ON notification_delivery (status, "scheduledAt");
        ALTER TABLE reservation_payment DROP CONSTRAINT IF EXISTS reservation_payment_valid;
        ALTER TABLE reservation_payment ADD CONSTRAINT reservation_payment_valid CHECK ("amountVnd" > 0 AND kind IN ('receipt','unallocated_receipt','refund','refund_request','refund_approved','reversal','forfeit'));
        ALTER TABLE pawn_payment DROP CONSTRAINT IF EXISTS pawn_payment_amount_valid;
        ALTER TABLE pawn_payment ADD CONSTRAINT pawn_payment_amount_valid CHECK ("amountVnd" > 0 AND "principalVnd" >= 0 AND "interestVnd" >= 0 AND "creditAppliedVnd" >= 0 AND (
          (kind='disbursement' AND "amountVnd"="principalVnd" AND "interestVnd"=0 AND "creditAppliedVnd"=0) OR
          (kind='redemption' AND "amountVnd"+"creditAppliedVnd"="principalVnd"+"interestVnd" AND "creditAppliedVnd"<="interestVnd") OR
          (kind IN ('extension_credit','credit_refund') AND "principalVnd"=0 AND "interestVnd"=0 AND "creditAppliedVnd"=0)));
        CREATE INDEX IF NOT EXISTS hold_payment_link_idx ON order_payment_link ("reservationId");
        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='money_operation_requester_fk') THEN
            ALTER TABLE money_operation ADD CONSTRAINT money_operation_requester_fk FOREIGN KEY ("requestedBy") REFERENCES "user"(id) ON DELETE RESTRICT;
            ALTER TABLE money_operation ADD CONSTRAINT money_operation_reviewer_fk FOREIGN KEY ("approvedBy") REFERENCES "user"(id) ON DELETE RESTRICT;
            ALTER TABLE money_operation ADD CONSTRAINT money_operation_valid CHECK ("amountVnd">0 AND version>=0 AND status IN ('requested','approved','completed','rejected','reconciliation'));
          END IF;
        END $$;
        CREATE OR REPLACE FUNCTION protect_money_operation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
          IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Refund records are append-only'; END IF;
          IF ROW(NEW.purpose,NEW."entityId",NEW."amountVnd",NEW."requestedBy",NEW."requestKey",NEW."requestDigest",NEW.details->'account',NEW.details->'accountHash',NEW.details->'reason') IS DISTINCT FROM ROW(OLD.purpose,OLD."entityId",OLD."amountVnd",OLD."requestedBy",OLD."requestKey",OLD."requestDigest",OLD.details->'account',OLD.details->'accountHash',OLD.details->'reason') THEN RAISE EXCEPTION 'Refund terms are immutable'; END IF;
          RETURN NEW; END $$;
        DROP TRIGGER IF EXISTS money_operation_protected ON money_operation;
        CREATE TRIGGER money_operation_protected BEFORE UPDATE OR DELETE ON money_operation FOR EACH ROW EXECUTE FUNCTION protect_money_operation();`);
    },
  },
  {
    name: '2026-10-28-61-notification-scheduling-defaults',
    up: async ({ context }) => {
      await context.sequelize.transaction(async (transaction) => {
        await context.sequelize.query(
          `ALTER TABLE commerce_notification ALTER COLUMN "availableAt" SET DEFAULT CURRENT_TIMESTAMP;
          ALTER TABLE notification_delivery ALTER COLUMN "scheduledAt" SET DEFAULT CURRENT_TIMESTAMP;`,
          { transaction },
        );
      });
    },
  },
  {
    name: '2026-10-30-62-review-media-tags-loyalty-rewards',
    up: async ({ context }) => {
      await context.sequelize.transaction(async (transaction) => {
        await context.sequelize.query(
          `ALTER TABLE review ADD COLUMN IF NOT EXISTS media JSONB DEFAULT '[]'::jsonb;
           ALTER TABLE review ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb;
           INSERT INTO commerce_policy (name, version, settings, "approvedByUserId", reason, "createdAt")
           SELECT 'loyalty', 1, '{"rewardTable":"source_shared_v1","stacking":"v6.2","refundRounding":"cumulative_net","lifetimeRefund":"reverse_earned","voucherExpiryDays":30,"returnControlDays":0}'::jsonb, 1, 'Chính sách tích điểm mặc định', CURRENT_TIMESTAMP
           WHERE NOT EXISTS (SELECT 1 FROM commerce_policy WHERE name = 'loyalty');`,
          { transaction },
        );
      });
    },
  },
  {
    name: '2026-11-05-63-purge-apparel-demo-data',
    up: async ({ context }) => {
      // The former clothing shop's demo data outlived its catalogue (2026-10-25-46): fashion and footwear suppliers,
      // competitors with their prices and campaigns, apparel trend keywords with their history, apparel categories on
      // the event calendar and the admin's "Clothing Shop" surname. Rows are matched by the old seed's own values; a
      // supplier something still refers to is kept.
      const { sequelize } = context;
      const supplierSites = [
        'https://phuongnamfashion.example.com',
        'https://saigonfootwear.example.com',
        'https://globalsportswear.example.com',
        'https://hanoitextile.example.com',
        'https://dongaaccessories.example.com',
      ];
      const competitorSites = ['https://an-nhien.example', 'https://phongcachsaigon.example', 'https://giayviet.example'];
      const apparelKeywords = ['giày nam', 'dép', 'áo thun', 'bốt', 'áo khoác', 'giày sneaker'];
      const apparelCategories = ['bags', 'belts', 'heels', 'jackets', 'sweaters', 'boots'];
      // Google Trends keywords for what the shop sells (no category: they apply to the whole catalogue).
      const modelKitKeywords = ['gundam', 'gunpla', 'mô hình lắp ráp', 'mô hình mecha', 'motor nuclear', 'kit trung quốc'];
      await sequelize.transaction(async (transaction) => {
        const select = (sql: string, replacements: Record<string, unknown>) =>
          sequelize
            .query<{ id: number }>(sql, { replacements, type: QueryTypes.SELECT, transaction })
            .then((rows) => rows.map((row) => row.id));
        const suppliers = await select(
          `SELECT id FROM supplier s WHERE s.website IN (:sites)
             AND NOT EXISTS (SELECT 1 FROM product p WHERE p."supplierId" = s.id)
             AND NOT EXISTS (SELECT 1 FROM stock_import i WHERE i."supplierId" = s.id)`,
          { sites: supplierSites },
        );
        const competitors = await select(`SELECT id FROM market_competitor WHERE website IN (:sites)`, {
          sites: competitorSites,
        });
        const deleted = await purgeRows(sequelize, { supplier: suppliers, market_competitor: competitors }, transaction);
        await sequelize.query(`DELETE FROM market_trend_point WHERE keyword IN (:keywords)`, {
          replacements: { keywords: apparelKeywords },
          transaction,
        });
        await sequelize.query(
          `UPDATE market_event SET categories = '[]'::jsonb, "updatedAt" = CURRENT_TIMESTAMP
            WHERE EXISTS (SELECT 1 FROM jsonb_array_elements_text(categories) c WHERE c IN (:categories))`,
          { replacements: { categories: apparelCategories }, transaction },
        );
        const setting = await AgentSettingModel.findByPk('market.trend_keywords', { transaction });
        const current = Array.isArray(setting?.value) ? (setting.value as { keyword: string }[]) : [];
        const kept = current.filter((item) => !apparelKeywords.includes(item.keyword));
        if (setting && kept.length !== current.length) {
          const value = kept.length > 0 ? kept : modelKitKeywords.map((keyword) => ({ keyword, category: null }));
          const version = setting.version + 1;
          await AgentSettingAuditModel.create(
            {
              key: setting.key,
              oldValue: setting.value,
              newValue: value,
              version,
              changedBy: null,
              reason: 'Thay từ khoá thời trang cũ bằng từ khoá mô hình.',
            },
            { transaction },
          );
          await setting.update({ value, version, updatedBy: null }, { transaction });
        }
        await sequelize.query(`UPDATE "user" SET "lastName" = 'Model Universe' WHERE "lastName" = 'Clothing Shop'`, {
          transaction,
        });
        Logger.INFO(`Apparel demo data purged: ${JSON.stringify(deleted)}.`);
      });
    },
  },
  {
    // Refund to source (owner decision 2026-11-06): the paying account of each payOS payment, as payOS signed it.
    name: '2026-11-06-64-payment-source',
    up: async ({ context }) => {
      await ensureTables(PaymentSourceModel);
      await context.sequelize.query(`
        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_source_link_fk') THEN
            ALTER TABLE payment_source ADD CONSTRAINT payment_source_link_fk
              FOREIGN KEY ("linkId") REFERENCES order_payment_link(id) ON DELETE RESTRICT;
            ALTER TABLE payment_source ADD CONSTRAINT payment_source_valid
              CHECK ("amountVnd" > 0 AND "verifiedBy" IN ('payos_webhook', 'payos_api'));
          END IF;
        END $$;
        CREATE OR REPLACE FUNCTION protect_payment_source() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
          RAISE EXCEPTION 'Payment sources are append-only';
        END $$;
        DROP TRIGGER IF EXISTS payment_source_protected ON payment_source;
        CREATE TRIGGER payment_source_protected BEFORE UPDATE OR DELETE ON payment_source
          FOR EACH ROW EXECUTE FUNCTION protect_payment_source();`);
    },
  },
  {
    // Text on posted product photos (owner request 2026-12-02): a price or note the admin places on each photo.
    name: '2026-12-02-65-product-social-overlay',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), ProductModel, ['socialOverlay']);
    },
  },
  {
    // Orders wait for the shop's confirmation before their waybill is made (owner request 2026-12-02). Orders already
    // past that point (shipped, delivered, cancelled, or with a waybill or a staff sale) count as confirmed.
    name: '2026-12-03-66-order-confirmation',
    up: async ({ context }) => {
      await ensureColumns(context.sequelize.getQueryInterface(), OrderModel, ['confirmedAt', 'confirmedByUserId']);
      await context.sequelize.query(`
        UPDATE "order" o SET "confirmedAt" = COALESCE(o."updatedAt", o."createdAt")
        WHERE o."confirmedAt" IS NULL AND (
          o.status <> 'PROCESSING' OR o."createdByUserId" IS NOT NULL
          OR EXISTS (SELECT 1 FROM order_shipment s WHERE s."orderId" = o.id))`);
    },
  },
  {
    // The staff role (owner request 2026-12-02): orders and product drafts, the admin approves (staff-access.ts).
    name: '2026-12-03-67-staff-role',
    up: async ({ context }) => {
      await context.sequelize.query(`ALTER TYPE "enum_user_role" ADD VALUE IF NOT EXISTS 'STAFF'`);
    },
  },
  {
    // Customer details collected from purchases (owner request 2026-12-12): a customer account without its own phone
    // or address takes them from its latest order (addresses from courier orders only, never a showroom meeting).
    // New orders do the same (CustomerProfileService.learnFromOrder). Only empty fields are filled.
    name: '2026-12-12-68-customer-contact-from-orders',
    up: async ({ context }) => {
      await context.sequelize.query(`
        UPDATE "user" u SET phone = latest.phone
        FROM (SELECT DISTINCT ON ("userId") "userId", regexp_replace(phone, '[^0-9]', '', 'g') AS phone
              FROM "order" WHERE "userId" IS NOT NULL AND length(regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g')) >= 9
              ORDER BY "userId", "createdAt" DESC) latest
        WHERE u.id = latest."userId" AND u.role = 'USER' AND COALESCE(trim(u.phone), '') = ''`);
      await context.sequelize.query(`
        UPDATE "user" u SET address = latest.address
        FROM (SELECT DISTINCT ON ("userId") "userId",
                concat_ws(', ', NULLIF(trim(address), ''), NULLIF(trim(ward), ''), NULLIF(trim(district), ''),
                  NULLIF(trim(city), '')) AS address
              FROM "order" WHERE "userId" IS NOT NULL AND "fulfillmentMethod" = 'COURIER_COD'
                AND COALESCE(trim(address), '') <> ''
              ORDER BY "userId", "createdAt" DESC) latest
        WHERE u.id = latest."userId" AND u.role = 'USER' AND COALESCE(trim(u.address), '') = ''`);
    },
  },
  {
    // SuperAI's status 23 arrives as soon as the carrier accepts a waybill, before any pickup; it was read as "in
    // transit", so parcels still at the shop left the print queue and their orders showed as shipped. Waybills whose
    // carrier statuses never went past acceptance are back to awaiting pickup, and their orders back to processing.
    name: '2026-12-12-69-superai-accepted-is-awaiting-pickup',
    up: async ({ context }) => {
      await context.sequelize.query(`
        UPDATE order_shipment s SET status = 'AWAITING_PICKUP', "updatedAt" = now()
        WHERE s.carrier = 'SUPERAI' AND s.mode = 'live' AND s.status = 'IN_TRANSIT' AND s."carrierStatus" = '23'
          AND NOT EXISTS (SELECT 1 FROM order_shipment_event e WHERE e."shipmentId" = s.id AND e.applied
            AND COALESCE(e."carrierStatus", '') NOT IN ('', '1', '2', '3', '5', '23'))`);
      await context.sequelize.query(`
        UPDATE "order" o SET status = 'PROCESSING', "updatedAt" = now()
        WHERE o.status = 'SHIPPED' AND o."fulfillmentMethod" = 'COURIER_COD'
          AND EXISTS (SELECT 1 FROM order_shipment s WHERE s."orderId" = o.id AND s.status = 'AWAITING_PICKUP')
          AND NOT EXISTS (SELECT 1 FROM order_shipment s WHERE s."orderId" = o.id
            AND s.status NOT IN ('CREATED', 'AWAITING_PICKUP', 'CANCELLED'))`);
    },
  },
  {
    // The events behind migration 69 still said IN_TRANSIT, so the customer page showed "in transit" while the
    // admin page said awaiting pickup. Relabel the acceptance events of waybills that are still at the shop.
    name: '2026-12-12-70-superai-accepted-event-is-awaiting-pickup',
    up: async ({ context }) => {
      await context.sequelize.query(`
        UPDATE order_shipment_event e SET status = 'AWAITING_PICKUP'
        FROM order_shipment s
        WHERE s.id = e."shipmentId" AND s.carrier = 'SUPERAI' AND s.mode = 'live'
          AND s.status IN ('CREATED', 'AWAITING_PICKUP') AND e."actorUserId" IS NULL
          AND e."carrierStatus" = '23' AND e.status = 'IN_TRANSIT'`);
    },
  },
];
