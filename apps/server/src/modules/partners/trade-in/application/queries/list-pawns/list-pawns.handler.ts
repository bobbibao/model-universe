import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IPawnRepository, PAWN_REPOSITORY } from '../../ports/pawn.repository.interface.js';
import { type IPawnSummary, toPawnSummary } from '../pawn.view.js';
import { ListPawnsQuery } from './list-pawns.query.js';

@QueryHandler(ListPawnsQuery)
export class ListPawnsHandler implements IQueryHandler<ListPawnsQuery> {
  constructor(@Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository) {}

  async execute({ ownerUserId }: ListPawnsQuery): Promise<IPawnSummary[]> {
    const now = new Date();
    return (await this.pawns.list(ownerUserId)).map((pawn) => toPawnSummary(pawn, now));
  }
}
