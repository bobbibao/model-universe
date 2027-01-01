import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  circuitBreaker,
  ConsecutiveBreaker,
  ExponentialBackoff,
  handleType,
  type IPolicy,
  isBrokenCircuitError,
  retry,
  wrap,
} from 'cockatiel';
import { LRUCache } from 'lru-cache';
import type { z } from 'zod';
import { ConflictError, UnavailableError } from '#common/domain/errors.js';
import type {
  IArea,
  ICarrierGateway,
  ICarrierNotice,
  IParcelRoute,
  IWaybillRequest,
} from '../../application/shipments/carrier-gateway.interface.js';
import type { ICarrierQuote } from '../../domain/carrier-quote.js';
import type { IWarehouse } from '../../domain/delivery-setup.js';
import type { IBooking, ICarrierReport } from '../../domain/shipment.entity.js';
import { readStatus, trackingUrlOf } from './superai-status.js';
import { type ISuperAiOptions, SUPERAI_OPTIONS } from './superai-options.interface.js';
import {
  areasSchema,
  bookedSchema,
  envelopeSchema,
  labelTokenSchema,
  noticeSchema,
  quotesSchema,
  trackedSchema,
  twoLevelCommunesSchema,
  warehousesSchema,
  webhookSchema,
} from './superai.schema.js';

const TIMEOUT_MS = 15_000;
const DAY_MS = 86_400_000;
const MAX_NOTE_LENGTH = 500;
/** The whole label of the carrier, on paper of 100 x 150 mm. */
const LABEL_SIZE = 'S10';
const UNKNOWN_STATUS = new Set([400, 404, 422]);

interface IRequest {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly body?: unknown;
}

/**
 * SuperAI (https://docs.superai.vn): one API before GHN, J&T, Viettel Post, BEST, SPX and VNPost. Its areas are public;
 * everything else needs the shop's token.
 */
@Injectable()
export class SuperAiGateway implements ICarrierGateway {
  /** Areas change a few times a year. */
  private readonly areas = new LRUCache<string, IArea[]>({ max: 2000, ttl: DAY_MS });
  private readonly breaker = circuitBreaker(handleType(UnavailableError), {
    halfOpenAfter: 30_000,
    breaker: new ConsecutiveBreaker(5),
  });
  /** Only for calls that change nothing. */
  private readonly retried = wrap(
    retry(handleType(UnavailableError), {
      maxAttempts: 1,
      backoff: new ExponentialBackoff({ initialDelay: 500 }),
    }),
    this.breaker,
  );

  constructor(@Inject(SUPERAI_OPTIONS) private readonly options: ISuperAiOptions) {}

  get mode(): ICarrierGateway['mode'] {
    return this.options.mode;
  }

  get isEnabled(): boolean {
    return this.options.token !== undefined;
  }

  listProvinces(levels: 2 | 3): Promise<readonly IArea[]> {
    return this.listAreas(levels === 2 ? '/areas/provinces' : '/areas/province', areasSchema);
  }

  listDistricts(provinceCode: string): Promise<readonly IArea[]> {
    return this.listAreas(`/areas/district?province=${encodeURIComponent(provinceCode)}`, areasSchema);
  }

  listCommunes(
    parent: { readonly districtCode: string } | { readonly provinceCode: string },
  ): Promise<readonly IArea[]> {
    return 'districtCode' in parent
      ? this.listAreas(`/areas/commune?district=${encodeURIComponent(parent.districtCode)}`, areasSchema)
      : this.listAreas(
          `/areas/communes?province_code=${encodeURIComponent(parent.provinceCode)}`,
          twoLevelCommunesSchema,
        );
  }

  quote(
    { from, to }: IParcelRoute,
    { weightGram, valueVnd }: { readonly weightGram: number; readonly valueVnd: number },
  ): Promise<ICarrierQuote[]> {
    return this.read(quotesSchema, {
      method: 'POST',
      path: '/orders/price',
      body: {
        sender_province: from.provinceName,
        sender_district: from.districtName,
        receiver_new_address: to.isTwoLevel ? '1' : '0',
        receiver_province: to.provinceName,
        receiver_district: to.districtName,
        weight: Math.max(1, weightGram),
        value: valueVnd,
      },
    });
  }

