import { type ITable, type Row, withTables } from './catalog.js';
import { WAITING_MESSAGES } from './messages.js';

/** Columns marked "no FK today", by the table they point at. */
const UNENFORCED_REFERENCES: Readonly<Record<string, readonly string[]>> = {
  user: [
    'product.target_price_approved_by_user_id',
    'product_condition_type.created_by_user_id',
    'catalog_intake.actor_user_id',
    'product_price_approval.proposed_by_user_id',
    'product_price_approval.approved_by_user_id',
    'product_price_approval.retired_by_user_id',
    'product_cost_profile.proposed_by_user_id',
    'product_cost_profile.approved_by_user_id',
    'product_cost_profile.retired_by_user_id',
    'checkout_session.user_id',
    'order.confirmed_by_user_id',
    'order_shipment.created_by_user_id',
    'order_shipment_event.actor_user_id',
    'order_package_plan.created_by_user_id',
    'shipment_print_batch.created_by_user_id',
    'voucher_claim.user_id',
    'sale_campaign.created_by_user_id',
    'promotion_audit.actor_user_id',
    'recommendation_event.user_id',
    'marketing_asset.uploaded_by_user_id',
    'admin_marketing_draft.created_by_user_id',
    'agent_action.approver_user_id',
    'agent_approval.approver_user_id',
    'agent_setting.updated_by_user_id',
    'agent_setting_audit.changed_by_user_id',
    'admin_alert.resolved_by_user_id',
  ],
  partner_profile: ['model_family.partner_id'],
  product: [
    'product_price_approval.product_id',
    'product_cost_profile.product_id',
    'recommendation_event.product_id',
    'recommendation_event.source_product_id',
    'buyback_request.reference_product_id',
    'pawn_contract.reference_product_id',
  ],
  order: [
    'checkout_session.order_id',
    'payment_link.order_id',
    'order_shipment.order_id',
    'order_package_plan.order_id',
    'conversion_event.order_id',
    'admin_alert.order_id',
  ],
  reservation: ['coupon.reserved_hold_id'],
  coupon: ['reservation.coupon_id', 'coupon.template_id', 'voucher_claim.coupon_id'],
  shipment_print_batch: ['order_shipment.print_batch_id'],
  order_package_plan: ['order_shipment.package_plan_id'],
  order_shipment: ['order_shipment_event.shipment_id'],
  category: ['recommendation_event.category_id'],
};

/** What already looks wrong in the old data. Each query lists what to look at, by id; nothing is repaired. */
const WARNINGS: Readonly<Record<string, string>> = {
  'Order totals that do not add up': `
    select id from "order"
    where total_vnd <> subtotal_vnd - discount_vnd + shipping_fee_vnd - shipping_discount_vnd + tax_vnd`,
  'Delivered, paid orders without a receipt': `
    select id from "order" delivered where status = 'DELIVERED' and payment_status = 'PAID' and total_vnd > 0
      and not exists (select from order_receipt where order_id = delivered.id)
      and not exists (select from order_prepayment where order_id = delivered.id and kind <> 'refund')`,
  'Payment links for something that is gone': `
    select id from payment_link link where not case payable_type
      when 'reservation' then exists (select from reservation where id = link.payable_id)
      when 'checkout_session' then exists (select from checkout_session where id = link.payable_id)
      else exists (select from "order" where id = link.payable_id) end`,
};

/** Money a person has to look at, every record as `id: amount in VND`. */
const TO_DECIDE: Readonly<Record<string, string>> = {
  'Paid checkouts that never became an order (owed to the customer, unless paid back by hand)': `
    select id || ': ' || paid_vnd from checkout_session where paid_vnd > 0 and order_id is null and status <> 'OPEN'`,
  'Trade-ins where the customer still owes the difference (not in the journal)': `
    select id || ': ' || (trade_quote ->> 'differenceVnd') from buyback_request
    where status = 'awaiting_payout' and (trade_quote ->> 'differenceVnd')::bigint > 0`,
};

/** What the worker of the new shop sends as soon as it starts. */
const TO_SEND: Readonly<Record<string, string>> = {
  'Emails that would still go out': `select id from (${WAITING_MESSAGES}) waiting where channel = 'email'`,
  'Telegram messages that would still go out': `select id from (${WAITING_MESSAGES}) waiting where channel = 'telegram'`,
};

const ORPHANS = Object.fromEntries(
  Object.entries(UNENFORCED_REFERENCES).flatMap(([parent, references]) =>
    references.map((reference) => {
      const [table = '', column = ''] = reference.split('.');
      const sql = `
        select ${column} from "${table}" child
        where ${column} is not null and not exists (select from "${parent}" where id = child.${column})`;
      return [`${reference} without its ${parent}`, sql];
    }),
  ),
);

export function warningsSql(tables: readonly ITable[], sequences: readonly Row[]): string {
  const queries = {
    ...WARNINGS,
    ...TO_SEND,
    ...ORPHANS,
    'Development or fixture rows': tables
      .map(({ name }) => `select '${name}' from "${name}" entry where entry::text like any ('{%DEV-FIN-%,%[DEV]%}')`)
      .join(' union all '),
    'Sequences behind the newest id': sequences
      .map(({ name, last_value, is_called }) => {
        const [, table = '', column = ''] = name?.split('.') ?? [];
        return `select '${table}' from "${table}" having max(${column}) > ${last_value} - ${is_called === 't' ? 0 : 1}`;
      })
      .join(' union all '),
  };
  return `${withTables(tables, 'source')}\n${Object.entries({ ...TO_DECIDE, ...queries })
    .map(
      ([warning, sql]) => `
        select '${warning}' as name, count(*), (array_agg(distinct example))${warning in TO_DECIDE ? '' : '[1:10]'}::text as examples
        from (select id::text from (${sql}) as found(id)) as rows(example) having count(*) > 0`,
    )
    .join('\nunion all ')}`;
}
