import { Inject, Injectable } from '@nestjs/common';
import { ProductsFacade } from '../../../products/index.js';
import type { IStockImport } from '../../domain/stock-import.js';
import { type ISupplierRepository, SUPPLIER_REPOSITORY } from '../ports/supplier.repository.interface.js';
import type { IStockImportView } from '../queries/stock-import.view.js';
import { IdentityFacade } from '../../../../customers/identity/index.js';

/** Adds what the receipts only refer to: names of suppliers, people and products as they are now. */
@Injectable()
export class StockImportPresenter {
  constructor(
    @Inject(SUPPLIER_REPOSITORY) private readonly suppliers: ISupplierRepository,
    private readonly identity: IdentityFacade,
    private readonly products: ProductsFacade,
  ) {}

  async present(stockImports: readonly IStockImport[]): Promise<IStockImportView[]> {
    const [suppliers, names, products] = await Promise.all([
      this.suppliers.findMany(stockImports.flatMap(({ supplierId }) => supplierId ?? [])),
      this.identity.namesOf(stockImports.map(({ createdByUserId }) => createdByUserId)),
      this.products.findSaleItems(stockImports.flatMap(({ items }) => items.map(({ productId }) => productId))),
    ]);
    return stockImports.map(({ supplierId, items, ...stockImport }) => {
      const supplier = supplierId === null ? undefined : suppliers.get(supplierId);
      return {
        ...stockImport,
        supplier:
          supplierId === null
            ? null
            : { id: supplierId, name: supplier?.name ?? '', contactPhone: supplier?.contactPhone ?? null },
        createdByName: names.get(stockImport.createdByUserId) ?? null,
        items: items.map((item) => {
          const { name = '', sku = '', imageUrl = '' } = products.get(item.productId) ?? {};
          return { ...item, name, sku, imageUrl };
        }),
      };
    });
  }
}
