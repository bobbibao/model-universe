export interface IReceivingAccount {
  readonly bankName: string;
  readonly accountNumber: string;
  readonly accountHolder: string;
}

export interface IPaymentOptions {
  /** How long a QR stays payable: the checkout countdown. */
  readonly linkMinutes: number;
  readonly shopPublicUrl: string;
  /** Where customers transfer the money by hand; `null` until the shop set it. */
  readonly receivingAccount: IReceivingAccount | null;
}

export const PAYMENT_OPTIONS = Symbol('PAYMENT_OPTIONS');
