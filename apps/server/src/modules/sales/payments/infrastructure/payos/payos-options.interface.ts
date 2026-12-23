export interface IPayosOptions {
  /** `null` turns online payment off. */
  readonly credentials: { readonly clientId: string; readonly apiKey: string; readonly checksumKey: string } | null;
  /** Another payOS server, for tests. */
  readonly baseUrl?: string;
}

export const PAYOS_OPTIONS = Symbol('PAYOS_OPTIONS');
/** Payouts have an account and keys of their own. */
export const PAYOS_PAYOUT_OPTIONS = Symbol('PAYOS_PAYOUT_OPTIONS');
