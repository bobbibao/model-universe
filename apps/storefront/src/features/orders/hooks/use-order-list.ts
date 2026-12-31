import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import type { PendingReview } from '@/features/reviews/utils/review';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { IOrderView } from '../utils/order';
import type { OrderTab } from '../utils/order-tabs';
import { readOrder, toOrderView } from '../utils/read-order';

export const ORDERS_PER_PAGE = 5;

interface IOrderPage {
  readonly orders: readonly IOrderView[];
  readonly total: number;
}

/** The orders with something to review, the newest first. The server names their goods, not the orders. */
const readToReview = async (page: number): Promise<IOrderPage> => {
  const pending: readonly PendingReview[] = await answerOf(visitorApi().GET('/api/v1/reviews/pending'));
  const ids = [...new Set(pending.map(({ orderId }) => orderId))].toSorted((a, b) => b - a);
  const from = (page - 1) * ORDERS_PER_PAGE;
  return { orders: await Promise.all(ids.slice(from, from + ORDERS_PER_PAGE).map(readOrder)), total: ids.length };
};

const readTab = async (tab: Exclude<OrderTab, 'to_review'>, page: number): Promise<IOrderPage> => {
  const query = { tab, page, perPage: ORDERS_PER_PAGE };
  const { items, total } = await answerOf(visitorApi().GET('/api/v1/orders', { params: { query } }));
  return { orders: await Promise.all(items.map(toOrderView)), total };
};

const readCounts = (): Promise<Readonly<Record<string, number>>> =>
  answerOf(visitorApi().GET('/api/v1/orders/summary'));

/** One page of the orders in one tab, and how many orders of each tab still need something. */
export const useOrderList = (tab: OrderTab, page: number) => {
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [shown, setShown] = useState<IOrderPage>({ orders: [], total: 0 });
  const [counts, setCounts] = useState<Readonly<Record<string, number>>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [problem, setProblem] = useState<string>();
  const requestId = useRef(0);

  const load = useCallback(async (): Promise<void> => {
    const ticket = ++requestId.current;
    setIsLoading(true);
    setProblem(undefined);
    try {
      const [orders, summary] = await Promise.all([
        tab === 'to_review' ? readToReview(page) : readTab(tab, page),
        readCounts(),
      ]);
      if (ticket !== requestId.current) return;
      setShown(orders);
      setCounts(summary);
    } catch (error) {
      if (ticket !== requestId.current) return;
      const message = problemText(error);
      setShown({ orders: [], total: 0 });
      setProblem(message);
      notify({ tone: 'danger', title: message });
    } finally {
      if (ticket === requestId.current) setIsLoading(false);
    }
  }, [tab, page, notify, problemText]);

  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  /** Shows one order as it is now, without moving the others. */
  const reloadOne = async (orderId: number): Promise<void> => {
    const generation = requestId.current;
    try {
      const [fresh, summary] = await Promise.all([readOrder(orderId), readCounts()]);
      if (generation !== requestId.current) return;
      setShown((current) => ({
        ...current,
        orders: current.orders.map((order) => (order.id === orderId ? fresh : order)),
      }));
      setCounts(summary);
    } catch (error) {
      if (generation !== requestId.current) return;
      notify({ tone: 'danger', title: problemText(error) });
    }
  };

  return { ...shown, counts, isLoading, problem, hasFailed: problem !== undefined, load, reloadOne };
};
