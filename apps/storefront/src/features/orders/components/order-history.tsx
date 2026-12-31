'use client';

import { REVIEW_WINDOW_DAYS } from '@mu/domain';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { LineIcon } from '@/components/icons/line-icon';
import { StorePagination } from '@/components/layout/store-pagination';
import { PendingCheckouts } from '@/features/checkout/components/pending-checkouts';
import { useOpenCheckout } from '@/features/checkout/hooks/use-open-checkout';
import { MyReviews } from '@/features/reviews/components/my-reviews';
import { ReviewSheet } from '@/features/reviews/components/review-sheet';
import { reviewDay } from '@/features/reviews/utils/review-day';
import { useOwnReviews } from '@/features/reviews/hooks/use-own-reviews';
import { useSession } from '@/features/session/components/session-provider';
import { useRequiredAccount } from '@/features/session/hooks/use-required-account';
import { useRefusalText } from '@/hooks/use-refusal-text';
import { Link } from '@/i18n/navigation';
import type { ReviewChance } from './order-card-items';
import type { IOrderView } from '../utils/order';
import { ORDER_TABS, type OrderTab } from '../utils/order-tabs';
import { useBuyAgain } from '../hooks/use-buy-again';
import { ORDERS_PER_PAGE, useOrderList } from '../hooks/use-order-list';
import { CancelOrderModal } from './cancel-order';
import { OrderCard } from './order-card';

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

export interface IOrderHistoryProps {
  readonly initialTab: OrderTab;
  /** Emails and notices link to one order: it stands open. */
  readonly initialOrderId: number | null;
  /** Inside the account hub, which already has an `h2`. */
  readonly isEmbedded?: boolean;
}

const OwnOrders = ({ initialTab, initialOrderId, isEmbedded = false }: IOrderHistoryProps) => {
  const tCommon = useTranslations('common');
  const checkout = useOpenCheckout();
  const reviews = useOrderReviews();
  const { buyAgain, busyOrderId } = useBuyAgain();
  const [tab, setTab] = useState(initialTab);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(initialOrderId);
  const [cancelling, setCancelling] = useState<IOrderView>();
  const [reviewView, setReviewView] = useState<ReviewView>('pending');
  const { orders, total, counts, isLoading, problem, hasFailed, load, reloadOne } = useOrderList(tab, page);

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
      {(tab === 'all' || tab === 'to_pay') && <PendingCheckouts checkout={checkout} />}
      {tab === 'to_review' && (
        <ReviewSwitch
          view={reviewView}
          counts={{ pending: reviews.pending.length, done: reviews.posted.length }}
          onPick={setReviewView}
        />
      )}
      {isWrittenShown && <MyReviews reviews={reviews.posted} />}
      {!isWrittenShown && hasFailed && !isLoading && (
        <div className="purchases-empty" role="alert">
          <p>{problem ?? tCommon('error')}</p>
          <button
            type="button"
            className="mu-button"
            onClick={() => {
              void load();
            }}
          >
            {tCommon('retry')}
          </button>
        </div>
      )}
      {!isWrittenShown && !hasFailed && orders.length === 0 && <NoOrders tab={tab} isLoading={isLoading} />}
      {!isWrittenShown && orders.length > 0 && (
        <div className="flex flex-col gap-4">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              heading={isEmbedded ? 'h3' : 'h2'}
              isOpen={openId === order.id}
              isBuyingAgain={busyOrderId === order.id}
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
        <ReviewSheet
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
export const OrderHistory = (props: IOrderHistoryProps) => {
  const tCommon = useTranslations('common');
  const refusalText = useRefusalText();
  const account = useRequiredAccount();
  const { status, error, refresh } = useSession();

  if (account) return <OwnOrders key={account.id} {...props} />;
  if (status === 'failed') {
    return (
      <div className="purchases-empty" role="alert">
        <p>{refusalText(error)}</p>
        <button
          type="button"
          className="mu-button"
          onClick={() => {
            void refresh();
          }}
        >
          {tCommon('retry')}
        </button>
      </div>
    );
  }
  return <NoOrders tab="all" isLoading />;
};
