import { UnavailableError } from '../../src/common/domain/errors/unavailable.error.js';
import type {
  CreateLinkOutcome,
  ICreateLinkRequest,
  IPaymentGateway,
  IProviderLink,
  IProviderPayment,
  IProviderTransaction,
} from '../../src/modules/sales/payments/application/ports/payment-gateway.interface.js';
import { InvalidPaymentSignatureError } from '../../src/modules/sales/payments/domain/invalid-payment-signature.error.js';

export const providerTransaction = (reference: string, amountVnd: number): IProviderTransaction => ({
  reference,
  amountVnd,
  bankBin: '970422',
  bankName: 'MB BANK',
  accountNumber: '0123456789',
  accountName: 'NGUYEN VAN A',
});

/** payOS as the tests of today's shop imitate it: it remembers what it was asked and answers what a test sets. */
export class FakePaymentGateway implements IPaymentGateway {
  isEnabled = true;
  readonly created: ICreateLinkRequest[] = [];
  readonly cancelled: number[] = [];
  /** What `getLink` answers per order code; a link without an answer is an outage. */
  readonly remote = new Map<number, Omit<IProviderLink, 'providerOrderCode' | 'verifiedBy'>>();
  /** Runs in the middle of a call, to let something else happen meanwhile; a rejection is an outage. */
  duringCreate: () => Promise<unknown> = () => Promise.resolve();
  duringCancel: () => Promise<unknown> = () => Promise.resolve();
  duplicateCodesLeft = 0;

  async createLink(request: ICreateLinkRequest): Promise<CreateLinkOutcome> {
    this.created.push(request);
    await this.duringCreate();
    if (this.duplicateCodesLeft > 0) {
      this.duplicateCodesLeft--;
      return { outcome: 'duplicate_order_code' };
    }
    const code = request.providerOrderCode;
    return {
      outcome: 'created',
      details: {
        providerLinkId: `link-${code}`,
        checkoutUrl: `https://pay.payos.vn/web/${code}`,
        qrCode: `000201-fixture-${code}`,
        bankBin: '970422',
        accountNumber: 'VQRFIXTURE1',
        accountName: 'MODEL UNIVERSE',
      },
    };
  }

  getLink(providerOrderCode: number): Promise<IProviderLink> {
    const link = this.remote.get(providerOrderCode);
    if (!link) return Promise.reject(new UnavailableError('payOS is down.', { reason: 'PAYMENT_UNAVAILABLE' }));
    return Promise.resolve({ ...link, providerOrderCode, verifiedBy: 'payos_api' });
  }

  async cancelLink(providerOrderCode: number): Promise<void> {
    this.cancelled.push(providerOrderCode);
    await this.duringCancel();
  }

  /** The body is the payment itself, signed with the word `valid`. */
  verifyWebhook(body: unknown): Promise<IProviderPayment | null> {
    const { signature, payment } = body as { signature?: string; payment?: IProviderPayment };
    if (signature !== 'valid') return Promise.reject(new InvalidPaymentSignatureError('Invalid payment signature.'));
    return Promise.resolve(payment ?? null);
  }
}
