'use client';

import { REVIEW_WINDOW_DAYS } from '@mu/domain';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { LineIcon } from '@/components/line-icon';
import { StorePagination } from '@/components/store-pagination';
import { PendingCheckoutsIsland } from '@/features/checkout/islands/pending-checkouts.island';
import { useOpenCheckout } from '@/features/checkout/use-open-checkout';
import { MyReviews } from '@/features/reviews/components/my-reviews';
import { ReviewSheetIsland } from '@/features/reviews/islands/review-sheet.island';
import { reviewDay } from '@/features/reviews/review-day';
import { useOwnReviews } from '@/features/reviews/use-own-reviews';
import { useRequiredAccount } from '@/features/session/use-required-account';
import { Link } from '@/i18n/navigation';
import type { ReviewChance } from '../components/order-card-items';
import type { IOrderView } from '../order';
import { ORDER_TABS, type OrderTab } from '../order-tabs';
import { useBuyAgain } from '../use-buy-again';
import { ORDERS_PER_PAGE, useOrderList } from '../use-order-list';
import { CancelOrderModal } from './cancel-order.island';
import { OrderCardIsland } from './order-card.island';

interface ITabsProps {
  readonly tab: OrderTab;
  readonly countOf: (tab: OrderTab) => number;
  readonly onPick: (tab: OrderTab) => void;
}

const OrderTabs = ({ tab, countOf, onPick }: ITabsProps) => {
  const t = useTranslations('purchases');
  return (
    <div className="purchases-tabs" role="tablist" aria-label={t('tabsLabel')}>
      {ORDER_TABS.map((value) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={tab === value}
          onClick={() => {
            onPick(value);
          }}
        >
          {t(`tabs.${value}`)}
          {value !== 'all' && countOf(value) > 0 && <span className="purchases-tab-count">{countOf(value)}</span>}
        </button>
      ))}
    </div>
  );
};

type ReviewView = 'pending' | 'done';

interface IReviewSwitchProps {
  readonly view: ReviewView;
  readonly counts: Readonly<Record<ReviewView, number>>;
  readonly onPick: (view: ReviewView) => void;
}

const ReviewSwitch = ({ view, counts, onPick }: IReviewSwitchProps) => {
  const t = useTranslations('reviewRewards');
  return (
    <div className="purchases-review-switch">
      <div role="radiogroup" aria-label={t('pendingTab')}>
        {(['pending', 'done'] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={view === value}
            className={view === value ? 'is-active' : ''}
            onClick={() => {
              onPick(value);
            }}
          >
            {t(value === 'pending' ? 'pendingTab' : 'doneTab')}
            <span>{counts[value]}</span>
          </button>
        ))}
      </div>
      <small>{t('windowNote', { days: REVIEW_WINDOW_DAYS })}</small>
    </div>
  );
};

const NoOrders = ({ tab, isLoading }: Pick<ITabsProps, 'tab'> & { readonly isLoading: boolean }) => {
  const t = useTranslations('purchases');
  const tCheckout = useTranslations('checkout');
  if (isLoading)
    return (
      <div className="flex justify-center py-24">
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-brand border-t-transparent" />
      </div>
    );
  return (
    <div className="purchases-empty">
      <LineIcon name="bag" size={36} />
      <p>{t(`empty.${tab}`)}</p>
      <Link href="/cua-hang" className="mu-button">
        {tCheckout('continue')}
      </Link>
    </div>
  );
};

/** What the customer can review of their orders, and the sheet to do it. */
const useOrderReviews = () => {
  const locale = useLocale();
  const { reviews, reload } = useOwnReviews();
  const [reviewedId, setReviewedId] = useState<number>();
  const pending = reviews?.pending ?? [];
  const posted = reviews?.posted ?? [];
  const pendingOf = (productId: number) => pending.find(({ productIds }) => productIds.includes(productId));
  return {
    pending,
    posted,
    reload,
    reviewedId,
    close: (): void => {
      setReviewedId(undefined);
    },
    open: (productId: number): void => {
      setReviewedId(pendingOf(productId)?.productId);
    },
    chanceOf: (productId: number): ReviewChance => {
      if (pendingOf(productId)) return 'open';
      return posted.some(({ productIds }) => productIds.includes(productId)) ? 'written' : 'over';
    },
    lastDayOf: ({ id }: IOrderView): string | null => {
      const reviewBy = pending.find(({ orderId }) => orderId === id)?.reviewBy;
      return reviewBy ? reviewDay(reviewBy, locale) : null;
    },
  };
};

