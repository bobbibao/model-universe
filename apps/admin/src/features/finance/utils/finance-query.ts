import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { type IPeriod, readPeriod } from '../../../lib/dates/period';
import { shopApi } from '../../../lib/api/shop-api';

export const FINANCE_TABS = {
  expenses: 'Sổ chi phí',
  types: 'Loại chi phí',
  orders: 'Đối soát đơn hàng',
  differences: 'Sai lệch dữ liệu',
} as const;
export type FinanceTab = keyof typeof FINANCE_TABS;

export interface IFinanceQuery extends IPeriod {
  readonly tab: FinanceTab;
  readonly page: number;
  /** An order number or a part of the recipient's name. */
  readonly q: string;
}

export const PER_PAGE = 20;

export const readFinanceQuery = (search: URLSearchParams, now = new Date()): IFinanceQuery => {
  const rawTab = search.get('tab');
  const tab: FinanceTab =
    rawTab === 'payments'
      ? 'differences'
      : ((Object.keys(FINANCE_TABS) as FinanceTab[]).find((known) => known === rawTab) ?? 'expenses');
  return {
    ...readPeriod(search, now),
    tab,
    page: Math.max(1, Math.trunc(Number(search.get('page'))) || 1),
    q: search.get('q')?.trim() ?? '',
  };
};

export const financeSearch = ({ tab, from, to, page, q }: IFinanceQuery): Record<string, string> => ({
  ...(tab !== 'expenses' && { tab }),
  from,
  to,
  ...(q && tab === 'orders' && { q }),
  ...(page > 1 && { page: String(page) }),
});

type JsonOf<TName extends keyof operations> = operations[TName] extends {
  responses: { 200: { content: { 'application/json': infer TBody } } };
}
  ? TBody
  : never;
export type ExpensePage = JsonOf<'AdminExpensesController_list_v1'>;
export type Expense = ExpensePage['items'][number];
export type BookedOrderPage = JsonOf<'AdminOrderReviewsController_search_v1'>;
export type BookedOrder = BookedOrderPage['items'][number];
export type Difference = JsonOf<'AdminReconciliationController_list_v1'>[number];

const FINANCE = '/api/v1/admin/finance';
const listTypes = () => shopApi.GET(`${FINANCE}/cost-types`).then(bodyOf);

/** Only what the open tab shows. */
export const loadFinance = async ({ tab, from, to, page, q }: IFinanceQuery) => {
  const query = { from, to, page, perPage: PER_PAGE };
  switch (tab) {
    case 'expenses': {
      const [expenses, types] = await Promise.all([
        shopApi.GET(`${FINANCE}/expenses`, { params: { query } }).then(bodyOf),
        listTypes(),
      ]);
      return { tab, expenses, types };
    }
    case 'types':
      return { tab, types: await listTypes() };
    case 'orders': {
      const orders = await shopApi.GET(`${FINANCE}/orders`, { params: { query: { ...query, ...(q && { q }) } } });
      return { tab, orders: bodyOf(orders) };
    }
    case 'differences':
      return { tab, differences: bodyOf(await shopApi.GET(`${FINANCE}/differences`)) };
  }
};
