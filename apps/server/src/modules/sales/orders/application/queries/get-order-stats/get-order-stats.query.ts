import { Query } from '@nestjs/cqrs';
import type { IOrderStats } from '../../ports/order.reader.interface.js';

/** What waits for staff, above the list of orders. */
export class GetOrderStatsQuery extends Query<IOrderStats> {}
