'use client';

import { CartLine, type ICartLineLinkProps, type ICartLineItemData, Skeleton } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type IBagItem, MAX_LINE_QUANTITY } from '@/features/bag/bag';
import { useBag } from '@/features/bag/use-bag';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import type { CartLineView } from '../checkout';

const renderLink = ({ href, className, 'aria-label': ariaLabel, children }: ICartLineLinkProps) => (
  <Link href={href} className={className} aria-label={ariaLabel}>
    {children}
  </Link>
);

const useLineItem = (): ((item: IBagItem, line: CartLineView) => ICartLineItemData) => {
  const t = useTranslations('bag');

  return ({ productId, quantity }, line) => {
    const { product, status, availableStock } = line;
    const isGone = status === 'UNAVAILABLE' || status === 'OUT_OF_STOCK';
    // What cannot be bought has no sum, nor has a quantity the server has not answered yet: both show a dash.
    const hasSum = status === 'OK' && line.quantity === quantity;
    return {
      id: String(productId),
      name: product?.name ?? t('unknownProduct'),
      ...(product && {
        href: `/san-pham/${product.slug}`,
        imageUrl: product.imageUrl,
        brandName: product.brandName,
        conditionBadge: product.conditionLabels.join(' · ') || t(product.itemType === 'new' ? 'new' : 'preowned'),
        conditionTone: product.itemType === 'new' ? 'brand' : 'gold',
        listPriceVnd: product.listPriceVnd,
        discountPercent: product.discountPercent,
        partnerNote: product.partnerId === null ? undefined : t('partnerItem'),
      }),
      unitPriceVnd: product?.salePriceVnd ?? Number.NaN,
      lineTotalVnd: hasSum ? line.lineTotalVnd : Number.NaN,
      quantity,
      maxQuantity: isGone ? undefined : Math.min(MAX_LINE_QUANTITY, Math.max(quantity, availableStock)),
      statusMessage: status === 'OK' ? undefined : t(`status.${status}`, { stock: availableStock }),
      statusTone: status === 'INSUFFICIENT_STOCK' ? 'warning' : 'danger',
      isUnavailable: isGone,
      isExcluded: status !== 'OK',
    };
  };
};

export interface IBagLinesProps {
  readonly items: readonly IBagItem[];
  /** What the server answered last; a product added since then has no line yet. */
  readonly lines: readonly CartLineView[];
}

export const BagLines = ({ items, lines }: IBagLinesProps) => {
  const t = useTranslations('bag');
  const { locale } = useShopFormat();
  const { setQuantity } = useBag();
  const itemOf = useLineItem();

  return (
    <ul>
      {items.map((item) => {
        const { productId } = item;
        const line = lines.find((candidate) => candidate.productId === productId);
        const stock = line?.status === 'INSUFFICIENT_STOCK' ? line.availableStock : 0;
        return (
          <li key={productId} className="border-b border-ivory-line last:border-b-0">
            {line ? (
              <CartLine
                item={itemOf(item, line)}
                locale={locale}
                renderLink={renderLink}
                onQuantityChange={(quantity) => {
                  setQuantity(productId, quantity);
                }}
                onRemove={() => {
                  setQuantity(productId, 0);
                }}
                {...(stock > 0 && {
                  reduceToStockLabel: t('reduce', { stock }),
                  onReduceToAvailableStock: () => {
                    setQuantity(productId, stock);
                  },
                })}
              />
            ) : (
              <Skeleton className="my-5 h-22 rounded-control" />
            )}
          </li>
        );
      })}
    </ul>
  );
};
