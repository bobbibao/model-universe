import type { INewOrder } from '../../../../orders/index.js';
import type { IOrderableLine } from '../../cart/services/cart.pricer.js';

/** The product as it is sold now, in the fields of today's orders. A later change never rewrites the order. */
export const toOrderLine = ({ item, price, quantity }: IOrderableLine): INewOrder['lines'][number] => ({
  productId: item.id,
  productName: item.name,
  imageUrl: item.imageUrl,
  quantity,
  unitPriceVnd: price.salePriceVnd,
  snapshot: {
    sku: item.sku,
    financeListUnitVnd: item.listPriceVnd,
    partnerId: item.partnerId,
    listingVersion: item.listingVersion,
    shopBenefitEligible: item.partnerId === null,
    scale: item.scale,
    modelCode: item.modelCode,
    condition: item.condition,
    modelFamilyId: item.modelFamilyId,
    itemTypeKey: item.itemType,
    conditionNodeIds: item.conditionNodeIds,
    conditionLabels: item.conditionLabels,
    conditionNote: item.conditionNote,
    assemblyState: item.assemblyState,
    boxCondition: item.boxCondition,
    includedAccessories: item.includedAccessories,
    missingAccessories: item.missingAccessories,
    defects: item.defects,
    descriptionEn: item.descriptionEn,
    descriptionVi: item.descriptionVi,
  },
});
