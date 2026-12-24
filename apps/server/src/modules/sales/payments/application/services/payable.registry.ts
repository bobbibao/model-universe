import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { NotFoundError, UnavailableError } from '#common/domain/errors.js';
import type { IPayableRef, IPayableSnapshot, PayableType } from '../../domain/payable.js';
import type { ILedgerKeeper, IPayableSource } from '../ports/payable-source.interface.js';

@Injectable()
export class PayableRegistry {
  private readonly sources = new Map<PayableType, IPayableSource>();
  private readonly keepers = new Map<PayableType, ILedgerKeeper>();

  register(source: IPayableSource): void {
    if (this.sources.has(source.type)) throw new Error(`The payable type ${source.type} is already registered.`);
    this.sources.set(source.type, source);
  }

  registerLedgerKeeper(keeper: ILedgerKeeper): void {
    if (this.keepers.has(keeper.type)) throw new Error(`The payable type ${keeper.type} is already registered.`);
    this.keepers.set(keeper.type, keeper);
  }

  source(type: PayableType): IPayableSource {
    const source = this.sources.get(type);
    if (!source) throw new UnavailableError(`No module offers payables of type ${type}.`);
    return source;
  }

  /** `undefined` for a type whose money goes into the ledger of `payments`. */
  ledgerKeeper(type: PayableType): ILedgerKeeper | undefined {
    return this.keepers.get(type);
  }

  /** The payable; someone else's looks as if it did not exist. Leave `ownerUserId` out for staff and the worker. */
  async get(
    { type, id }: IPayableRef,
    {
      ownerUserId,
      transaction,
    }: { readonly ownerUserId?: number | undefined; readonly transaction?: ITransaction } = {},
  ): Promise<IPayableSnapshot> {
    const payable = await (this.keepers.get(type) ?? this.source(type)).find(id, transaction);
    if (!payable || (ownerUserId !== undefined && payable.ownerUserId !== ownerUserId))
      throw new NotFoundError('The requested record was not found.');
    return payable;
  }
}
