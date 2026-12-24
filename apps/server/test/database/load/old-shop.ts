import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { inject } from 'vitest';

/** The tables of the old shop as its own migrations left them, and the names of those migrations. No other row. */
const SCHEMA = readFileSync(join(import.meta.dirname, 'old-shop.sql'), 'utf8');

export const query = async (url: string, sql: string): Promise<unknown[]> => {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query(sql)).rows as unknown[];
  } finally {
    await client.end();
  }
};

export const createCopyOf = async (template: string): Promise<string> => {
  const name = `source_${randomUUID().replaceAll('-', '')}`;
  await query(inject('databaseUrl'), `create database ${name} template ${template}`);
  const url = new URL(inject('databaseUrl'));
  url.pathname = name;
  return url.href;
};

interface IOldColumn {
  readonly table: string;
  readonly name: string;
  readonly type: string;
  readonly length: number | null;
  readonly isRequired: boolean;
  readonly isSerial: boolean;
  readonly labels: readonly string[] | null;
  readonly parent: string | null;
}
type Values = Readonly<Record<string, string>>;

export interface IOldShop {
  readonly url: string;
  /** A row with `values`, as SQL, and something valid in every other required column; ids and references are 1. */
  readonly insertRow: (table: string, values?: Values) => string;
  /** Row `number` of 1, 2, 3 …: unlike any other row, with a reference to the same row of its parents. */
  readonly numberedRow: (table: string, number: number, values?: Values) => string;
}

const SAMPLES: Values = {
  boolean: 'true',
  jsonb: `'{}'`,
  'timestamp with time zone': `'2026-01-02 03:04:05.123456+07'`,
  date: `'2026-01-02'`,
  uuid: `'00000000-0000-4000-8000-000000000001'`,
};

const numbered = ({ name, type, length, labels, parent }: IOldColumn, number: number): string => {
  if (labels) return `'${labels[number % labels.length]!}'`;
  if (parent) return String(number);
  if (type === 'boolean') return String(number % 2 === 0);
  if (type === 'jsonb') return `'{"${name}": ${number}}'`;
  if (type === 'uuid') return 'gen_random_uuid()';
  if (type === 'date') return `date '2026-01-01' + ${number}`;
  if (type.startsWith('timestamp')) return `timestamptz '2026-01-01 03:04:05.123456+07' + ${number} * interval '1 day'`;
  if (type.startsWith('character') || type === 'text')
    return `'${length !== null && length < name.length + 4 ? number : `${name}-${number}`}'`;
  return String(number);
};

/** An old shop without rows. References are not checked while rows are inserted, so their order does not matter. */
export const createOldShop = async (): Promise<IOldShop> => {
  const url = await createCopyOf('template0');
  await query(url, SCHEMA);
  const columns = (await query(
    url,
    `select c.relname as "table", a.attname as name, format_type(a.atttypid, -1) as type,
       case when a.atttypid = 'varchar'::regtype and a.atttypmod > 0 then a.atttypmod - 4 end as length,
       a.attnotnull as "isRequired", pg_get_serial_sequence('public.' || quote_ident(c.relname), a.attname) is not null as "isSerial",
       case when t.typtype = 'e' then (select array_agg(enumlabel::text order by enumsortorder) from pg_enum where enumtypid = t.oid) end as labels,
       (select confrelid::regclass::text from pg_constraint where contype = 'f' and conrelid = c.oid and conkey = array[a.attnum] limit 1) as parent
     from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
     join pg_type t on t.oid = a.atttypid
     where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace order by c.relname, a.attnum`,
  )) as IOldColumn[];
  const columnsOf = (table: string) => columns.filter((column) => column.table === table);
  const insert = (table: string, entries: readonly (readonly [string, string])[]) =>
    `set session_replication_role = replica; insert into "${table}" (${entries.map(([name]) => `"${name}"`).join(', ')})
     values (${entries.map(([, value]) => value).join(', ')});`;

  return {
    url,
    insertRow: (table, values = {}) =>
      insert(
        table,
        columnsOf(table)
          .filter(({ name, isRequired, isSerial }) => name in values || (isRequired && !isSerial))
          .map(({ name, type, labels }) => [
            name,
            values[name] ?? (labels ? `'${labels[0]!}'` : (SAMPLES[type] ?? `'1'`)),
          ]),
      ),
    numberedRow: (table, number, values = {}) =>
      insert(
        table,
        columnsOf(table)
          .filter(({ name, isSerial }) => !isSerial || name in values)
          // Every second row has nothing in what may be empty.
          .map((column) => [
            column.name,
            values[column.name] ?? (column.isRequired || number % 2 === 0 ? numbered(column, number) : 'null'),
          ]),
      ),
  };
};

