import type { IPaymentLinkRepository } from '../../src/modules/sales/payments/application/ports/payment-link.repository.interface.js';
import type { IPayableRef } from '../../src/modules/sales/payments/domain/payable.js';
import { PaymentLink, type PaymentLinkStatus } from '../../src/modules/sales/payments/domain/payment-link.js';

export class InMemoryPaymentLinkRepository implements IPaymentLinkRepository {
  private readonly rows = new Map<number, PaymentLink['props'] & { checkedAt: Date }>();

  /** The stored links, oldest first. */
  get all(): PaymentLink[] {
    return [...this.rows.values()].map((row) => PaymentLink.restore(row));
  }

  nextId(): Promise<number> {
    return Promise.resolve(this.rows.size + 1);
  }

  add(link: PaymentLink): Promise<void> {
    return this.save(link);
  }

  lockById(id: number): Promise<PaymentLink | null> {
    return this.find((link) => link.props.id === id);
  }

  lockByProviderOrderCode(providerOrderCode: number): Promise<PaymentLink | null> {
    return this.find((link) => link.props.providerOrderCode === providerOrderCode);
  }

  save({ props }: PaymentLink): Promise<void> {
    this.rows.set(props.id, { ...props, checkedAt: new Date() });
    return Promise.resolve();
  }

  async countAttempts(payable: IPayableRef): Promise<number> {
    return (await this.listByStatus(payable)).length;
  }

  async findPayable(payable: IPayableRef, amountVnd: number, payableAfter: Date): Promise<PaymentLink | null> {
    const pending = await this.listByStatus(payable, ['PENDING']);
    return (
      pending.findLast(
        ({ props }) => props.amountVnd === amountVnd && props.details !== null && props.expiresAt > payableAfter,
      ) ?? null
    );
  }

  listByStatus({ type, id }: IPayableRef, statuses?: readonly PaymentLinkStatus[]): Promise<PaymentLink[]> {
    return Promise.resolve(
      this.all.filter(
        ({ props }) =>
          props.payable.type === type && props.payable.id === id && (!statuses || statuses.includes(props.status)),
      ),
    );
  }

  listUnchecked({ checkedBefore, expiresAfter, limit }: Parameters<IPaymentLinkRepository['listUnchecked']>[0]) {
    const unchecked = [...this.rows.values()]
      .filter(({ checkedAt, expiresAt }) => checkedAt < checkedBefore && expiresAt > expiresAfter)
      .map((row) => PaymentLink.restore(row))
      .filter((link) => link.isOpen);
    return Promise.resolve(unchecked.slice(0, limit));
  }

  markChecked(id: number): Promise<void> {
    const row = this.rows.get(id);
    if (row) row.checkedAt = new Date();
    return Promise.resolve();
  }

  private find(matches: (link: PaymentLink) => boolean): Promise<PaymentLink | null> {
    return Promise.resolve(this.all.find(matches) ?? null);
  }
}
