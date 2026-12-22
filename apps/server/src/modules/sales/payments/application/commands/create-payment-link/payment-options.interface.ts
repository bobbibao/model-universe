export interface IPaymentOptions {
  /** How long a QR stays payable: the checkout countdown. */
  readonly linkMinutes: number;
  readonly shopPublicUrl: string;
}

export const PAYMENT_OPTIONS = Symbol('PAYMENT_OPTIONS');
