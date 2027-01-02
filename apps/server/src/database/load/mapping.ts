/**
 * Where every table and column of the first shop database goes in the new one: the single source for the load script,
 * its checks and the report.
 *
 * Tables move from `public` into their module's schema and columns become snake_case; `TABLE_NAMES`, `COLUMN_NAMES` and
 * `RESHAPED` hold the exceptions. No value is lost: the load stops where a reshaped table would lose one.
 */

const TABLES_BY_SCHEMA = {
  products: [
    'product',
    'product_image',
    'product_source',
    'model_family',
    'condition_node',
    'condition_usage',
    'product_condition_type',
    'catalog_intake',
    'listing_qc_review',
  ],
  categories: ['category'],
  pricing: ['product_price_approval', 'product_cost_profile', 'product_discount'],
  inventory: ['stock_import', 'stock_import_item', 'supplier'],
  checkout: ['checkout_session'],
  orders: ['order', 'order_item'],
  payments: ['order_payment_link', 'order_prepayment', 'order_receipt', 'order_refund', 'payment_source'],
  refunds: ['money_operation'],
  reservations: ['reservation', 'reservation_event', 'reservation_payment'],
  returns: ['return_request', 'return_item', 'return_event'],
  shipping: [
    'order_shipment',
    'order_shipment_event',
    'order_package_plan',
    'shipping_carton',
    'shipment_print_batch',
    'sop_checklist_item',
  ],
  identity: ['user', 'email_verification', 'customer_address', 'consent_log'],
  loyalty: [
    'loyalty_ledger',
    'loyalty_claim',
    'loyalty_gift',
    'loyalty_redemption',
    'coupon',
    'voucher_claim',
    'sale_campaign',
    'promotion_audit',
    'promotion_reconciliation',
  ],
  engagement: ['review', 'wishlist_item', 'restock_subscription', 'recommendation_event', 'contact_message'],
  trade_in: [
    'buyback_request',
    'buyback_event',
    'buyback_payout',
    'pawn_contract',
    'pawn_event',
    'pawn_payment',
    'pawn_disposal_entry',
  ],
  marketplace: [
    'partner_profile',
    'partner_event',
    'partner_media',
    'partner_listing_event',
    'partner_guarantee',
    'partner_guarantee_payment',
  ],
  marketing: [
    'marketing_campaign',
    'marketing_post',
    'marketing_asset',
    'marketing_outcome',
    'marketing_budget_period',
    'marketing_budget_entry',
    'ad_campaign',
    'ad_metric_daily',
    'post_metric_daily',
    'conversion_event',
    'admin_marketing_draft',
  ],
  market: [
    'market_source',
    'market_competitor',
    'market_competitor_price',
    'market_competitor_campaign',
    'market_event',
    'market_trend_point',
  ],
  agent_gateway: ['agent_action', 'agent_approval', 'agent_setting', 'agent_setting_audit', 'agent_task'],
  finance: ['finance_cost_type', 'finance_expense', 'finance_order_review', 'finance_config_audit'],
  policies: ['commerce_policy', 'commerce_evidence'],
  notifications: ['notification_delivery', 'commerce_notification', 'admin_notification', 'admin_alert'],
  settings: ['config'],
} as const satisfies Record<string, readonly string[]>;

export type ModuleSchema = keyof typeof TABLES_BY_SCHEMA;

/** Tables with another name in the new database. */
const TABLE_NAMES: Readonly<Record<string, string>> = { order_payment_link: 'payment_link' };

/** Column names that are not the plain snake_case conversion: money ends in `_vnd`, user references in `_user_id`. */
const COLUMN_NAMES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  product: { price: 'price_vnd', importPrice: 'import_price_vnd' },
  stock_import: { totalCost: 'total_cost_vnd', createdBy: 'created_by_user_id' },
  stock_import_item: { importPrice: 'import_price_vnd' },
  order: {
    subtotal: 'subtotal_vnd',
    discount: 'discount_vnd',
    shippingFee: 'shipping_fee_vnd',
    tax: 'tax_vnd',
    total: 'total_vnd',
  },
  order_item: { unitPrice: 'unit_price_vnd' },
  order_payment_link: { paymentLinkId: 'provider_link_id', reference: 'external_reference' },
  order_receipt: { confirmedByUserId: 'actor_user_id' },
  return_item: { refundAmount: 'refund_amount_vnd' },
  return_request: { processedBy: 'processed_by_user_id' },
  money_operation: { requestedBy: 'requested_by_user_id', approvedBy: 'approved_by_user_id' },
  agent_setting: { updatedBy: 'updated_by_user_id' },
  agent_setting_audit: { changedBy: 'changed_by_user_id' },
  marketing_asset: { uploadedBy: 'uploaded_by_user_id' },
  admin_marketing_draft: { createdBy: 'created_by_user_id' },
};

