import { Inject, Injectable } from '@nestjs/common';
import { circuitBreaker, ConsecutiveBreaker, ExponentialBackoff, handleType, retry, wrap } from 'cockatiel';
import { LRUCache } from 'lru-cache';
import type { z } from 'zod';
import { ConflictError, UnavailableError } from '#common/domain/errors.js';
import type { IArea, ICarrierGateway, IParcelRoute } from '../../application/ports/carrier-gateway.interface.js';
import type { ICarrierQuote } from '../../domain/carrier-quote.js';
import type { IWarehouse } from '../../domain/delivery-setup.js';
import { type ISuperAiOptions, SUPERAI_OPTIONS } from './superai-options.interface.js';
import {
  areasSchema,
  envelopeSchema,
  quotesSchema,
  twoLevelCommunesSchema,
  warehousesSchema,
  webhookSchema,
} from './superai.schema.js';

const TIMEOUT_MS = 15_000;
const DAY_MS = 86_400_000;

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
  readonly mode: ICarrierGateway['mode'];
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

  constructor(@Inject(SUPERAI_OPTIONS) private readonly options: ISuperAiOptions) {
    this.mode = options.mode;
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

  listWarehouses(): Promise<IWarehouse[]> {
    return this.read(warehousesSchema, { method: 'GET', path: '/warehouses' });
  }

  findWebhookUrl(): Promise<string | null> {
    return this.read(webhookSchema, { method: 'GET', path: '/webhooks/info' });
  }

  async registerWebhook(url: string): Promise<void> {
    await this.breaker.execute(() =>
      this.send({ method: 'POST', path: '/webhooks/register', body: { webhook_url: url } }, this.token()),
    );
  }

  private async listAreas(path: string, schema: z.ZodType<IArea[]>): Promise<readonly IArea[]> {
    const known = this.areas.get(path);
    if (known) return known;
    const found = await this.retried.execute(async () => schema.parse(await this.send({ method: 'GET', path }, null)));
    const areas = found.toSorted((a, b) => a.name.localeCompare(b.name, 'vi'));
    this.areas.set(path, areas);
    return areas;
  }

  private read<T>(schema: z.ZodType<T>, request: IRequest): Promise<T> {
    const token = this.token();
    return this.retried.execute(async () => schema.parse(await this.send(request, token)));
  }

  private token(): string {
    if (this.options.token === undefined) throw new UnavailableError('SuperAI is not configured.');
    return this.options.token;
  }

  private async send({ method, path, body }: IRequest, token: string | null): Promise<unknown> {
    let response: Response;
    let content: unknown;
    try {
      response = await fetch(`${this.options.baseUrl}/v1/platform${path}`, {
        method,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token && { Token: token }) },
        ...(body !== undefined && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      content = await response.json();
    } catch (error) {
      throw new UnavailableError('The carriers do not answer right now. Try again.', { cause: error });
    }
    if (response.status >= 500) throw new UnavailableError('The carriers do not answer right now. Try again.');
    const envelope = envelopeSchema.catch({ error: true, message: '', data: null }).parse(content);
    if (response.ok && !envelope.error) return envelope.data;
    // SuperAI's own words, field names and codes, are for staff and the log.
    const explanation = envelope.message === '' ? `HTTP ${response.status}` : envelope.message;
    throw new ConflictError(`SuperAI refused the request: ${explanation}`, { reason: 'CARRIER_REFUSED' });
  }
}
