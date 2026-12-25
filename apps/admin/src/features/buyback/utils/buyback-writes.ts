import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import type { BuybackConditionCase, ModelFamily } from './buyback';

type BodyOf<TName extends keyof operations> = operations[TName] extends {
  requestBody: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;

const at = (requestId: number) => ({ path: { requestId } });

export const actOnBuyback = async (requestId: number, body: BodyOf<'AdminBuybackController_act_v1'>): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/buyback/{requestId}/actions', { params: at(requestId), body }));
};

export const decideBuybackConditionCase = async (
  requestId: number,
  body: BodyOf<'AdminBuybackController_decideCondition_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/buyback/{requestId}/condition-case', { params: at(requestId), body }));
};

export const settleBuyback = async (
  requestId: number,
  body: BodyOf<'AdminBuybackController_settle_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/buyback/{requestId}/payout', { params: at(requestId), body }));
};

export const reviewBuybackListing = async (
  requestId: number,
  body: BodyOf<'AdminBuybackController_review_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/buyback/{requestId}/qc', { params: at(requestId), body }));
};

export const takeBuybackIntoStock = async (
  requestId: number,
  body: BodyOf<'AdminBuybackController_takeIn_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/buyback/{requestId}/intake', { params: at(requestId), body }));
};

export const publishBuybackListing = async (requestId: number, expectedVersion: number): Promise<void> => {
  bodyOf(
    await shopApi.POST('/api/v1/admin/buyback/{requestId}/publish', {
      params: at(requestId),
      body: { expectedVersion },
    }),
  );
};

export const searchModelFamilies = async (q: string): Promise<readonly ModelFamily[]> =>
  bodyOf(await shopApi.GET('/api/v1/model-families', { params: { query: q ? { q } : {} } }));

export const matchConditionCase = async (
  body: BodyOf<'ConditionCaseController_match_v1'>,
): Promise<BuybackConditionCase> => bodyOf(await shopApi.POST('/api/v1/condition-cases/match', { body }));
