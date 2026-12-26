import type { PaymentLink } from '../../domain/payment-link.entity.js';

/** What the checkout shows: the QR, the receiving account and the countdown against the server's clock. */
export interface IPaymentLinkView {
  readonly checkoutUrl: string;
  readonly amountVnd: number;
  readonly expiresAt: Date;
  readonly serverTime: Date;
  readonly qrCode: string | null;
  readonly bankBin: string | null;
  readonly accountNumber: string | null;
  readonly accountName: string | null;
  readonly description: string;
}

/** `null` while the provider has not created the link. */
export const toPaymentLinkView = ({ props, description }: PaymentLink): IPaymentLinkView | null => {
  if (!props.details) return null;
  const { checkoutUrl, qrCode, bankBin, accountNumber, accountName } = props.details;
  return {
    checkoutUrl,
    amountVnd: props.amountVnd,
    expiresAt: props.expiresAt,
    serverTime: new Date(),
    qrCode,
    bankBin,
    accountNumber,
    accountName,
    description,
  };
};
