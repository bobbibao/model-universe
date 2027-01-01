import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import { type IStockImportRepository, STOCK_IMPORT_REPOSITORY } from '../../ports/stock-import.repository.interface.js';
import { StockImportPresenter } from '../../services/stock-import.presenter.js';
import type { IStockImportView } from '../stock-import.view.js';
import { ListStockImportsQuery } from './list-stock-imports.query.js';

@QueryHandler(ListStockImportsQuery)
export class ListStockImportsHandler implements IQueryHandler<ListStockImportsQuery> {
  constructor(
    @Inject(STOCK_IMPORT_REPOSITORY) private readonly stockImports: IStockImportRepository,
    private readonly presenter: StockImportPresenter,
  ) {}

  async execute({ page, supplierId, productId }: ListStockImportsQuery): Promise<IPage<IStockImportView>> {
    const found = await this.stockImports.list(page, supplierId, productId);
    return { ...found, items: await this.presenter.present(found.items) };
  }
}