  async book(request: IWaybillRequest): Promise<IBooking> {
    if (this.mode === 'simulate') return simulated(request);
    const { recipient, isTwoLevel, carrierId, carrierName } = request;
    const waybill = bookedSchema.parse(
      await this.send(
        {
          method: 'POST',
          path: '/orders/create',
          body: {
            pickup_code: request.warehouseCode,
            carrier: String(carrierId),
            name: recipient.name,
            phone: recipient.phone,
            address: recipient.address,
            province: recipient.city,
            // An address with two levels names the ward as the district.
            ...(isTwoLevel
              ? { receiver_new_address: '1', district: recipient.ward }
              : { district: recipient.district, commune: recipient.ward }),
            amount: request.codAmountVnd,
            value: request.declaredValueVnd,
            weight: request.weightGram,
            soc: request.shopCode,
            note: request.note.slice(0, MAX_NOTE_LENGTH),
            service: '1',
            config: request.viewConfig,
            // The shop pays the carrier: the delivery is in the total the customer pays.
            payer: '1',
            product_type: '2',
            products: request.products.map(({ sku, name, priceVnd, quantity }) => ({
              sku,
              name,
              price: priceVnd,
              weight: Math.max(1, Math.round(request.weightGram / request.products.length)),
              quantity,
            })),
          },
        },
        this.token(),
      ),
    );
    const bookedCarrierId = waybill.carrier_id ?? carrierId;
    return {
      trackingNumber: waybill.superai_code,
      carrierId: bookedCarrierId,
      carrierName: waybill.carrier_name ?? carrierName ?? 'SuperAI',
      carrierCode: waybill.carrier_code,
      trackingUrl: trackingUrlOf(bookedCarrierId, waybill.carrier_code),
      carrierStatus: waybill.status,
      shippingFeeVnd: waybill.fee + waybill.insurance,
    };
  }

  async cancel(trackingNumber: string): Promise<void> {
    await this.withAccountOf((token) =>
      this.send({ method: 'POST', path: '/orders/cancel', body: { code: trackingNumber } }, token),
    );
  }

  async findLabelsUrl(trackingNumbers: readonly string[]): Promise<string> {
    const request = { method: 'POST', path: '/orders/token', body: { code: trackingNumbers } } as const;
    const { token } = await this.withAccountOf((account) =>
      this.ask(async () => labelTokenSchema.parse(await this.send(request, account))),
    );
    return `${this.options.baseUrl}/v1/platform/orders/label?token=${encodeURIComponent(token)}&size=${LABEL_SIZE}`;
  }

  async track(trackingNumber: string): Promise<ICarrierReport> {
    const path = `/orders/info?code=${encodeURIComponent(trackingNumber)}&type=1`;
    const { order } = await this.withAccountOf((token) =>
      this.ask(async () => trackedSchema.parse(await this.send({ method: 'GET', path }, token))),
    );
    return {
      ...readStatus(order.status),
      carrierId: order.carrier_id,
      carrierCode: order.carrier_code,
      trackingUrl: trackingUrlOf(order.carrier_id, order.carrier_code),
      reportedAt: readTime(order.updated_at),
    };
  }

  readNotice(body: unknown): ICarrierNotice | null {
    const { success: isReadable, data } = noticeSchema.safeParse(body);
    // SuperAI calls without a code when the address is registered, and for changes other than the status.
    if (!isReadable || data.type !== 'update_status') return null;
    return {
      trackingNumber: data.code,
      reason: data.reason_text,
      weightGram: data.weight,
      report: {
        ...readStatus(data.status),
        carrierId: null,
        carrierCode: null,
        trackingUrl: null,
        reportedAt: readTime(data.updated_at ?? data.pushed_at),
      },
    };
  }

  listWarehouses(): Promise<IWarehouse[]> {
    return this.read(warehousesSchema, { method: 'GET', path: '/warehouses' });
  }

  findWebhookUrl(): Promise<string | null> {
    return this.read(webhookSchema, { method: 'GET', path: '/webhooks/info' });
  }

