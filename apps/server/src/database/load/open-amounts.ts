import type { Client } from 'pg';
import { type ITable, type Row, type Side, withTables } from './catalog.js';

interface IOpenAmount {
  readonly kind: 'customer deposits' | 'refunds to pay' | 'partners' | 'buybacks to pay' | 'pawn loans to collect';
  /** Rows of one amount, over the tables in their new names. */
  readonly amounts: string;
}

const HELD_BY_HOLD = `
  select hold.status, coalesce((
    select sum(case when kind in ('receipt', 'unallocated_receipt') then amount_vnd else -amount_vnd end)
    from reservation_payment where reservation_id = hold.id
      and kind in ('receipt', 'unallocated_receipt', 'refund', 'reversal', 'forfeit')), 0)
    - hold.deposit_transferred_vnd as held_vnd
  from reservation hold`;

const PAWN_CREDIT = `
  select contract.status, (
    select coalesce(sum(case kind
      when 'extension_credit' then amount_vnd when 'credit_refund' then -amount_vnd else -credit_applied_vnd end), 0)
    from pawn_payment where pawn_contract_id = contract.id) as credit_vnd
  from pawn_contract contract`;

/** Accepted sale of the goods, what a customer still paid, and what they got: the order of the signed terms. */
const PAWN_SALES = `
  select pawn_contract_id, sum(case kind when 'surplus' then -amount_vnd else amount_vnd end) - sum(costs_vnd) as net_vnd,
    sum(amount_vnd) filter (where kind = 'surplus') as surplus_paid_vnd,
    (array_agg((statement ->> 'surplusVnd')::bigint order by id desc)
      filter (where kind in ('sale', 'sale_revision')))[1] as surplus_vnd
  from pawn_disposal_entry group by pawn_contract_id`;

/** What the shop owed and was owed when the old one stopped. The rules are those of the old shop's own services. */
export const OPEN_AMOUNTS: Readonly<Record<string, IOpenAmount>> = {
  deposits_of_orders: {
    kind: 'customer deposits',
    amounts: `
      select prepaid_vnd - coalesce(
        (select sum(amount_vnd) from order_prepayment where order_id = open.id and kind = 'refund'), 0)
      from "order" open where status in ('PROCESSING', 'SHIPPED')`,
  },
  paid_checkouts: {
    kind: 'customer deposits',
    amounts: `select paid_vnd from checkout_session where status = 'PAID' and order_id is null`,
  },
  deposits_of_holds: {
    kind: 'customer deposits',
    amounts: `select held_vnd from (${HELD_BY_HOLD}) held where status not in ('cancelled', 'expired')`,
  },
  pawn_credit: {
    kind: 'customer deposits',
    amounts: `select credit_vnd from (${PAWN_CREDIT}) credit where status not in ('repaid', 'returned')`,
  },
  refunds_of_orders: {
    kind: 'refunds to pay',
    amounts: `
      select prepaid_vnd - coalesce(
        (select sum(amount_vnd) from order_prepayment where order_id = cancelled.id and kind = 'refund'), 0)
      from "order" cancelled where status = 'CANCELLED'`,
  },
  refunds_of_checkouts: {
    kind: 'refunds to pay',
    amounts: `
      select paid_vnd from checkout_session
      where status in ('FAILED', 'EXPIRED', 'CANCELLED') and order_id is null`,
  },
  refunds_of_holds: {
    kind: 'refunds to pay',
    amounts: `select held_vnd from (${HELD_BY_HOLD}) held where status in ('cancelled', 'expired')`,
  },
  refunds_of_returns: {
    kind: 'refunds to pay',
    amounts: `
      select (resolution_terms ->> 'refundVnd')::bigint from return_request where resolution_status = 'accepted'`,
  },
  refunds_of_pawns: {
    kind: 'refunds to pay',
    amounts: `select credit_vnd from (${PAWN_CREDIT}) credit where status in ('repaid', 'returned')`,
  },
  surplus_of_pawns: {
    kind: 'refunds to pay',
    amounts: `select surplus_vnd - coalesce(surplus_paid_vnd, 0) from (${PAWN_SALES}) sales where surplus_vnd is not null`,
  },
  guarantees_of_partners: {
    kind: 'partners',
    amounts: `select case kind when 'receipt' then amount_vnd else -amount_vnd end from partner_guarantee_payment`,
  },
  buybacks: {
    kind: 'buybacks to pay',
    amounts: `
      select case when trade_quote is null then (final_offer ->> 'amountVnd')::bigint
        else greatest(-(trade_quote ->> 'differenceVnd')::bigint, 0) end
      from buyback_request where status = 'awaiting_payout'`,
  },
  pawn_loans: {
    kind: 'pawn loans to collect',
    amounts: `
      select payment.principal_vnd * case payment.kind when 'disbursement' then 1 else -1 end
      from pawn_payment payment join pawn_contract contract on contract.id = pawn_contract_id
      where payment.kind in ('disbursement', 'redemption')
        and contract.status in ('active', 'DUE_GRACE', 'OVERDUE_REVIEW')`,
  },
  pawn_loans_of_goods_for_sale: {
    kind: 'pawn loans to collect',
    amounts: `
      select payment.principal_vnd - least(payment.principal_vnd, greatest(0, coalesce(sales.net_vnd, 0)))
      from pawn_payment payment join pawn_contract contract on contract.id = pawn_contract_id
      left join (${PAWN_SALES}) sales on sales.pawn_contract_id = contract.id
      where payment.kind = 'disbursement' and contract.status = 'disposed'`,
  },
};

/** The same questions to either database; what is not open is left out. */
export async function readOpenAmounts(client: Client, tables: readonly ITable[], side: Side): Promise<Row[]> {
  const { rows } = await client.query<Row>(
    `${withTables(tables, side)}\n${Object.entries(OPEN_AMOUNTS)
      .map(
        ([source, { kind, amounts }]) => `
        select 'Open: ${source} (${kind})' as name, sum(amount)::bigint as amount from (${amounts}) as entries(amount)
        having coalesce(sum(amount), 0) <> 0`,
      )
      .join('\nunion all ')}`,
  );
  return rows;
}
