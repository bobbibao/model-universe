import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import {
  assertSaleUnchanged,
  disposalAmounts,
  type IDisposalAmounts,
  type IDisposalEntry,
  type IDisposalSale,
  latestSales,
  saleProceeds,
  type ISaleRecords,
} from '../../../domain/pawns/pawn-disposal.policy.js';
import { OrdersFacade } from '../../../../../sales/orders/index.js';
import type { Pawn } from '../../../domain/pawns/pawn.entity.js';
import {
  type IPawnRepository,
  type IRecordedDisposalEntry,
  PAWN_REPOSITORY,
} from '../ports/pawn.repository.interface.js';
import { PaymentsFacade } from '../../../../../sales/payments/index.js';
import { SaleReturnsRegistry } from '../../shared/services/sale-returns.registry.js';

export interface IDisposalSummary extends IDisposalAmounts {
  /** The proceeds of a sale changed after the customer signed. */
  readonly reconciliationRequired: boolean;
  readonly sales: readonly (IDisposalSale & { readonly recorded: boolean })[];
  readonly entries: readonly IRecordedDisposalEntry[];
}

/** The sale of a unit that was disposed of, and where its money went. */
@Injectable()
export class DisposalReader {
  constructor(
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    private readonly orders: OrdersFacade,
    private readonly payments: PaymentsFacade,
    private readonly returns: SaleReturnsRegistry,
  ) {}

  /** Before a write, lock the order of the sale first, and then the contract. */
  async sale(pawn: Pawn, orderItemId: number, transaction?: ITransaction): Promise<IDisposalSale> {
    const { productId, disposedAt } = pawn.props;
    const order = await this.orders.findByLine(orderItemId, transaction);
    if (!order || productId === null || !disposedAt) throw new NotFoundError('Choose the sale of this very unit.');
    const records = await this.recordsOf(order.id, transaction);
    return saleProceeds({ ...order, ...records }, orderItemId, productId, disposedAt);
  }

  private async recordsOf(orderId: number, transaction?: ITransaction): Promise<ISaleRecords> {
    const transfers = await this.payments.listTransfers([orderId], transaction);
    return {
      receipt: transfers.find(({ kind }) => kind === 'collection') ?? null,
      prepayment: transfers.find(({ kind }) => kind === 'receipt') ?? null,
      ...(await this.returns.findOfOrder(orderId, transaction)),
    };
  }

  /** The entry a sale would add to the ledger, to see what it changes. */
  plannedSale(sale: Pick<IDisposalEntry, 'orderItemId' | 'amountVnd' | 'costsVnd'>, createdAt: Date): IDisposalEntry {
    return { id: 0, kind: 'sale', ...sale, externalReference: null, statement: null, createdAt };
  }

  /** `entries`: the ledger, and with it what is about to be written. */
  async amounts(
    pawn: Pawn,
    entries: readonly IDisposalEntry[],
    at: Date,
    transaction?: ITransaction,
  ): Promise<IDisposalAmounts> {
    const { id, terms, disbursedAt, disposalSettledAt } = pawn.props;
    if (!terms || !disbursedAt) throw new ConflictError('No money was paid out for this contract.');
    const payments = await this.pawns.listPayments(id, transaction);
    const { principalVnd, policy } = terms;
    return disposalAmounts({ principalVnd, policy, disbursedAt, settledAt: disposalSettledAt, payments }, entries, at);
  }

  /** Every recorded sale is still what the customer signed for. */
  async assertReconciled(pawn: Pawn, entries: readonly IDisposalEntry[], transaction?: ITransaction): Promise<void> {
    for (const { orderItemId, statement } of latestSales(entries))
      if (orderItemId !== null) assertSaleUnchanged(statement, await this.sale(pawn, orderItemId, transaction));
  }

  /** `null` for a contract that was not disposed of. */
  async summary(pawn: Pawn, transaction?: ITransaction): Promise<IDisposalSummary | null> {
    const { id, status, productId } = pawn.props;
    if (status !== 'disposed') return null;
    const entries = await this.pawns.listDisposalEntries(id, transaction);
    const sales: IDisposalSummary['sales'][number][] = [];
    for (const orderItemId of productId === null ? [] : await this.orders.listLineIds(productId)) {
      const sale = await this.unlessRefused(this.sale(pawn, orderItemId));
      if (sale) sales.push({ ...sale, recorded: entries.some((entry) => entry.orderItemId === orderItemId) });
    }
    return {
      ...(await this.amounts(pawn, entries, new Date(), transaction)),
      reconciliationRequired:
        (await this.unlessRefused(this.assertReconciled(pawn, entries).then(() => true))) === null,
      sales,
      entries,
    };
  }

  /** `null` for a sale that cannot be used yet, such as one that is not delivered. */
  private unlessRefused<T>(work: Promise<T>): Promise<T | null> {
    return work.catch((error: unknown) => {
      if (error instanceof ConflictError || error instanceof NotFoundError) return null;
      throw error;
    });
  }
}
