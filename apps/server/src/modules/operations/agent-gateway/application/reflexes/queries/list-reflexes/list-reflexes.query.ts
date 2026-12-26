import { Query } from '@nestjs/cqrs';
import type { IReflex } from '../../ports/reflex-book.interface.js';

/** The learned answers of the shopping assistant. */
export class ListReflexesQuery extends Query<readonly IReflex[]> {}
