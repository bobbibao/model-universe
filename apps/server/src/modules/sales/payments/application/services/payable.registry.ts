import { Injectable } from '@nestjs/common';
import type { ITransaction } from '../../../../../common/application/unit-of-work.interface.js';
import { NotFoundError } from '../../../../../common/domain/errors/not-found.error.js';
import { UnavailableError } from '../../../../../common/domain/errors/unavailable.error.js';
import type { IPayableSnapshot } from '../../domain/payable-snapshot.interface.js';
import type { IPayableRef, PayableType } from '../../domain/payable.js';
import type { IPayableSource } from '../ports/payable-source.interface.js';

@Injectable()
export class PayableRegistry {
  private readonly sources = new Map<PayableType, IPayableSource>();

  register(source: IPayableSource): void {
    if (this.sources.has(source.type)) throw new Error(`The payable type ${source.type} is already registered.`);
    this.sources.set(source.type, source);
  }

  source(type: PayableType): IPayableSource {
    const source = this.sources.get(type);
    if (!source) throw new UnavailableError(`No module offers payables of type ${type}.`);
    return source;
  }

  /** The payable; someone else's looks as if it did not exist. Leave `ownerUserId` out for staff and the worker. */
  async get(
    { type, id }: IPayableRef,
    {
      ownerUserId,
      transaction,
    }: { readonly ownerUserId?: number | undefined; readonly transaction?: ITransaction } = {},
  ): Promise<IPayableSnapshot> {
    const payable = await this.source(type).find(id, transaction);
    if (!payable || (ownerUserId !== undefined && payable.ownerUserId !== ownerUserId))
      throw new NotFoundError('The requested record was not found.');
    return payable;
  }
}
