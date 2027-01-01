import { Query } from '@nestjs/cqrs';

export interface IGiftedProducts {
  readonly productIds: readonly number[];
}

/** Which of these products bring a gift when somebody buys one of them and nothing else. */
export class ListGiftedProductsQuery extends Query<IGiftedProducts> {
  constructor(readonly productIds: readonly number[]) {
    super();
  }
}
