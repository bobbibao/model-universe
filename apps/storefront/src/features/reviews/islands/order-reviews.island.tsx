'use client';

import { Button } from '@mu/ui';
import { reviewDeadline } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { OrderItems } from '@/features/orders/components/order-items';
import type { Order } from '@/features/orders/order';
import { useShopFormat } from '@/lib/use-shop-format';
import type { PendingReview } from '../review';
import { useOwnReviews } from '../use-own-reviews';
import { ReviewDialogIsland } from './review-sheet.island';

/** The goods of a delivered order, each with its review: to write, written, or too late. */
export const OrderReviewsIsland = ({ order }: { readonly order: Order }) => {
  const t = useTranslations('reviews');
  const { date } = useShopFormat();
  // The order is whole without its reviews, so a failure only hides them.
  const { reviews, reload } = useOwnReviews();
  const [chosen, setChosen] = useState<PendingReview>();
  const pendingOf = (productId: number) => reviews?.pending.find(({ productIds }) => productIds.includes(productId));
  const deadline = order.deliveredAt === null ? null : reviewDeadline(new Date(order.deliveredAt));
  const isOver = deadline !== null && deadline.getTime() < Date.now();
  const canReview = order.items.some(({ productId }) => pendingOf(productId));

  return (
    <>
      <OrderItems
        items={order.items}
        noteOf={({ productId, productName }) => {
          const pending = pendingOf(productId);
          if (pending)
            return (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                aria-label={t('reviewOf', { name: productName })}
                onClick={() => {
                  setChosen(pending);
                }}
              >
                {t('review')}
              </Button>
            );
          if (reviews?.posted.some(({ productIds }) => productIds.includes(productId))) return t('reviewed');
          return reviews && isOver ? t('tooLate') : null;
        }}
      />
      {canReview && deadline ? (
        <p className="mt-4 text-sm leading-6 text-muted">{t('reviewBy', { date: date(deadline.toISOString()) })}</p>
      ) : null}
      <ReviewDialogIsland
        product={chosen}
        onClose={() => {
          setChosen(undefined);
        }}
        onPosted={() => void reload()}
      />
    </>
  );
};