const cycle =
  (...labels: readonly string[]) =>
  (number: number) =>
    `'${labels[number % labels.length]!}'`;
type Rule = (number: number) => string;

/** Every value the old shop's code knows for a column without an enum, and what its checks ask of the others. */
export const OLD_VALUES: Readonly<Record<string, Readonly<Record<string, Rule>>>> = {
  ad_campaign: { status: cycle('paused', 'active', 'ended', 'reverted') },
  admin_alert: { status: cycle('open', 'resolved') },
  admin_marketing_draft: { status: cycle('draft', 'submitted') },
  buyback_payout: { direction: cycle('shop_pays', 'customer_pays') },
  buyback_request: {
    status: cycle(
      ...['submitted', 'need_more_evidence', 'quoted', 'awaiting_item', 'inspecting', 'awaiting_acceptance'],
      ...['reinspection_requested', 'awaiting_payout', 'completed', 'returning', 'cancelled'],
    ),
    conditionCaseStatus: cycle('pending', 'resolved', 'needs_evidence', 'rejected'),
    referenceCondition: cycle('new', 'preowned'),
    finalOffer: (number) => `'{"amountVnd": ${number * 100}}'`,
    tradeQuote: (number) => (number % 3 ? 'null' : `'{"differenceVnd": ${number % 2 ? -number : number}}'`),
  },
  checkout_session: {
    status: cycle('OPEN', 'PAID', 'COMPLETED', 'EXPIRED', 'CANCELLED', 'FAILED'),
    paymentPlan: cycle('deposit', 'full'),
  },
  commerce_evidence: {
    purpose: cycle(
      ...['reservation_payment', 'buyback', 'buyback_inspection', 'pawn', 'pawn_settlement', 'partner_verification'],
      ...['partner_bank', 'loyalty_claim', 'return'],
    ),
    mimeType: cycle('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'),
  },
  conversion_event: { status: cycle('sent', 'fake', 'skipped', 'failed') },
  coupon: { kind: cycle('standard', 'member_template', 'member'), budgetVnd: (number) => String(number * 10) },
  loyalty_claim: { status: cycle('submitted', 'approved', 'rejected') },
  loyalty_ledger: { kind: cycle('earn', 'historical', 'redeem', 'reverse') },
  loyalty_redemption: { status: cycle('issued', 'requested', 'fulfilled') },
  market_source: { status: cycle('ok', 'degraded', 'blocked', 'off') },
  market_trend_point: { geo: () => `'VN'` },
  marketing_asset: { kind: cycle('image', 'video') },
  marketing_budget_entry: { kind: cycle('reserve', 'release', 'spend') },
  marketing_campaign: { status: cycle('draft', 'active', 'paused', 'ended', 'reverted') },
  marketing_post: { status: cycle('scheduled', 'published', 'removed', 'failed') },
  money_operation: {
    status: cycle('requested', 'approved', 'completed', 'rejected', 'reconciliation'),
    purpose: cycle('hold_refund', 'pawn_credit_refund', 'purchase_refund', 'pawn_disposal_surplus'),
  },
  notification_delivery: { status: cycle('pending', 'sent', 'failed', 'skipped', 'cancelled') },
  order: {
    paymentPlan: (number) => ['null', `'deposit'`, `'full'`][number % 3]!,
    fulfillmentMethod: cycle('COURIER_COD', 'DIRECT_MEETING'),
    paymentSource: cycle('BANK_TRANSFER', 'CASH', 'COD', 'TRANSFER_PLUS_COD'),
    salesChannel: cycle('WEBSITE', 'COUNTER', 'ASSISTED'),
    total: (number) => String(number * 1000),
    subtotal: (number) => String(number * 1000),
  },
  order_package_plan: { status: cycle('PROPOSED', 'CONFIRMED', 'SUPERSEDED') },
  order_payment_link: {
    status: cycle(
      ...['PENDING', 'PAID', 'CANCELLED', 'EXPIRED', 'UNDERPAID', 'PROCESSING', 'FAILED', 'RECONCILIATION'],
    ),
    orderId: (number) => (number % 3 === 0 ? String(number) : 'null'),
    checkoutSessionId: (number) => (number % 3 === 1 ? String(number) : 'null'),
    reservationId: (number) => (number % 3 === 2 ? String(number) : 'null'),
  },
  order_prepayment: { kind: cycle('receipt', 'topup', 'refund') },
  order_shipment: {
    status: cycle(
      ...['CREATED', 'AWAITING_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED'],
      ...['RETURNING', 'RETURNED', 'EXCEPTION', 'CANCELLED'],
    ),
  },
  partner_guarantee_payment: { kind: cycle('receipt', 'refund') },
  partner_profile: {
    status: cycle(...['submitted', 'changes_requested', 'verified', 'rejected', 'restricted', 'suspended', 'closed']),
  },
  pawn_contract: {
    status: cycle(
      ...['submitted', 'quoted', 'accepted', 'contract_confirmed', 'in_custody', 'active', 'DUE_GRACE'],
      ...['OVERDUE_REVIEW', 'repaid', 'returned', 'cancelled', 'disposed'],
    ),
    conditionCaseStatus: cycle('pending', 'resolved', 'needs_evidence', 'rejected'),
  },
  pawn_disposal_entry: {
    kind: cycle('sale', 'sale_revision', 'repayment', 'surplus'),
    costsVnd: () => '0',
    orderItemId: (number) => (number % 4 < 2 ? String(number) : 'null'),
    receiptId: (number) => (number % 4 < 2 ? String(number) : 'null'),
    prepaymentId: () => 'null',
    statement: (number) => (number % 4 < 2 ? `'{"surplusVnd": ${number}}'` : 'null'),
    externalReference: (number) => (number % 4 < 2 ? 'null' : `'disposal-${number}'`),
  },
  pawn_payment: {
    // Shifted, so that every kind of payment meets every status of a contract.
    pawnContractId: (number) => String(((number + Math.floor((number - 1) / 12)) % 36) + 1),
    kind: cycle('disbursement', 'redemption', 'extension_credit', 'credit_refund'),
    amountVnd: (number) => String(number * 100),
    principalVnd: (number) => (number % 4 < 2 ? String(number * 100) : '0'),
    interestVnd: () => '0',
    creditAppliedVnd: () => '0',
  },
  payment_source: { verifiedBy: cycle('payos_webhook', 'payos_api') },
  product: {
    condition: cycle('new', 'preowned', 'display-piece', 'defective'),
    listingStatus: cycle('draft', 'review', 'rejected', 'approved', 'published', 'hidden'),
    assemblyState: cycle('unassembled', 'partially_assembled', 'assembled', 'painted'),
  },
  product_cost_profile: { status: cycle('DRAFT', 'APPROVED', 'RETIRED') },
  product_price_approval: { status: cycle('DRAFT', 'APPROVED', 'RETIRED') },
  reservation: {
    status: cycle(
      ...['awaiting_payment', 'holding', 'fully_paid', 'PAID_IN_FULL', 'delivery_requested', 'fulfilling'],
      ...['completed', 'expired', 'cancelled', 'cancel_requested'],
    ),
    deliveryMethod: cycle('delivery', 'pickup'),
  },
  reservation_payment: {
    kind: cycle(
      ...['receipt', 'unallocated_receipt', 'refund', 'refund_request', 'refund_approved', 'reversal', 'forfeit'],
    ),
  },
  return_request: {
    resolutionStatus: cycle('pending', 'offered', 'accepted', 'rejected', 'resolved'),
    resolutionTerms: (number) => `'{"outcome": "refund", "refundVnd": ${number}}'`,
  },
  sale_campaign: { kind: cycle('manual', 'weekly', 'weekly_rule') },
};
