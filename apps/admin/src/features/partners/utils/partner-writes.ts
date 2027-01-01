import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type BodyOf<TName extends keyof operations> = operations[TName] extends {
  requestBody: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;

export type PartnerDecisionBody = BodyOf<'AdminPartnerController_decide_v1'>;
export type ListingModerationBody = BodyOf<'AdminPartnerListingController_moderate_v1'>;
export type GuaranteeTransferBody = BodyOf<'AdminPartnerListingController_recordTransfer_v1'>;
type RequestKey = Readonly<{ 'idempotency-key': string }>;

export const decidePartner = async (partnerId: number, body: PartnerDecisionBody) =>
  bodyOf(await shopApi.POST('/api/v1/admin/partners/{partnerId}/actions', { params: { path: { partnerId } }, body }));

export const moderateListing = async (listingId: number, body: ListingModerationBody) =>
  bodyOf(
    await shopApi.POST('/api/v1/admin/partner-listings/{listingId}/actions', { params: { path: { listingId } }, body }),
  );

export const recordGuaranteeTransfer = async (listingId: number, body: GuaranteeTransferBody, headers: RequestKey) =>
  bodyOf(
    await shopApi.POST('/api/v1/admin/partner-listings/{listingId}/guarantee', {
      params: { path: { listingId }, header: headers },
      body,
    }),
  );
