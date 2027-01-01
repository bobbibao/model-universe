import type { operations } from '@mu/api-client';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

export type CostProposal =
  operations['PricingController_proposeCosts_v1']['requestBody']['content']['application/json'];

const PRICING = '/api/v1/admin/pricing';

export const approveSellingPrice = async (productId: number): Promise<void> => {
  const path = `${PRICING}/products/{productId}/selling-price/approval` as const;
  assertDone(await shopApi.POST(path, { params: { path: { productId } } }));
};

export const proposeCosts = async (
  productId: number,
  body: CostProposal,
  header: { readonly 'idempotency-key': string },
): Promise<void> => {
  const path = `${PRICING}/products/{productId}/costs` as const;
  bodyOf(await shopApi.POST(path, { params: { path: { productId }, header }, body }));
};

export const approveCosts = async (costProfileId: number): Promise<void> => {
  bodyOf(await shopApi.POST(`${PRICING}/costs/{costProfileId}/approval`, { params: { path: { costProfileId } } }));
};

export const withdrawCosts = async (costProfileId: number): Promise<void> => {
  bodyOf(await shopApi.POST(`${PRICING}/costs/{costProfileId}/withdrawal`, { params: { path: { costProfileId } } }));
};