interface IReshapedTable {
  /** Old columns without a new column of their own. */
  readonly replaced: readonly string[];
  /** New columns, as SQL over the old ones. */
  readonly computed: Readonly<Record<string, string>>;
  /** SQL that is true for every old row whose replaced values can be told from the new row. */
  readonly keepsEveryValue: string;
}

export const RESHAPED: Readonly<Record<string, IReshapedTable>> = {
  order_payment_link: {
    replaced: ['reservationId', 'checkoutSessionId'],
    computed: {
      payable_type: `case when "reservationId" is not null then 'reservation'
        when "checkoutSessionId" is not null then 'checkout_session' else 'order' end`,
      payable_id: 'coalesce("reservationId", "checkoutSessionId", "orderId")',
    },
    keepsEveryValue: `num_nonnulls("reservationId", "checkoutSessionId") <= 1
      and num_nonnulls("reservationId", "checkoutSessionId", "orderId") >= 1`,
  },
  // Marketing has it: photo-texts.ts.
  product: { replaced: ['socialOverlay'], computed: {}, keepsEveryValue: 'true' },
  // Rows never change, so both times are the same.
  payment_source: { replaced: ['updatedAt'], computed: {}, keepsEveryValue: '"updatedAt" = "createdAt"' },
};

/** Columns the old shop has nothing for, by their new table; their default says so. */
export const ADDED_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  // Nobody was asked before: an ad platform never learns who placed an old order. It promised 30 days for a return.
  'orders.order': ['has_marketing_consent', 'gifts', 'return_window_hours'],
  'checkout.checkout_session': ['gifts'],
  // It sold models only, no loose parts, and did not say which are Metal Builds.
  'products.product': ['kind', 'model_kind'],
  'inventory.stock_import': ['request_key', 'source'],
  'inventory.stock_import_item': ['location'],
  'finance.finance_cost_type': ['code'],
  'finance.finance_expense': ['payment_method', 'document_code', 'bank_reference', 'source_type', 'source_id'],
  'identity.user': ['birth_date', 'referral_code'],
  // The points of an approved claim are filled in from the ledger: claim-points.ts.
  'loyalty.loyalty_claim': [
    ...['product_name', 'quantity', 'channel', 'order_code', 'transfer_code', 'tracking_code', 'awarded_points'],
  ],
  'identity.email_verification': ['sign_up_token_hash', 'sign_up_expires_at'],
  'marketing.ad_campaign': ['is_stop_pending'],
  'notifications.admin_alert': ['page'],
  'notifications.notification_delivery': ['mailbox', 'recipient_name'],
  // The old shop confirmed no complaint; an offer or the goods back count as that.
  'returns.return_request': [
    ...['confirmed_at', 'confirmed_by_user_id', 'is_opened_by_shop', 'evidence_note', 'evidence_due_at'],
  ],
};

/** Tables of the old database that hold no shop data. Any other unknown table stops the load. */
export const IGNORED_TABLES: Readonly<Record<string, string>> = {
  SequelizeMeta: 'log of the old migrations; the new database keeps its own in public.schema_migration',
  finance_fixture_manifest: 'marker of the finance development fixture',
  ci_event: 'left over from the first agent version; the old database is kept as an archive',
  ci_notification: 'left over from the first agent version; the old database is kept as an archive',
};

const SCHEMA_OF = new Map<string, ModuleSchema>(
  (Object.entries(TABLES_BY_SCHEMA) as [ModuleSchema, readonly string[]][]).flatMap(([schema, tables]) =>
    tables.map((table): [string, ModuleSchema] => [table, schema]),
  ),
);

export const MAPPED_TABLES: readonly string[] = [...SCHEMA_OF.keys()];

export function schemaOf(table: string): ModuleSchema {
  const schema = SCHEMA_OF.get(table);
  if (!schema) throw new Error(`Table "${table}" has no place in the new database: add it to TABLES_BY_SCHEMA.`);
  return schema;
}

export const newTableName = (table: string): string => TABLE_NAMES[table] ?? table;

export function newColumnName(table: string, column: string): string {
  return COLUMN_NAMES[table]?.[column] ?? column.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}
