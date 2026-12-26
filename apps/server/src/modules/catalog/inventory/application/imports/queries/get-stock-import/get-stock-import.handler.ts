import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { type IStockImportRepository, STOCK_IMPORT_REPOSITORY } from '../../ports/stock-import.repository.interface.js';
import { StockImportPresenter } from '../../services/stock-import.presenter.js';
import type { IStockImportView } from '../stock-import.view.js';
import { GetStockImportQuery } from './get-stock-import.query.js';

@QueryHandler(GetStockImportQuery)
export class GetStockImportHandler implements IQueryHandler<GetStockImportQuery> {
  constructor(
    @Inject(STOCK_IMPORT_REPOSITORY) private readonly stockImports: IStockImportRepository,
    private readonly presenter: StockImportPresenter,
  ) {}

  async execute({ stockImportId }: GetStockImportQuery): Promise<IStockImportView> {
    const found = await this.stockImports.find(stockImportId);
    const [view] = found ? await this.presenter.present([found]) : [];
    if (!view) throw new NotFoundError('The receipt was not found.');
    return view;
  }
}
