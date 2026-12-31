import { Inject, Injectable } from '@nestjs/common';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { IdentityFacade } from '../../../../customers/identity/index.js';
import {
  type IExplainedMovement,
  type IMovementFilter,
  type IMovementReader,
  MOVEMENT_READER,
} from '../ports/movement.reader.interface.js';

export interface IStockMovementView extends Omit<IExplainedMovement, 'actorUserId'> {
  readonly actorName: string | null;
}

/** Every change of the stock with its reason and the person behind it. */
@Injectable()
export class StockHistory {
  constructor(
    @Inject(MOVEMENT_READER) private readonly movements: IMovementReader,
    private readonly identity: IdentityFacade,
  ) {}

  /** The newest first. */
  async list(filter: IMovementFilter, page: IPageRequest): Promise<IPage<IStockMovementView>> {
    const found = await this.movements.list(filter, page);
    const names = await this.identity.namesOf(found.items.flatMap(({ actorUserId }) => actorUserId ?? []));
    const items = found.items.map(({ actorUserId, ...movement }) => ({
      ...movement,
      actorName: actorUserId === null ? null : (names.get(actorUserId) ?? null),
    }));
    return { ...found, items };
  }

  heldUnits(productIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    return this.movements.heldUnits(productIds);
  }
}
