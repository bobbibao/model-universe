import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type BodyOf<TName extends keyof operations> = operations[TName] extends {
  requestBody: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;
export type Review = BodyOf<'AdminReturnController_review_v1'>;
export type Offer = BodyOf<'AdminReturnController_offer_v1'>;
export type NewComplaint = BodyOf<'AdminReturnController_open_v1'>;
export type Fulfillment = BodyOf<'AdminReturnController_fulfill_v1'>;

const at = (returnId: number) => ({ path: { returnId } });

/** Answers with the id of the complaint. */
export const openComplaint = async (body: NewComplaint): Promise<number> =>
  bodyOf(await shopApi.POST('/api/v1/admin/returns', { body })).id;

export const confirmComplaint = async (returnId: number): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/returns/{returnId}/confirmation', { params: at(returnId) }));
};

export const askForEvidence = async (returnId: number, note: string): Promise<void> => {
  const path = '/api/v1/admin/returns/{returnId}/evidence-request';
  bodyOf(await shopApi.POST(path, { params: at(returnId), body: { note } }));
};

export const reviewReturn = async (returnId: number, body: Review): Promise<void> => {
  bodyOf(await shopApi.PUT('/api/v1/admin/returns/{returnId}/intake', { params: at(returnId), body }));
};

export const restockLine = async (returnId: number, lineId: number): Promise<void> => {
  const path = '/api/v1/admin/returns/{returnId}/items/{lineId}/restock';
  bodyOf(await shopApi.PUT(path, { params: { path: { returnId, lineId } } }));
};

export const offerSupport = async (returnId: number, body: Offer): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/returns/{returnId}/resolution', { params: at(returnId), body }));
};

export const fulfillOffer = async (returnId: number, body: Fulfillment): Promise<void> => {
  const path = '/api/v1/admin/returns/{returnId}/resolution/fulfill';
  bodyOf(await shopApi.POST(path, { params: at(returnId), body }));
};
