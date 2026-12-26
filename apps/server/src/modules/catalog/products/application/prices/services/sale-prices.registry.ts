import { Injectable } from '@nestjs/common';
import type { ISalePrices } from '../ports/sale-prices.interface.js';

/** `pricing` knows the products, not the other way round: it registers here at startup. */
@Injectable()
export class SalePricesRegistry {
  private registered: ISalePrices | undefined;

  register(prices: ISalePrices): void {
    this.registered = prices;
  }

  get prices(): ISalePrices {
    if (!this.registered) throw new Error('Nobody tells the sale prices of the products.');
    return this.registered;
  }
}
