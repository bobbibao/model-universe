import type { IPayoutRequest, IProviderPayout } from '../../domain/payout.js';

/**
 * Sends money from the shop's payout account. When it cannot answer, it rejects with `UnavailableError`: the outcome is
 * then unknown, and the money may have left.
 */
export interface IPayoutGateway {
  /** Without credentials, refunds are paid by bank transfer. */
  readonly isEnabled: boolean;
  create(request: IPayoutRequest): Promise<IProviderPayout>;
  get(providerId: string): Promise<IProviderPayout>;
  /** The payout of this reference; several are a `ConflictError`. */
  findByReference(referenceId: string): Promise<IProviderPayout | null>;
}

export const PAYOUT_GATEWAY = Symbol('PAYOUT_GATEWAY');
