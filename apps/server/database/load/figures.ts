import { type ITable, type Side, withTables } from './catalog.js';

/**
 * "Money the load report compares" of docs/MAPPING.md. Each query gives rows of (part, amount) in the new names; the
 * report shows their count and sum per part.
 */
export const FIGURES: Readonly<Record<string, string>> = {
  'Received before delivery': `
    select kind || case when external_reference like 'HOLD-%' then ' moved from a reservation' else '' end, amount_vnd
    from order_prepayment where kind in ('receipt', 'topup')`,
  'Received on delivery': `
    select 'receipt', amount_vnd from order_receipt`,
  'Paid back': `
    select 'before delivery', amount_vnd from order_prepayment where kind = 'refund'
    union all select 'after delivery', merchandise_vnd::bigint + shipping_vnd + tax_vnd from order_refund`,
  'Reservation money held': `
    select 'held', case when kind in ('receipt', 'unallocated_receipt') then amount_vnd else -amount_vnd end
    from reservation_payment where kind in ('receipt', 'unallocated_receipt', 'refund', 'reversal', 'forfeit')
    union all select 'held', -deposit_transferred_vnd from reservation where deposit_transferred_vnd <> 0`,
  'Owed on cancelled orders': `
    select 'owed', prepaid_vnd - coalesce(
      (select sum(amount_vnd) from order_prepayment where order_id = cancelled.id and kind = 'refund'), 0)
    from "order" cancelled where status = 'CANCELLED' and prepaid_vnd <> 0`,
  'Open orders, payouts, refunds': `
    select 'order ' || status, total_vnd from "order"
    union all select 'money operation ' || status, amount_vnd from money_operation
    union all select 'return ' || status,
      (select coalesce(sum(refund_amount_vnd), 0) from return_item where return_request_id = request.id)
    from return_request request`,
  'Trade-ins agreed, not paid': `
    select case when difference_vnd > 0 then 'customer pays' else 'shop pays' end,
      abs(coalesce(difference_vnd, offer_vnd))
    from (
      select (trade_quote ->> 'differenceVnd')::bigint, (final_offer ->> 'amountVnd')::bigint
      from buyback_request where status = 'awaiting_payout'
    ) agreed(difference_vnd, offer_vnd) where offer_vnd is not null`,
  'Pawn loans outstanding': `
    select 'principal', case payment.kind when 'disbursement' then principal_vnd else -principal_vnd end
    from pawn_payment payment join pawn_contract contract on contract.id = pawn_contract_id
    where payment.kind in ('disbursement', 'redemption')
      and contract.status in ('active', 'DUE_GRACE', 'OVERDUE_REVIEW')`,
  'Pawn interest credit': `
    select 'credit', case kind
      when 'extension_credit' then amount_vnd when 'credit_refund' then -amount_vnd else -credit_applied_vnd end
    from pawn_payment`,
  'Held for sellers': `
    select 'held', case kind when 'receipt' then amount_vnd else -amount_vnd end from partner_guarantee_payment`,
  Points: `
    select case when sum(balance_delta) < 0 then 'customers in debt' else 'other customers' end, sum(balance_delta)
    from loyalty_ledger group by user_id`,
  Stock: `
    select 'in stock', stock from product
    union all select 'allocated to reservations', quantity from reservation where inventory_allocated`,
};

export const figuresSql = (tables: readonly ITable[], side: Side): string =>
  `${withTables(tables, side)}\n${Object.entries(FIGURES)
    .map(
      ([figure, sql]) => `
        select '${figure}: ' || part as name, count(*), sum(amount) as total
        from (${sql}) as entries(part, amount) group by part`,
    )
    .join('\nunion all ')}`;
