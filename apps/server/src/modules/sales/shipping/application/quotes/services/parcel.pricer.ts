import { Inject, Injectable } from '@nestjs/common';
import { LRUCache } from 'lru-cache';
import type { ICarrierQuote } from '../../../domain/quotes/carrier-quote.js';
import {
  CARRIER_GATEWAY,
  type ICarrierGateway,
  type IParcelRoute,
} from '../../shipments/ports/carrier-gateway.interface.js';

/** The cart asks again for every small change; carriers change their prices rarely. */
const KEEP_MS = 10 * 60_000;
const MAX_KEPT = 2000;
const CALLS_AT_ONCE = 4;

export interface IParcelToPrice {
  readonly weightGram: number;
  readonly valueVnd: number;
}

const keyOf = ({ weightGram, valueVnd }: IParcelToPrice): string => `${weightGram}:${valueVnd}`;

/** What the carriers take for many parcels to one address. */
@Injectable()
export class ParcelPricer {
  private readonly kept = new LRUCache<string, Promise<ICarrierQuote[]>>({ max: MAX_KEPT, ttl: KEEP_MS });

  constructor(@Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway) {}

  /** Answers with a function that finds the quotes of a parcel. */
  async price(
    route: IParcelRoute,
    parcels: readonly IParcelToPrice[],
  ): Promise<(parcel: IParcelToPrice) => readonly ICarrierQuote[]> {
    const waiting = [...new Map(parcels.map((parcel) => [keyOf(parcel), parcel])).entries()];
    const priced = new Map<string, readonly ICarrierQuote[]>();
    const work = async () => {
      for (let next = waiting.shift(); next; next = waiting.shift())
        priced.set(next[0], await this.quote(route, next[1]));
    };
    await Promise.all(Array.from({ length: CALLS_AT_ONCE }, work));
    return (parcel) => priced.get(keyOf(parcel)) ?? [];
  }

  private quote(route: IParcelRoute, parcel: IParcelToPrice): Promise<ICarrierQuote[]> {
    const key = JSON.stringify([route, parcel.weightGram, parcel.valueVnd]);
    const known = this.kept.get(key);
    if (known) return known;
    const quotes = this.carriers.quote(route, parcel);
    this.kept.set(key, quotes);
    // A failed call is asked again next time.
    quotes.catch(() => this.kept.delete(key));
    return quotes;
  }
}
