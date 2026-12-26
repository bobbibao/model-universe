import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type {
  Guarantee,
  IGuaranteeTransfer,
  INewGuarantee,
  IRecordedGuaranteeTransfer,
} from '../../../domain/guarantees/guarantee.entity.js';

/** Append-only: the database refuses to change accepted terms or a transfer. */
export interface IGuaranteeRepository {
  nextId(transaction: ITransaction): Promise<number>;
  add(guarantee: INewGuarantee, transaction: ITransaction): Promise<void>;
  /** Every guarantee of these listings, the newest first. */
  list(listingIds: readonly number[], transaction?: ITransaction): Promise<Guarantee[]>;
  findTransfer(externalReference: string, transaction: ITransaction): Promise<IRecordedGuaranteeTransfer | null>;
  addTransfer(guarantee: Guarantee, transfer: IGuaranteeTransfer, transaction: ITransaction): Promise<void>;
}

export const GUARANTEE_REPOSITORY = Symbol('GUARANTEE_REPOSITORY');
