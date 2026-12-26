import { Query } from '@nestjs/cqrs';
import type { IFilterChoices } from '../../product.catalog.interface.js';

export class GetProductFiltersQuery extends Query<IFilterChoices> {}
