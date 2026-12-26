import { Query } from '@nestjs/cqrs';
import type { ISaleEventView } from '../sale-event.view.js';

/** The running sales with something to buy, for everybody. */
export class ListSaleEventsQuery extends Query<ISaleEventView[]> {}