export interface IOrderHistoryIslandProps {
  readonly initialTab: OrderTab;
  /** Emails and notices link to one order: it stands open. */
  readonly initialOrderId: number | null;
}

const OwnOrders = ({ initialTab, initialOrderId }: IOrderHistoryIslandProps) => {
  const checkout = useOpenCheckout();
  const reviews = useOrderReviews();
  const buyAgain = useBuyAgain();
  const [tab, setTab] = useState(initialTab);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(initialOrderId);
  const [cancelling, setCancelling] = useState<IOrderView>();
  const [reviewView, setReviewView] = useState<ReviewView>('pending');
  const { orders, total, counts, isLoading, load, reloadOne } = useOrderList(tab, page);

  const countOf = (value: OrderTab): number => {
    if (value === 'to_review') return new Set(reviews.pending.map(({ orderId }) => orderId)).size;
    return (counts[value] ?? 0) + (value === 'to_pay' && checkout.isWaiting ? 1 : 0);
  };
  const showPage = (next: number): void => {
    setOpenId(null);
    setPage(next);
  };
  const isWrittenShown = tab === 'to_review' && reviewView === 'done';

  return (
    <>
      <OrderTabs
        tab={tab}
        countOf={countOf}
        onPick={(value) => {
          setTab(value);
          showPage(1);
        }}
      />
      {(tab === 'all' || tab === 'to_pay') && <PendingCheckoutsIsland checkout={checkout} />}
      {tab === 'to_review' && (
        <ReviewSwitch
          view={reviewView}
          counts={{ pending: reviews.pending.length, done: reviews.posted.length }}
          onPick={setReviewView}
        />
      )}
      {isWrittenShown && <MyReviews reviews={reviews.posted} />}
      {!isWrittenShown && orders.length === 0 && <NoOrders tab={tab} isLoading={isLoading} />}
      {!isWrittenShown && orders.length > 0 && (
        <div className="flex flex-col gap-4">
          {orders.map((order) => (
            <OrderCardIsland
              key={order.id}
              order={order}
              isOpen={openId === order.id}
              reviewBy={reviews.lastDayOf(order)}
              chanceOf={reviews.chanceOf}
              onReview={reviews.open}
              onToggle={(isOpen) => {
                setOpenId(isOpen ? order.id : null);
              }}
              onBuyAgain={() => {
                void buyAgain(order);
              }}
              onCancel={() => {
                setCancelling(order);
              }}
              onChanged={() => reloadOne(order.id)}
            />
          ))}
        </div>
      )}
      {!isWrittenShown && (
        <StorePagination page={page} perPage={ORDERS_PER_PAGE} total={total} unit="orders" onPageChange={showPage} />
      )}
      {reviews.reviewedId !== undefined && (
        <ReviewSheetIsland
          items={reviews.pending}
          initialProductId={reviews.reviewedId}
          onReviewed={() => {
            void reviews.reload();
          }}
          onClose={() => {
            reviews.close();
            // A written review moves the order to another tab.
            void load();
          }}
        />
      )}
      {cancelling && (
        <CancelOrderModal
          order={cancelling}
          onCancelled={({ id }) => {
            void reloadOne(id);
          }}
          onClose={() => {
            setCancelling(undefined);
          }}
        />
      )}
    </>
  );
};

/** The orders of the customer by what happens to them; each opens in place. */
export const OrderHistoryIsland = (props: IOrderHistoryIslandProps) => {
  const account = useRequiredAccount();
  return account ? <OwnOrders key={account.id} {...props} /> : <NoOrders tab="all" isLoading />;
};
