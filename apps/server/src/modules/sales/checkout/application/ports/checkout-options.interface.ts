export interface ICheckoutOptions {
  /** 32 bytes that sign the quotes of carts. */
  readonly quoteKey: Buffer;
  /** How long a checkout holds its stock and shows its QR. */
  readonly sessionMinutes: number;
  /** How long an order without an online payment waits for its transfer. */
  readonly orderPaymentHours: number;
}

export const CHECKOUT_OPTIONS = Symbol('CHECKOUT_OPTIONS');
