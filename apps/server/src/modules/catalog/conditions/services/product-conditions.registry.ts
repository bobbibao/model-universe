import { Injectable } from '@nestjs/common';
import type { IProductConditions } from '../interfaces/product-conditions.interface.js';

/** `products` knows the conditions, not the other way round: it registers here at startup. */
@Injectable()
export class ProductConditionsRegistry {
  private registered: IProductConditions | undefined;

  register(products: IProductConditions): void {
    this.registered = products;
  }

  get products(): IProductConditions {
    if (!this.registered) throw new Error('Nobody tells the conditions of the products.');
    return this.registered;
  }
}
