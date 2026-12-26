import type { IProductProps } from '../../../domain/products/product.entity.js';

/** Another product of the same model, archived ones too. */
export interface IProductSiblingView extends Pick<
  IProductProps,
  | 'buybackPriceVnd'
  | 'conditionNodeIds'
  | 'id'
  | 'imageUrl'
  | 'importPriceVnd'
  | 'inventoryStatus'
  | 'isArchived'
  | 'itemType'
  | 'listPriceVnd'
  | 'name'
  | 'sellingPriceVnd'
  | 'sku'
  | 'stock'
> {
  readonly conditionLabels: readonly string[];
}

/** Where an imported product comes from. */
export interface IProductSourceView {
  readonly catalogKey: string;
  readonly manufacturerSku: string | null;
  readonly variantName: string | null;
  readonly productType: string | null;
  readonly imageStatus: string;
  readonly imageSourceUrl: string | null;
  readonly imageSearchUrl: string | null;
  readonly retailerSku: string | null;
  readonly verification: string | null;
  readonly sourceUrl: string | null;
  readonly priceSource: string | null;
  readonly notes: string | null;
}

/** Everything staff see of one product. */
export interface IProductView extends IProductProps {
  readonly slug: string;
  readonly sold: number;
  readonly conditionLabels: readonly string[];
  /** Its type and conditions cannot change any more: it has stock or history. */
  readonly isIdentityLocked: boolean;
  readonly source: IProductSourceView | null;
  /** The products of its model, itself included: new ones first. */
  readonly products: readonly IProductSiblingView[];
}
