import type { Client } from 'pg';
import { type ITable, type Row, type Side, withTables } from './catalog.js';

/** How the opening entries are named in the journal. */
export const OPENING_SOURCE = 'old_shop';

interface IOpeningBalance {
  readonly account: string;
  readonly side: 'debit' | 'credit';
  /** What a person reads in the journal. */
  readonly description: string;
  /** Rows of one amount, over the tables in their new names. A negative sum goes to the other side. */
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
export const OPENING_BALANCES: Readonly<Record<string, IOpeningBalance>> = {
  deposits_of_orders: {
    account: 'customer_deposits',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền khách trả trước của đơn chưa giao',
    amounts: `
      select prepaid_vnd - coalesce(
        (select sum(amount_vnd) from order_prepayment where order_id = open.id and kind = 'refund'), 0)
      from "order" open where status in ('PROCESSING', 'SHIPPED')`,
  },
  paid_checkouts: {
    account: 'customer_deposits',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền khách đã trả, đơn chưa kịp tạo',
    amounts: `select paid_vnd from checkout_session where status = 'PAID' and order_id is null`,
  },
  deposits_of_holds: {
    account: 'customer_deposits',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền cọc giữ hàng',
    amounts: `select held_vnd from (${HELD_BY_HOLD}) held where status not in ('cancelled', 'expired')`,
  },
  pawn_credit: {
    account: 'customer_deposits',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền gia hạn cầm cố trả trước',
    amounts: `select credit_vnd from (${PAWN_CREDIT}) credit where status not in ('repaid', 'returned')`,
  },
  refunds_of_orders: {
    account: 'refunds_payable',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền phải hoàn của đơn đã hủy',
    amounts: `
      select prepaid_vnd - coalesce(
        (select sum(amount_vnd) from order_prepayment where order_id = cancelled.id and kind = 'refund'), 0)
      from "order" cancelled where status = 'CANCELLED'`,
  },
  refunds_of_checkouts: {
    account: 'refunds_payable',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền khách đã trả, đơn không tạo được',
    amounts: `
      select paid_vnd from checkout_session
      where status in ('FAILED', 'EXPIRED', 'CANCELLED') and order_id is null`,
  },
  refunds_of_holds: {
    account: 'refunds_payable',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền cọc phải hoàn của giữ hàng đã kết thúc',
    amounts: `select held_vnd from (${HELD_BY_HOLD}) held where status in ('cancelled', 'expired')`,
  },
  refunds_of_returns: {
    account: 'refunds_payable',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền hoàn đã thỏa thuận cho hàng trả lại',
    amounts: `
      select (resolution_terms ->> 'refundVnd')::bigint from return_request where resolution_status = 'accepted'`,
  },
  refunds_of_pawns: {
    account: 'refunds_payable',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền gia hạn cầm cố còn thừa',
    amounts: `select credit_vnd from (${PAWN_CREDIT}) credit where status in ('repaid', 'returned')`,
  },
  surplus_of_pawns: {
    account: 'refunds_payable',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền dư thanh lý cầm cố',
    amounts: `select surplus_vnd - coalesce(surplus_paid_vnd, 0) from (${PAWN_SALES}) sales where surplus_vnd is not null`,
  },
  guarantees_of_partners: {
    account: 'partner_payables',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền bảo đảm của đối tác',
    amounts: `select case kind when 'receipt' then amount_vnd else -amount_vnd end from partner_guarantee_payment`,
  },
  buybacks: {
    account: 'buyback_payables',
    side: 'credit',
    description: 'Số dư đầu kỳ: tiền thu mua đã chốt, chưa trả',
    amounts: `
      select case when trade_quote is null then (final_offer ->> 'amountVnd')::bigint
        else greatest(-(trade_quote ->> 'differenceVnd')::bigint, 0) end
      from buyback_request where status = 'awaiting_payout'`,
  },
  pawn_loans: {
    account: 'pawn_loans_receivable',
    side: 'debit',
    description: 'Số dư đầu kỳ: tiền gốc cầm cố chưa thu',
    amounts: `
      select payment.principal_vnd * case payment.kind when 'disbursement' then 1 else -1 end
      from pawn_payment payment join pawn_contract contract on contract.id = pawn_contract_id
      where payment.kind in ('disbursement', 'redemption')
        and contract.status in ('active', 'DUE_GRACE', 'OVERDUE_REVIEW')`,
  },
  pawn_loans_of_goods_for_sale: {
    account: 'pawn_loans_receivable',
    side: 'debit',
    description: 'Số dư đầu kỳ: tiền gốc của món cầm cố đang thanh lý',
    amounts: `
      select payment.principal_vnd - least(payment.principal_vnd, greatest(0, coalesce(sales.net_vnd, 0)))
      from pawn_payment payment join pawn_contract contract on contract.id = pawn_contract_id
      left join (${PAWN_SALES}) sales on sales.pawn_contract_id = contract.id
      where payment.kind = 'disbursement' and contract.status = 'disposed'`,
  },
};

const nameOf = (source: string, account: string) => `Opening balance: ${source} (${account})`;

/** The opening balances out of the business tables of either database; one without an amount is left out. */
export async function readOpeningBalances(client: Client, tables: readonly ITable[], side: Side): Promise<Row[]> {
  const { rows } = await client.query<Row>(
    `${withTables(tables, side)}\n${Object.entries(OPENING_BALANCES)
      .map(
        ([source, { account, amounts }]) => `
        select '${nameOf(source, account)}' as name, sum(amount)::bigint as amount from (${amounts}) as entries(amount)
        having coalesce(sum(amount), 0) <> 0`,
      )
      .join('\nunion all ')}`,
  );
  return rows;
}

/** The same out of the journal, so that the report compares the entries with the old shop and not with themselves. */
export async function readOpeningEntries(target: Client): Promise<Row[]> {
  const { rows } = await target.query<Row & { source_id: string }>(
    `select 'Opening balance: ' || entry.source_id || ' (' || line.account_code || ')' as name,
       (case line.side when account.normal_side then line.amount_vnd else -line.amount_vnd end) as amount
     from finance.journal_entry entry
     join finance.journal_line line on line.entry_id = entry.id
     join finance.ledger_account account on account.code = line.account_code
     where entry.source_module = $1 and line.account_code <> 'opening_balance_equity'`,
    [OPENING_SOURCE],
  );
  return rows;
}

/** One entry for each balance, against the opening equity: its other half is the money in the bank and in cash. */
export async function writeOpeningBalances(target: Client, tables: readonly ITable[]): Promise<void> {
  const balances = new Map(
    (await readOpeningBalances(target, tables, 'target')).map(({ name, amount }) => [name, amount]),
  );
  for (const [source, { account, side, description }] of Object.entries(OPENING_BALANCES)) {
    const amount = BigInt(balances.get(nameOf(source, account)) ?? 0);
    if (amount === 0n) continue;
    const isOnDebit = (side === 'debit') === amount > 0n;
    const { rows } = await target.query<{ id: string }>(
      `insert into finance.journal_entry
         (idempotency_key, source_module, source_type, source_id, occurred_at, description)
       values ('opening-balance:' || $2, $1, 'opening_balance', $2, now(), $3) returning id`,
      [OPENING_SOURCE, source, description],
    );
    await target.query(
      `insert into finance.journal_line (entry_id, account_code, side, amount_vnd)
       values ($1, $2, $3, $5), ($1, 'opening_balance_equity', $4, $5)`,
      [
        rows[0]?.id,
        account,
        isOnDebit ? 'debit' : 'credit',
        isOnDebit ? 'credit' : 'debit',
        String(amount < 0n ? -amount : amount),
      ],
    );
  }
}
