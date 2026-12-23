/** Payouts have an account and keys of their own. */
export interface IPayosPayoutOptions {
  /** `null` turns payouts off. */
  readonly credentials: { readonly clientId: string; readonly apiKey: string; readonly checksumKey: string } | null;
  /** Another payOS server, for tests. */
  readonly baseUrl?: string;
}

export const PAYOS_PAYOUT_OPTIONS = Symbol('PAYOS_PAYOUT_OPTIONS');
