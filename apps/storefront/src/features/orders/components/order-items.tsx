'use client';

import { Image } from '@mu/ui';
import type { ReactNode } from 'react';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Order } from '../order';

export interface IOrderItemsProps {
  readonly items: Order['items'];
  /** What stands under the name of an item. */
  readonly noteOf?: (item: Order['items'][number]) => ReactNode;
}

/** What was bought, at the price of that day. */
export const OrderItems = ({ items, noteOf }: IOrderItemsProps) => {
  const { money } = useShopFormat();
  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const { id, productName, imageUrl, quantity, unitPriceVnd } = item;
        const note = noteOf?.(item) ?? null;
        return (
          <li key={id} className="flex items-center gap-3 text-sm">
            <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
              <Image src={imageUrl} alt="" fit="contain" isFill sizes="64px" className="p-1" />
            </span>
            <div className="min-w-0 grow">
              <p className="font-medium wrap-anywhere text-ink">{productName}</p>
              {note === null ? null : <div className="mt-1 text-muted">{note}</div>}
            </div>
            <span className="shrink-0 text-right tabular-nums">
              <span className="block font-medium text-ink">{money(unitPriceVnd)}</span>
              <span className="text-muted">× {quantity}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
};
