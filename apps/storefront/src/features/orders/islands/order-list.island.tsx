'use client';

import { Button, EmptyState, Icon, Image, Pagination, Skeleton, Tabs } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { OpenCheckoutIsland } from '@/features/checkout/islands/open-checkout.island';
import { useOpenCheckout } from '@/features/checkout/use-open-checkout';
import { OwnReviewsIsland } from '@/features/reviews/islands/own-reviews.island';
import { useOwnReviews } from '@/features/reviews/use-own-reviews';
import { Notice } from '@/features/session/components/notice';
import { Link } from '@/i18n/navigation';
import type { AnswerOf } from '@/lib/api-answer';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { OrderStateBadge } from '../components/order-state-badge';
import { type Order, orderCode, stateOf } from '../order';

const PER_PAGE = 10;
const PICTURES = 4;

type OrderPage = AnswerOf<'/api/v1/orders'>;

/** The goods to review stand beside the orders, though they are no list of orders. */
const TABS = ['all', 'to_pay', 'to_ship', 'shipping', 'to_review', 'returns'] as const;
type Tab = (typeof TABS)[number];

const isTab = (value: string): value is Tab => (TABS as readonly string[]).includes(value);

const OrderCard = ({ order }: { readonly order: Order }) => {
  const t = useTranslations('orders');
  const { money, time } = useShopFormat();
  const { id, items, createdAt, paymentDueAt, totalVnd, prepaidVnd, paymentStatus, status } = order;
  const state = stateOf(order);
  const [first] = items;
  const isTracked = state === 'shipping';

  return (
    <li className="rounded-panel border border-ivory-line bg-surface p-4 shadow-mu-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-navy-950">{t('orderTitle', { code: orderCode(id) })}</h3>
          <p className="text-sm text-muted">{time(createdAt)}</p>
        </div>
        <OrderStateBadge order={order} />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <div className="flex shrink-0">
          {items.slice(0, PICTURES).map((item, index) => (
            <span
              key={item.id}
              className={`relative h-14 w-14 overflow-hidden rounded-control border border-ivory-line bg-paper ${index > 0 ? '-ml-5' : ''}`}
            >
              <Image src={item.imageUrl} alt="" fit="contain" isFill sizes="56px" className="p-1" />
            </span>
          ))}
        </div>
        <p className="min-w-0 text-sm leading-6 wrap-anywhere text-ink">
          {items.length > 1 ? t('firstItem', { name: first?.productName ?? '', more: items.length - 1 }) : null}
          {items.length === 1 ? `${first?.productName ?? ''} × ${String(first?.quantity ?? 1)}` : null}
        </p>
      </div>
      {state === 'toPay' && paymentDueAt ? (
        <p className="mt-3 text-sm text-ink">{t('payBy', { time: time(paymentDueAt) })}</p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ivory-line pt-4">
        <p className="text-sm text-ink-muted">
          {t('total')} <strong className="text-base font-semibold text-navy-950 tabular-nums">{money(totalVnd)}</strong>
          {status !== 'CANCELLED' && prepaidVnd > 0 ? (
            <span className="block">
              {paymentStatus === 'PAID' ? t('paidInFull') : t('paidPart', { amount: money(prepaidVnd) })}
            </span>
          ) : null}
        </p>
        <Button asChild variant={state === 'toPay' ? 'primary' : 'secondary'}>
          <Link href={`/order-history?order=${String(id)}`}>
            {t(state === 'toPay' ? 'pay' : isTracked ? 'track' : 'detail')}
            <span className="sr-only"> {orderCode(id)}</span>
          </Link>
        </Button>
      </div>
    </li>
  );
};

/** The orders of the customer by what happens to them, and the checkout that still waits for its payment. */
export interface IOrderListIslandProps {
  /** From the address of the page. */
  readonly initialTab?: string | readonly string[] | undefined;
}

export const OrderListIsland = ({ initialTab }: IOrderListIslandProps) => {
  const t = useTranslations('orders');
  const problemText = useAccountProblem();
  const checkout = useOpenCheckout();
  const ownReviews = useOwnReviews();
  const [tab, setTab] = useState(() => TABS.find((value) => value === initialTab) ?? 'all');
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState<OrderPage>();
  const [counts, setCounts] = useState<Readonly<Record<string, number>>>({});
  const [problem, setProblem] = useState<string>();

  const load = useCallback(async (): Promise<void> => {
    setProblem(undefined);
    if (tab === 'to_review') return;
    try {
      const query = { tab, page, perPage: PER_PAGE };
      const [found, summary] = await Promise.all([
        answerOf(visitorApi().GET('/api/v1/orders', { params: { query } })),
        answerOf(visitorApi().GET('/api/v1/orders/summary')),
      ]);
      setOrders(found);
      setCounts(summary);
    } catch (error) {
      setProblem(problemText(error));
    }
  }, [tab, page, problemText]);

  useEffect(() => {
    setOrders(undefined);
    void load();
  }, [load]);

  const countOf = (value: Tab): number =>
    value === 'to_review' ? (ownReviews.reviews?.pending.length ?? 0) : (counts[value] ?? 0);

  const list = (
    <>
      {problem === undefined ? null : (
        <Notice tone="danger">
          <p>{problem}</p>
          <button
            type="button"
            onClick={() => {
              void load();
            }}
            className="min-h-11 cursor-pointer font-semibold underline"
          >
            {t('retry')}
          </button>
        </Notice>
      )}
      {tab === 'to_review' ? <OwnReviewsIsland {...ownReviews} /> : null}
      {tab !== 'to_review' && !orders && problem === undefined ? (
        <div role="status" className="space-y-4">
          <span className="sr-only">{t('loading')}</span>
          <Skeleton className="h-44 rounded-panel" />
          <Skeleton className="h-44 rounded-panel" />
        </div>
      ) : null}
      {tab !== 'to_review' && orders?.items.length === 0 ? (
        <EmptyState
          iconName="bag"
          title={t(`empty.${tab}`)}
          action={
            <Button asChild variant="secondary">
              <Link href="/cua-hang">
                <Icon name="search" size={16} />
                {t('browse')}
              </Link>
            </Button>
          }
        />
      ) : null}
      {orders && orders.items.length > 0 ? (
        <>
          <ul className="space-y-4">
            {orders.items.map((order) => (
              <OrderCard key={order.id} order={order} />
            ))}
          </ul>
          {orders.total > PER_PAGE ? (
            <Pagination
              page={page}
              totalPages={Math.ceil(orders.total / PER_PAGE)}
              onPageChange={setPage}
              labels={{
                navigationLabel: t('pages'),
                previousLabel: t('previousPage'),
                nextLabel: t('nextPage'),
                pageLabel: (number) => t('page', { page: number }),
              }}
            />
          ) : null}
        </>
      ) : null}
    </>
  );

  return (
    <section aria-labelledby="orders-title" className="space-y-5">
      <h2 id="orders-title" className="text-title-sm font-semibold text-navy-950">
        {t('title')}
      </h2>
      <OpenCheckoutIsland checkout={checkout} />
      <Tabs
        listLabel={t('tabsLabel')}
        value={tab}
        onValueChange={(value) => {
          if (!isTab(value)) return;
          setTab(value);
          setPage(1);
        }}
        items={TABS.map((value) => ({
          value,
          label: t(`tabs.${value}`),
          badge: value !== 'all' && countOf(value) > 0 ? countOf(value) : undefined,
          content: list,
        }))}
        panelClassName="mt-5 space-y-5"
      />
    </section>
  );
};
