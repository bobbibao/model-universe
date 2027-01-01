import { Inject, Injectable } from '@nestjs/common';
import { PayOS } from '@payos/node';
import { ConflictError, UnavailableError } from '#common/domain/errors.js';
import type { IPayoutGateway } from '../../application/ports/payout-gateway.interface.js';
import type { IPayoutRequest, IProviderPayout } from '../../domain/payout.js';
import { type IPayosPayoutOptions, PAYOS_PAYOUT_OPTIONS } from './payos-payout-options.interface.js';
import { payoutSchema } from './payos-payout.schema.js';

const TIMEOUT_MS = 20_000;

/**
 * The SDK refuses an answer that payOS did not sign. A call is never repeated by itself: the outcome of a failed one is
 * unknown, and the next check asks payOS about it.
 */
@Injectable()
export class PayosPayoutGateway implements IPayoutGateway {
  readonly canSend: boolean;
  private readonly client: PayOS | null;

  constructor(@Inject(PAYOS_PAYOUT_OPTIONS) { credentials, canSend, baseUrl }: IPayosPayoutOptions) {
    this.canSend = canSend && credentials !== null;
    this.client =
      credentials &&
      new PayOS({
        ...credentials,
        ...(baseUrl && { baseURL: baseUrl }),
        timeout: TIMEOUT_MS,
        maxRetries: 0,
        logLevel: 'off',
      });
  }

  get isEnabled(): boolean {
    return this.client !== null;
  }

  async create(request: IPayoutRequest): Promise<IProviderPayout> {
    if (!this.canSend) throw this.notConfigured();
    return this.ask(async ({ payouts }) => {
      const { id } = await payouts.create(
        {
          referenceId: request.referenceId,
          amount: request.amountVnd,
          description: request.description,
          toBin: request.bankBin,
          toAccountNumber: request.accountNumber,
        },
        request.referenceId,
      );
      return payoutSchema.parse(await payouts.get(id));
    });
  }

  get(providerId: string): Promise<IProviderPayout> {
    return this.ask(async ({ payouts }) => payoutSchema.parse(await payouts.get(providerId)));
  }

  findByReference(referenceId: string): Promise<IProviderPayout | null> {
    return this.ask(async ({ payouts }) => {
      const [found, ...others] = (await payouts.list({ referenceId, limit: 2 })).data;
      if (others.length > 0)
        throw new ConflictError('payOS has several payouts with this reference. Reconcile them first.', {
          reason: 'PAYOUT_MISMATCH',
        });
      return found ? payoutSchema.parse(await payouts.get(found.id)) : null;
    });
  }

  private async ask<T>(question: (client: PayOS) => Promise<T>): Promise<T> {
    if (!this.client) throw this.notConfigured();
    try {
      return await question(this.client);
    } catch (error) {
      if (error instanceof ConflictError) throw error;
      throw new UnavailableError('payOS did not confirm the payout. Check it again; do not request another refund.', {
        reason: 'PAYOUT_UNCONFIRMED',
        cause: error,
      });
    }
  }

  private notConfigured(): UnavailableError {
    return new UnavailableError('Payouts through payOS are not configured.', { reason: 'PAYOUT_NOT_CONFIGURED' });
  }
}
