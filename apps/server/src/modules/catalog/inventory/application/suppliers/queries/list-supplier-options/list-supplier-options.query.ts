import { Query } from '@nestjs/cqrs';
import type { ISupplier } from '../../../../domain/suppliers/supplier.js';

/** The suppliers a receipt can name, by name. */
export class ListSupplierOptionsQuery extends Query<ISupplier[]> {}
