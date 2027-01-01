import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IReflex, type IReflexBook, REFLEX_BOOK } from '../../ports/reflex-book.interface.js';
import { ListReflexesQuery } from './list-reflexes.query.js';

@QueryHandler(ListReflexesQuery)
export class ListReflexesHandler implements IQueryHandler<ListReflexesQuery> {
  constructor(@Inject(REFLEX_BOOK) private readonly book: IReflexBook) {}

  execute(): Promise<readonly IReflex[]> {
    return this.book.list();
  }
}
