import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type BodyOf<TName extends keyof operations> = operations[TName] extends {
  requestBody: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;
type RequestKey = Readonly<{ 'idempotency-key': string }>;
export type CostTypeFields = BodyOf<'AdminCostTypesController_create_v1'>;
export type ExpenseRecord = BodyOf<'AdminExpensesController_record_v1'>;
export type PlannedExpenseRecord = BodyOf<'AdminExpenseDraftsController_add_v1'>;
export type ExpensePayment = BodyOf<'AdminExpenseDraftsController_pay_v1'>;
export type ReviewRequest = BodyOf<'AdminOrderReviewsController_save_v1'>;

const FINANCE = '/api/v1/admin/finance';

export const createCostType = async (body: CostTypeFields, headers: RequestKey): Promise<void> => {
  bodyOf(await shopApi.POST(`${FINANCE}/cost-types`, { body, headers }));
};

export const updateCostType = async (
  costTypeId: number,
  body: BodyOf<'AdminCostTypesController_update_v1'>,
  headers: RequestKey,
): Promise<void> => {
  bodyOf(await shopApi.PUT(`${FINANCE}/cost-types/{costTypeId}`, { params: { path: { costTypeId } }, body, headers }));
};

export const removeCostType = async (
  costTypeId: number,
  body: BodyOf<'AdminCostTypesController_remove_v1'>,
  headers: RequestKey,
): Promise<void> => {
  const path = `${FINANCE}/cost-types/{costTypeId}/remove` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { costTypeId } }, body, headers }));
};

export const recordExpense = async (body: ExpenseRecord, header: RequestKey) =>
  bodyOf(await shopApi.POST(`${FINANCE}/expenses`, { params: { header }, body }));

export const planExpense = async (body: PlannedExpenseRecord, headers: RequestKey) =>
  bodyOf(await shopApi.POST(`${FINANCE}/expense-drafts`, { body, headers }));

export const payPlannedExpense = async (draftId: number, body: ExpensePayment, headers: RequestKey): Promise<void> => {
  const path = `${FINANCE}/expense-drafts/{draftId}/pay` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { draftId } }, body, headers }));
};

export const removePlannedExpense = async (
  draftId: number,
  body: { expectedVersion: number },
  headers: RequestKey,
): Promise<void> => {
  const path = `${FINANCE}/expense-drafts/{draftId}/remove` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { draftId } }, body, headers }));
};

export const reverseExpense = async (
  expenseId: number,
  body: BodyOf<'AdminExpensesController_reverse_v1'>,
  header: RequestKey,
): Promise<void> => {
  const path = `${FINANCE}/expenses/{expenseId}/reverse` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { expenseId }, header }, body }));
};

export const loadBookedOrder = async (orderId: number) =>
  bodyOf(await shopApi.GET(`${FINANCE}/orders/{orderId}`, { params: { path: { orderId } } }));

export const saveReview = async (orderId: number, body: ReviewRequest, headers: RequestKey): Promise<void> => {
  const path = `${FINANCE}/orders/{orderId}/reviews` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { orderId } }, body, headers }));
};
