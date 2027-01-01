import { randomUUID } from 'node:crypto';
import { UnavailableError } from '#common/domain/errors.js';
import type { IPayoutGateway } from '#modules/sales/refunds/application/ports/payout-gateway.interface.js';
import type { IPayoutRequest, IProviderPayout, PayoutState } from '#modules/sales/refunds/domain/payout.js';

const unavailable = () => new UnavailableError('payOS did not confirm the payout.', { reason: 'PAYOUT_UNCONFIRMED' });

/** payOS payouts as the tests of the first shop imitate them. */
export class FakePayoutGateway implements IPayoutGateway {
  isEnabled = true;
  /** What payOS received, each a transfer of real money. */
  sent: (IPayoutRequest & { readonly providerId: string })[] = [];
  /** The state payOS reports for every transfer. */
  state: PayoutState = 'SUCCEEDED';
  /** `lost`: payOS takes the next request, but its answer never arrives. `refused`: it does not take it. */
  next: 'answered' | 'lost' | 'refused' = 'answered';
  /** Runs while payOS has a request and did not answer yet. */
  duringCreate: () => Promise<unknown> = () => Promise.resolve();
  /** Changes what payOS reports about a transfer. */
  report: (payout: IProviderPayout) => IProviderPayout = (payout) => payout;

  /** `mayPay`: what the setting `REFUND_PAYOUT_WAY` allows. */
  constructor(private readonly mayPay: boolean) {}

  get canSend(): boolean {
    return this.isEnabled && this.mayPay;
  }

  reset(): void {
    Object.assign(this, new FakePayoutGateway(this.mayPay));
  }

  async create(request: IPayoutRequest): Promise<IProviderPayout> {
    const { next } = this;
    this.next = 'answered';
    if (next === 'refused') throw unavailable();
    const providerId = `po-${randomUUID()}`;
    this.sent.push({ ...request, providerId });
    await this.duringCreate();
    if (next === 'lost') throw unavailable();
    return this.get(providerId);
  }

  get(providerId: string): Promise<IProviderPayout> {
    const payout = this.sent.find((one) => one.providerId === providerId);
    if (!payout) return Promise.reject(unavailable());
    const { referenceId, amountVnd, bankBin, accountNumber } = payout;
    const transfer = { referenceId, amountVnd, bankBin, accountNumber, state: this.state };
    return Promise.resolve(
      this.report({ providerId, referenceId, transfers: [{ ...transfer, transactionId: `tx-${providerId}` }] }),
    );
  }

  async findByReference(referenceId: string): Promise<IProviderPayout | null> {
    const payout = this.sent.find((one) => one.referenceId === referenceId);
    return payout ? this.get(payout.providerId) : null;
  }
}
