import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type BodyOf<TName extends keyof operations> = operations[TName] extends {
  requestBody: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;
type RequestKey = Readonly<{ 'idempotency-key': string }>;
export type CapitalRecord = BodyOf<'AdminCapitalController_record_v1'>;
export type WeekClosing = BodyOf<'AdminProfitController_closeWeek_v1'>;
export type ProfitShare = BodyOf<'AdminProfitController_allocate_v1'>;
export type PayoutRecord = BodyOf<'AdminProfitController_pay_v1'>;
interface IReason {
  readonly note: string;
}

const FINANCE = '/api/v1/admin/finance';

export const recordCapital = async (body: CapitalRecord, header: RequestKey): Promise<void> => {
  bodyOf(await shopApi.POST(`${FINANCE}/capital`, { params: { header }, body }));
};

export const reverseCapital = async (entryId: number, body: IReason, header: RequestKey): Promise<void> => {
  const path = `${FINANCE}/capital/{entryId}/reverse` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { entryId }, header }, body }));
};

export const closeWeek = async (weekStart: string, body: WeekClosing, headers: RequestKey): Promise<void> => {
  const path = `${FINANCE}/profit-weeks/{weekStart}/close` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { weekStart } }, body, headers }));
};

export const allocateProfit = async (weekStart: string, body: ProfitShare, headers: RequestKey): Promise<void> => {
  const path = `${FINANCE}/profit-weeks/{weekStart}/allocate` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { weekStart } }, body, headers }));
};

export const reverseAllocation = async (allocationId: number, body: IReason, headers: RequestKey): Promise<void> => {
  const path = `${FINANCE}/profit-allocations/{allocationId}/reverse` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { allocationId } }, body, headers }));
};

export const payProfit = async (allocationId: number, body: PayoutRecord, header: RequestKey): Promise<void> => {
  const path = `${FINANCE}/profit-allocations/{allocationId}/payouts` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { allocationId }, header }, body }));
};

export const reversePayout = async (
  { allocationId, payoutId }: { readonly allocationId: number; readonly payoutId: number },
  body: IReason,
  header: RequestKey,
): Promise<void> => {
  const path = `${FINANCE}/profit-allocations/{allocationId}/payouts/{payoutId}/reverse` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { allocationId, payoutId }, header }, body }));
};
