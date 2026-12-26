import { Query } from '@nestjs/cqrs';
import type { IPricedCombination } from '../../../search/ports/product.catalog.interface.js';

/** The conditions of a model that buyback and pawn can quote from. */
export class ListModelCombinationsQuery extends Query<IPricedCombination[]> {
  constructor(readonly modelFamilyId: number) {
    super();
  }
}
