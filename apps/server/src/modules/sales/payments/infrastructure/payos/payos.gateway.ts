import { Inject, Injectable } from '@nestjs/common';
import { APIError, PayOS, type Webhook } from '@payos/node';
import { circuitBreaker, ConsecutiveBreaker, ExponentialBackoff, handleWhen, retry, wrap } from 'cockatiel';
import { UnavailableError } from '../../../../../common/domain/errors/unavailable.error.js';
import type {
  CreateLinkOutcome,
  ICreateLinkRequest,
  IPaymentGateway,
  IProviderLink,
  IProviderPayment,
} from '../../application/ports/payment-gateway.interface.js';
import { InvalidPaymentSignatureError } from '../../domain/invalid-payment-signature.error.js';
import { type IPayosOptions, PAYOS_OPTIONS } from './payos-options.interface.js';
import { createdLinkSchema, linkStatusSchema, webhookPaymentSchema } from './payos.schema.js';

const DUPLICATE_ORDER_CODE = '231';
const TIMEOUT_MS = 20_000;

/** payOS did not answer, or answered that it is broken; a refused request says nothing about its health. */
const isOutage = (error: unknown): boolean =>
  error instanceof APIError && (error.status === undefined || error.status >= 500);

@Injectable()
export class PayosGateway implements IPaymentGateway {
  private readonly client: PayOS | null;
  private readonly breaker = circuitBreaker(handleWhen(isOutage), {
    halfOpenAfter: 30_000,
    breaker: new ConsecutiveBreaker(5),
  });
  /** Only for calls that are safe to repeat: creating a link twice would leave a QR nobody knows about. */
  private readonly retried = wrap(
    retry(handleWhen(isOutage), { maxAttempts: 2, backoff: new ExponentialBackoff({ initialDelay: 200 }) }),
    this.breaker,
  );

  constructor(@Inject(PAYOS_OPTIONS) { credentials, baseUrl }: IPayosOptions) {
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

  async createLink(request: ICreateLinkRequest): Promise<CreateLinkOutcome> {
    const { paymentRequests } = this.connect();
    const { buyer } = request;
    try {
      const created = await this.breaker.execute(() =>
        paymentRequests.create({
          orderCode: request.providerOrderCode,
          amount: request.amountVnd,
          description: request.description,
          returnUrl: request.returnUrl,
          cancelUrl: request.cancelUrl,
          expiredAt: Math.floor(request.expiresAt.getTime() / 1000),
          buyerName: buyer.name,
          buyerPhone: buyer.phone,
          ...(buyer.email && { buyerEmail: buyer.email }),
          items: [{ name: request.itemName, quantity: 1, price: request.amountVnd }],
        }),
      );
      return { outcome: 'created', details: createdLinkSchema.parse(created) };
    } catch (error) {
      if (error instanceof APIError && error.code === DUPLICATE_ORDER_CODE) return { outcome: 'duplicate_order_code' };
      throw this.unavailable(error);
    }
  }

  async getLink(providerOrderCode: number): Promise<IProviderLink> {
    const { paymentRequests } = this.connect();
    try {
      return linkStatusSchema.parse(await this.retried.execute(() => paymentRequests.get(providerOrderCode)));
    } catch (error) {
      throw this.unavailable(error);
    }
  }

  async cancelLink(providerOrderCode: number, reason: string): Promise<void> {
    const { paymentRequests } = this.connect();
    try {
      await this.retried.execute(() => paymentRequests.cancel(providerOrderCode, reason.slice(0, 100)));
    } catch (error) {
      throw this.unavailable(error);
    }
  }

  async verifyWebhook(body: unknown): Promise<IProviderPayment | null> {
    const { webhooks } = this.connect();
    let verified;
    try {
      // The SDK checks the shape and the signature of whatever arrives.
      verified = await webhooks.verify(body as Webhook);
    } catch (error) {
      throw new InvalidPaymentSignatureError('Invalid payment signature.', { cause: error });
    }
    return verified.code === '00' ? webhookPaymentSchema.parse(verified) : null;
  }

  private connect(): PayOS {
    if (!this.client) throw this.unavailable();
    return this.client;
  }

  private unavailable(cause?: unknown): UnavailableError {
    return new UnavailableError('The payment provider is not available. Please try again.', {
      reason: 'PAYMENT_UNAVAILABLE',
      isRetryable: true,
      cause,
    });
  }
}
