import { Query } from '@nestjs/cqrs';
import type { IShelfStats } from '../../ports/product.shelf.interface.js';

export class GetShelfStatsQuery extends Query<IShelfStats> {}
