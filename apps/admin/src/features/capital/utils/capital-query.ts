import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { type IPeriod, readPeriod } from '../../../lib/dates/period';
import { versionsOf } from '../../policies/utils/policy';
import { loadBusinessReport } from '../../reports/utils/report';
import { type CapitalKind, KIND_LABELS, type ProfitWeekDetail } from './capital';

export const CAPITAL_TABS = {
  overview: 'Tổng quan',
  weeks: 'Chia lợi nhuận tuần',
  book: 'Sổ vốn góp',
} as const;
export type CapitalTab = keyof typeof CAPITAL_TABS;
export type PeriodUnit = 'week' | 'month';

export interface ICapitalQuery extends IPeriod {
  readonly tab: CapitalTab;
  readonly unit: PeriodUnit;
  readonly page: number;
  readonly kind?: CapitalKind | undefined;
}

export const PER_PAGE = 20;

export const readCapitalQuery = (search: URLSearchParams, now = new Date()): ICapitalQuery => ({
  ...readPeriod(search, now),
  tab: (Object.keys(CAPITAL_TABS) as CapitalTab[]).find((known) => known === search.get('tab')) ?? 'overview',
  unit: search.get('unit') === 'month' ? 'month' : 'week',
  page: Math.max(1, Math.trunc(Number(search.get('page'))) || 1),
  kind: (Object.keys(KIND_LABELS) as CapitalKind[]).find((known) => known === search.get('kind')),
});

export const capitalSearch = ({ tab, from, to, unit, page, kind }: ICapitalQuery): Record<string, string> => ({
  ...(tab !== 'overview' && { tab }),
  from,
  to,
  ...(unit === 'month' && tab === 'overview' && { unit }),
  ...(kind && tab === 'book' && { kind }),
  ...(page > 1 && tab === 'book' && { page: String(page) }),
});

const FINANCE = '/api/v1/admin/finance';

/** Only what the open tab shows. */
export const loadCapital = async ({ tab, from, to, unit, page, kind }: ICapitalQuery) => {
  switch (tab) {
    case 'overview': {
      const [summary, report, stockPolicies] = await Promise.all([
        shopApi.GET(`${FINANCE}/summary`, { params: { query: { from, to, groupBy: unit } } }).then(bodyOf),
        loadBusinessReport({ from, to }),
        versionsOf('stock-cost', 1),
      ]);
      return { tab, summary, report, stockPolicy: stockPolicies[0] };
    }
    case 'weeks':
      return {
        tab,
        weeks: bodyOf(await shopApi.GET(`${FINANCE}/profit-weeks`, { params: { query: { from, to } } })),
      };
    case 'book': {
      const query = { from, to, page, perPage: PER_PAGE, ...(kind && { kind }) };
      return { tab, book: bodyOf(await shopApi.GET(`${FINANCE}/capital`, { params: { query } })) };
    }
  }
};

export const loadWeek = async (weekStart: string): Promise<ProfitWeekDetail> =>
  bodyOf(await shopApi.GET(`${FINANCE}/profit-weeks/{weekStart}`, { params: { path: { weekStart } } }));
