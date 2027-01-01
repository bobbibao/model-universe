import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { type IPeriod, readPeriod } from '../../../lib/dates/period';
import { shopApi } from '../../../lib/api/shop-api';
import {
  CATEGORY_LABELS,
  type CostCategory,
  type CostGroup,
  GROUP_LABELS,
  PAYMENT_LABELS,
  type PaymentMethod,
} from './cost';

export const FINANCE_TABS = {
  expenses: 'Sổ chi phí',
  planned: 'Chờ thanh toán',
  types: 'Loại chi phí',
  orders: 'Đối soát đơn hàng',
  differences: 'Sai lệch dữ liệu',
} as const;
export type FinanceTab = keyof typeof FINANCE_TABS;

export interface IFinanceQuery extends IPeriod {
  readonly tab: FinanceTab;
  readonly page: number;
  /** Of orders the number or a part of the recipient's name; of expenses a part of the name, the note or the document. */
  readonly q: string;
  readonly group?: CostGroup | undefined;
  readonly category?: CostCategory | undefined;
  readonly method?: PaymentMethod | undefined;
  /** The account that wrote the expense down. */
  readonly by?: number | undefined;
}

export const PER_PAGE = 20;

const oneOf = <TValue extends string>(
  labels: Readonly<Record<TValue, string>>,
  value: string | null,
): TValue | undefined => (Object.keys(labels) as TValue[]).find((known) => known === value);

export const readFinanceQuery = (search: URLSearchParams, now = new Date()): IFinanceQuery => {
  const rawTab = search.get('tab');
  const tab = rawTab === 'payments' ? 'differences' : (oneOf(FINANCE_TABS, rawTab) ?? 'expenses');
  const by = Number(search.get('by'));
  return {
    ...readPeriod(search, now),
    tab,
    page: Math.max(1, Math.trunc(Number(search.get('page'))) || 1),
    q: search.get('q')?.trim() ?? '',
    group: oneOf(GROUP_LABELS, search.get('group')),
    category: oneOf(CATEGORY_LABELS, search.get('category')),
    method: oneOf(PAYMENT_LABELS, search.get('method')),
    by: Number.isSafeInteger(by) && by > 0 ? by : undefined,
  };
};

export const financeSearch = ({
  tab,
  from,
  to,
  page,
  q,
  group,
  category,
  method,
  by,
}: IFinanceQuery): Record<string, string> => ({
  ...(tab !== 'expenses' && { tab }),
  from,
  to,
  ...(q && (tab === 'orders' || tab === 'expenses') && { q }),
  ...(tab === 'expenses' && {
    ...(group && { group }),
    ...(category && { category }),
    ...(method && { method }),
    ...(by && { by: String(by) }),
  }),
  ...(page > 1 && { page: String(page) }),
});

type JsonOf<TName extends keyof operations> = operations[TName] extends {
  responses: { 200: { content: { 'application/json': infer TBody } } };
}
  ? TBody
  : never;
export type ExpensePage = JsonOf<'AdminExpensesController_list_v1'>;
export type Expense = ExpensePage['items'][number];
export type PlannedExpense = JsonOf<'AdminExpenseDraftsController_list_v1'>[number];
export type BookedOrderPage = JsonOf<'AdminOrderReviewsController_search_v1'>;
export type BookedOrder = BookedOrderPage['items'][number];
export type Difference = JsonOf<'AdminReconciliationController_list_v1'>[number];

const FINANCE = '/api/v1/admin/finance';
export const listTypes = () => shopApi.GET(`${FINANCE}/cost-types`).then(bodyOf);

/** Only what the open tab shows. */
export const loadFinance = async ({ tab, from, to, page, q, group, category, method, by }: IFinanceQuery) => {
  const query = { from, to, page, perPage: PER_PAGE, ...(q && { q }) };
  switch (tab) {
    case 'expenses': {
      const filters = {
        ...(group && { group }),
        ...(category && { category }),
        ...(method && { paymentMethod: method }),
        ...(by && { recordedByUserId: by }),
      };
      const [expenses, types] = await Promise.all([
        shopApi.GET(`${FINANCE}/expenses`, { params: { query: { ...query, ...filters } } }).then(bodyOf),
        listTypes(),
      ]);
      return { tab, expenses, types };
    }
    case 'planned': {
      const [planned, types] = await Promise.all([shopApi.GET(`${FINANCE}/expense-drafts`).then(bodyOf), listTypes()]);
      return { tab, planned, types };
    }
    case 'types':
      return { tab, types: await listTypes() };
    case 'orders':
      return { tab, orders: bodyOf(await shopApi.GET(`${FINANCE}/orders`, { params: { query } })) };
    case 'differences':
      return { tab, differences: bodyOf(await shopApi.GET(`${FINANCE}/differences`)) };
  }
};
