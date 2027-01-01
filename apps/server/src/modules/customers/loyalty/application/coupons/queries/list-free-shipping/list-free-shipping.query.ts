import type { IFreeShippingTier } from '@mu/domain';
import { Query } from '@nestjs/cqrs';

/** The free shipping codes everybody can use now on any goods, from the smallest order to the biggest. */
export class ListFreeShippingQuery extends Query<IFreeShippingTier[]> {}
