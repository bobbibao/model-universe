import { QueryTypes, type Sequelize, type Transaction } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type {
  IAppliedReceipt,
  IPayableSnapshot,
  IPayableSource,
  PayableType,
} from '../../src/modules/sales/payments/index.js';
import { toSequelizeTransaction } from '#platform/database/sequelize-transaction.js';

export type PayableRow = Omit<IPayableSnapshot, 'buyer'>;

const TABLE = 'public.fake_payable';
const COLUMNS = {
  ownerUserId: 'owner_user_id',
  totalVnd: 'total_vnd',
  prepaidVnd: 'prepaid_vnd',
  upfrontDueVnd: 'upfront_due_vnd',
  isOpen: 'is_open',
  isCancelled: 'is_cancelled',
  cancellationFeeVnd: 'cancellation_fee_vnd',
  hasWaybill: 'has_waybill',
  awaitsCollection: 'awaits_collection',
  paymentDueAt: 'payment_due_at',
} as const satisfies Record<keyof PayableRow, string>;
const keys = Object.keys(COLUMNS) as (keyof PayableRow)[];

/** The order a paid checkout session becomes. */
export const orderIdOfSession = (sessionId: number): number => 1_000_000 + sessionId;

/** Orders or checkout sessions as their own module will offer them: a real table, with real row locks. */
export class FakePayableSource implements IPayableSource {
  /** Set it to make `applyReceipt` fail after it wrote its change. */
  failure: Error | null = null;
  readonly received: IAppliedReceipt[] = [];

  constructor(
    readonly type: PayableType,
    private readonly sequelize: Sequelize,
  ) {}

  static async createTable(sequelize: Sequelize): Promise<void> {
    await sequelize.query(`CREATE TABLE IF NOT EXISTS ${TABLE} (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, owner_user_id integer, total_vnd integer NOT NULL,
      prepaid_vnd integer NOT NULL, upfront_due_vnd integer NOT NULL, is_open boolean NOT NULL,
      is_cancelled boolean NOT NULL, cancellation_fee_vnd integer NOT NULL,
      has_waybill boolean NOT NULL, awaits_collection boolean NOT NULL, payment_due_at timestamptz NOT NULL)`);
    // The ledgers refer to real users and orders: the buyer, the staff member, and the orders `add` creates.
    await sequelize.query(`INSERT INTO identity."user"
        (id, email, password_hash, first_name, last_name, created_at, updated_at)
      SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 9]) id
      ON CONFLICT DO NOTHING`);
  }

  /** A deposit of 200,000 is due on an open 1,000,000 VND purchase of user 1, unless a test says otherwise. */
  async add(facts: Partial<PayableRow> = {}): Promise<number> {
    const row: PayableRow = {
      ownerUserId: 1,
      totalVnd: 1_000_000,
      prepaidVnd: 0,
      upfrontDueVnd: 200_000,
      isOpen: true,
      isCancelled: false,
      cancellationFeeVnd: 0,
      hasWaybill: false,
      awaitsCollection: false,
      paymentDueAt: new Date(Date.now() + 24 * 3_600_000),
      ...facts,
    };
    const [added] = await this.sequelize.query<{ id: number }>(
      `INSERT INTO ${TABLE} (${keys.map((key) => COLUMNS[key]).join(', ')})
       VALUES (${keys.map((key) => `:${key}`).join(', ')}) RETURNING id`,
      { replacements: { ...row }, type: QueryTypes.SELECT },
    );
    const { id } = added!;
    await this.sequelize.query(
      `INSERT INTO orders."order"
         (id, subtotal_vnd, total_vnd, recipient_name, phone, address, city, created_at, updated_at)
       VALUES (:orderId, :totalVnd, :totalVnd, '-', '-', '-', '-', now(), now())`,
      {
        replacements: {
          orderId: this.type === 'checkout_session' ? orderIdOfSession(id) : id,
          totalVnd: row.totalVnd,
        },
      },
    );
    return id;
  }

  async change(id: number, facts: Partial<PayableRow>, transaction?: Transaction): Promise<void> {
    const changed = keys.filter((key) => key in facts).map((key) => `${COLUMNS[key]} = :${key}`);
    await this.sequelize.query(`UPDATE ${TABLE} SET ${changed.join(', ')} WHERE id = :id`, {
      replacements: { ...facts, id },
      transaction: transaction ?? null,
    });
  }

  async find(id: number, transaction?: ITransaction): Promise<IPayableSnapshot | null> {
    const [row] = await this.sequelize.query<PayableRow>(
      `SELECT ${keys.map((key) => `${COLUMNS[key]} AS "${key}"`).join(', ')} FROM ${TABLE} WHERE id = :id
       ${transaction ? 'FOR UPDATE' : ''}`,
      {
        replacements: { id },
        type: QueryTypes.SELECT,
        transaction: transaction ? toSequelizeTransaction(transaction) : null,
      },
    );
    return row ? { ...row, buyer: { name: 'Nguyễn Văn A', phone: '0900000000', email: null } } : null;
  }

  async listRefundable(): Promise<number[]> {
    const rows = await this.sequelize.query<{ id: number }>(
      `SELECT id FROM ${TABLE}
       WHERE is_cancelled AND prepaid_vnd > 0 AND cancellation_fee_vnd = 0 AND owner_user_id IS NOT NULL ORDER BY id`,
      { type: QueryTypes.SELECT },
    );
    return rows.map(({ id }) => id);
  }

  async applyReceipt(id: number, receipt: IAppliedReceipt, transaction: ITransaction): Promise<number> {
    const isSession = this.type === 'checkout_session';
    const facts =
      receipt.kind === 'collection'
        ? { awaitsCollection: false }
        : { prepaidVnd: receipt.receivedVnd, ...(isSession && { isOpen: false }) };
    await this.change(id, facts, toSequelizeTransaction(transaction));
    if (this.failure) throw this.failure;
    this.received.push(receipt);
    return isSession ? orderIdOfSession(id) : id;
  }
}
