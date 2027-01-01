import type { IPayoutRequest, IProviderPayout } from '../../domain/payout.js';

/**
 * Sends money from the shop's payout account. When it cannot answer, it rejects with `UnavailableError`: the outcome is
 * then unknown, and the money may have left.
 */
export interface IPayoutGateway {
  /** Without credentials, payOS cannot be asked anything. */
  readonly isEnabled: boolean;
  /** It may pay. Never while the owner pays refunds by hand; an earlier payout can still be looked up. */
  readonly canSend: boolean;
  create(request: IPayoutRequest): Promise<IProviderPayout>;
  get(providerId: string): Promise<IProviderPayout>;
  /** The payout of this reference; several are a `ConflictError`. */
  findByReference(referenceId: string): Promise<IProviderPayout | null>;
}

export const PAYOUT_GATEWAY = Symbol('PAYOUT_GATEWAY');
