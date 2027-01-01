import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import type { ModelFamily, PawnConditionCase } from './pawn';

type BodyOf<TName extends keyof operations> = operations[TName] extends {
  requestBody: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;

type RequestKey = Readonly<{ 'idempotency-key': string }>;

const at = (contractId: number) => ({ path: { contractId } });

export const actOnPawn = async (contractId: number, body: BodyOf<'AdminPawnController_act_v1'>): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/pawn/{contractId}/actions', { params: at(contractId), body }));
};

export const decidePawnConditionCase = async (
  contractId: number,
  body: BodyOf<'AdminPawnController_decideCondition_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/pawn/{contractId}/condition-case', { params: at(contractId), body }));
};

export const recordPawnDisbursement = async (
  contractId: number,
  body: BodyOf<'AdminPawnController_disburse_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/pawn/{contractId}/disbursement', { params: at(contractId), body }));
};

export const recordPawnExtensionCredit = async (
  contractId: number,
  body: BodyOf<'AdminPawnController_prepayExtension_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/pawn/{contractId}/extension-credit', { params: at(contractId), body }));
};

export const recordPawnRedemption = async (
  contractId: number,
  body: BodyOf<'AdminPawnController_redeem_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/pawn/{contractId}/redemption', { params: at(contractId), body }));
};

export const requestPawnCreditRefund = async (
  contractId: number,
  body: BodyOf<'AdminPawnController_requestCreditRefund_v1'>,
  header: RequestKey,
): Promise<void> => {
  bodyOf(
    await shopApi.POST('/api/v1/admin/pawn/{contractId}/credit-refund-request', {
      params: { ...at(contractId), header },
      body,
    }),
  );
};

export const takePawnIntoStock = async (
  contractId: number,
  body: BodyOf<'AdminPawnController_takeIn_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/pawn/{contractId}/intake', { params: at(contractId), body }));
};

export const publishPawnListing = async (
  contractId: number,
  body: BodyOf<'AdminPawnController_publish_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/pawn/{contractId}/publish', { params: at(contractId), body }));
};

export const offerPawnDisposal = async (
  contractId: number,
  body: BodyOf<'AdminPawnDisposalController_offer_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/pawn/{contractId}/disposal/offer', { params: at(contractId), body }));
};

export const executePawnDisposal = async (
  contractId: number,
  body: BodyOf<'AdminPawnDisposalController_apply_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/pawn/{contractId}/disposal/execute', { params: at(contractId), body }));
};

export const recordPawnDisposalPayment = async (
  contractId: number,
  body: BodyOf<'AdminPawnDisposalController_pay_v1'>,
  header: RequestKey,
): Promise<void> => {
  bodyOf(
    await shopApi.POST('/api/v1/admin/pawn/{contractId}/disposal/payment', {
      params: { ...at(contractId), header },
      body,
    }),
  );
};

export const searchModelFamilies = async (q: string): Promise<readonly ModelFamily[]> =>
  bodyOf(await shopApi.GET('/api/v1/model-families', { params: { query: q ? { q } : {} } }));

export const matchConditionCase = async (
  body: BodyOf<'ConditionCaseController_match_v1'>,
): Promise<PawnConditionCase> => bodyOf(await shopApi.POST('/api/v1/condition-cases/match', { body }));
