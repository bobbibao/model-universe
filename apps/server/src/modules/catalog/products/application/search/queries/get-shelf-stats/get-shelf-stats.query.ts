import { Query } from '@nestjs/cqrs';
import type { IShelfStats } from '../../product.shelf.interface.js';

export class GetShelfStatsQuery extends Query<IShelfStats> {}
