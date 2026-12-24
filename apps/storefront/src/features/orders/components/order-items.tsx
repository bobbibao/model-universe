'use client';

import { Image } from '@mu/ui';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Order } from '../order';

/** What was bought, at the price of that day. */
export const OrderItems = ({ items }: Pick<Order, 'items'>) => {
  const { money } = useShopFormat();
  return (
    <ul className="space-y-3">
      {items.map(({ id, productName, imageUrl, quantity, unitPriceVnd }) => (
        <li key={id} className="flex items-center gap-3 text-sm">
          <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
            <Image src={imageUrl} alt="" fit="contain" isFill sizes="64px" className="p-1" />
          </span>
          <span className="min-w-0 grow font-medium wrap-anywhere text-ink">{productName}</span>
          <span className="shrink-0 text-right tabular-nums">
            <span className="block font-medium text-ink">{money(unitPriceVnd)}</span>
            <span className="text-muted">× {quantity}</span>
          </span>
        </li>
      ))}
    </ul>
  );
};