  async registerWebhook(url: string): Promise<void> {
    await this.ask(
      () => this.send({ method: 'POST', path: '/webhooks/register', body: { webhook_url: url } }, this.token()),
      this.breaker,
    );
  }

  private async listAreas(path: string, schema: z.ZodType<IArea[]>): Promise<readonly IArea[]> {
    const known = this.areas.get(path);
    if (known) return known;
    const found = await this.ask(async () => schema.parse(await this.send({ method: 'GET', path }, null)));
    const areas = found.toSorted((a, b) => a.name.localeCompare(b.name, 'vi'));
    this.areas.set(path, areas);
    return areas;
  }

  /** After several failures in a row nobody waits for SuperAI for a while. */
  private async ask<T>(call: () => Promise<T>, policy: IPolicy = this.retried): Promise<T> {
    try {
      return await policy.execute(call);
    } catch (error) {
      throw isBrokenCircuitError(error) ? noAnswer(error) : error;
    }
  }

  private read<T>(schema: z.ZodType<T>, request: IRequest): Promise<T> {
    const token = this.token();
    return this.ask(async () => schema.parse(await this.send(request, token)));
  }

  /** The previous account answers for the waybills the current one does not know. */
  private async withAccountOf<T>(ask: (token: string) => Promise<T>): Promise<T> {
    const { previousToken } = this.options;
    try {
      return await ask(this.token());
    } catch (error) {
      if (previousToken === undefined || !(error instanceof ConflictError)) throw error;
      return ask(previousToken);
    }
  }

  private token(): string {
    if (this.options.token === undefined) throw new UnavailableError('SuperAI is not configured.');
    return this.options.token;
  }

  private async send({ method, path, body }: IRequest, token: string | null): Promise<unknown> {
    let response: Response;
    let text: string;
    try {
      response = await fetch(`${this.options.baseUrl}/v1/platform${path}`, {
        method,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token && { Token: token }) },
        ...(body !== undefined && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      text = await response.text();
    } catch (error) {
      throw noAnswer(error);
    }
    const { success: isReadable, data: envelope } = envelopeSchema.safeParse(readJson(text));
    // A question about something SuperAI does not know says nothing about SuperAI: it must not open the circuit.
    if (method === 'GET' && UNKNOWN_STATUS.has(response.status) && !envelope?.error)
      throw refused(`HTTP ${response.status}`);
    // Only a plain no is a refusal. After anything else SuperAI may have done what we asked.
    if (response.status >= 500 || !isReadable || (!response.ok && !envelope.error))
      throw noAnswer(new Error(`SuperAI answered HTTP ${response.status}.`));
    if (!envelope.error) return envelope.data;
    // SuperAI's own words, field names and codes, are for staff and the log.
    throw refused(envelope.message === '' ? `HTTP ${response.status}` : envelope.message);
  }
}

const readJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const noAnswer = (cause: unknown) =>
  new UnavailableError('The carriers do not answer right now. Try again.', { cause });
const refused = (explanation: string) =>
  new ConflictError(`SuperAI refused the request: ${explanation}`, { reason: 'CARRIER_REFUSED' });

/** The same request gets the same codes. */
const simulatedCode = (text: string): string =>
  `SIM${createHash('sha256').update(text).digest('hex').slice(0, 9).toUpperCase()}`;

const simulated = ({ requestKey, carrierId, carrierName, expectedFeeVnd }: IWaybillRequest): IBooking => {
  const carrierCode = simulatedCode(`${requestKey}:carrier`);
  return {
    trackingNumber: simulatedCode(requestKey),
    carrierId,
    carrierName: carrierName ?? 'Mô phỏng',
    carrierCode,
    trackingUrl: trackingUrlOf(carrierId, carrierCode),
    carrierStatus: '2',
    shippingFeeVnd: expectedFeeVnd,
  };
};

/** A time without an offset is that of Vietnam. */
const readTime = (text: string | null): Date | null => {
  const time = Date.parse(text === null || /(Z|[+-]\d\d:?\d\d)$/i.test(text) ? (text ?? '') : `${text}+07:00`);
  return Number.isNaN(time) ? null : new Date(time);
};
