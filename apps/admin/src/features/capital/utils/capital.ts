import type { operations } from '@mu/api-client';

type JsonOf<TName extends keyof operations> = operations[TName] extends {
  responses: { 200: { content: { 'application/json': infer TBody } } };
}
  ? TBody
  : never;

export type CapitalSummary = JsonOf<'AdminCapitalController_summary_v1'>;
export type CapitalPeriod = CapitalSummary['total'];
export type CapitalPage = JsonOf<'AdminCapitalController_list_v1'>;
export type CapitalEntry = CapitalPage['items'][number];
export type CapitalKind = CapitalEntry['kind'];
export type ProfitWeek = JsonOf<'AdminProfitController_listWeeks_v1'>[number];
export type ProfitWeekDetail = JsonOf<'AdminProfitController_getWeek_v1'>;
export type Allocation = NonNullable<ProfitWeek['allocation']>;
export type Payout = Allocation['payouts'][number];

export const KIND_LABELS: Readonly<Record<CapitalKind, string>> = {
  OPENING: 'Vốn ban đầu',
  ADD: 'Góp thêm',
  WITHDRAW: 'Rút vốn',
};

interface IWeekState {
  readonly label: string;
  readonly look: 'draft' | 'warning' | 'info' | 'processing' | 'settled';
}

/** What the owner still has to do with a week. */
export const stateOf = ({ isFinished, result, allocation, eligibleVnd }: ProfitWeek): IWeekState => {
  if (!result) return isFinished ? { label: 'Chưa chốt', look: 'warning' } : { label: 'Đang diễn ra', look: 'draft' };
  if (!allocation) return eligibleVnd ? { label: 'Chờ chia', look: 'info' } : { label: 'Đã chốt', look: 'settled' };
  return allocation.pendingVnd > 0
    ? { label: 'Chờ trả chủ', look: 'processing' }
    : { label: 'Đã xong', look: 'settled' };
};

export const weekPath = (weekStart: string): string => `/finance/capital/weeks/${weekStart}`;
