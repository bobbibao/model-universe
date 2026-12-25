import { StatusBadge } from '@mu/ui';
import { ITEM_TYPE_LABELS } from '../../conditions/utils/condition-tree';
import { INVENTORY_STATUS_LABELS, type ProductRow } from '../utils/product';

type Shown = Pick<ProductRow, 'isArchived' | 'listingStatus' | 'inventoryStatus' | 'isFeatured'> &
  Partial<Pick<ProductRow, 'salesChannel'>>;

/** What staff add waits for an admin: that is more than "paused". */
const saleStateOf = ({ isArchived, listingStatus }: Shown): { readonly status: string; readonly label: string } => {
  if (!isArchived) return { status: 'active', label: 'Đang bán' };
  return listingStatus === 'review'
    ? { status: 'pending', label: 'Chờ duyệt' }
    : { status: 'paused', label: 'Tạm ngưng' };
};

export const ProductStatus = (product: Shown) => {
  const { inventoryStatus, isFeatured, salesChannel } = product;
  return (
    <span className="flex flex-wrap gap-1.5">
      <StatusBadge size="sm" {...saleStateOf(product)} />
      {salesChannel === 'outlet' ? <StatusBadge size="sm" status="warning" label="Outlet" /> : null}
      {isFeatured ? <StatusBadge size="sm" status="info" label="Nổi bật" /> : null}
      {inventoryStatus === 'available' ? null : (
        <StatusBadge size="sm" status="danger" label={INVENTORY_STATUS_LABELS[inventoryStatus]} />
      )}
    </span>
  );
};

export const conditionText = ({
  itemType,
  conditionPercent = null,
  conditionLabels,
}: Pick<ProductRow, 'itemType' | 'conditionLabels'> & Partial<Pick<ProductRow, 'conditionPercent'>>): string =>
  [ITEM_TYPE_LABELS[itemType], conditionPercent === null ? null : `${conditionPercent}%`, ...conditionLabels]
    .filter((part) => part !== null)
    .join(' · ');
