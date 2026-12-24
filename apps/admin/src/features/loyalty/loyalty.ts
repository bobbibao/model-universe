import type { operations } from '@mu/api-client';

type JsonOf<TName extends keyof operations> = operations[TName] extends {
  responses: { 200: { content: { 'application/json': infer TBody } } };
}
  ? TBody
  : never;

export type LoyaltyQueue = JsonOf<'AdminLoyaltyController_queue_v1'>;
export type Claim = JsonOf<'AdminClaimsController_get_v1'>;

export const claimPath = (id: number): string => `/loyalty/claims/${id}`;

/** The number of a purchase or handover, as the server takes it. */
const REFERENCE = /^[A-Za-z0-9:_.-]{8,128}$/;
export const REFERENCE_MAX = 128;
export const REASON_MAX = 1000;

export const referenceError = (reference: string): string | undefined =>
  REFERENCE.test(reference.trim()) ? undefined : 'Mã cần 8 đến 128 chữ, số hoặc các dấu : _ . -';
export const reasonError = (reason: string): string | undefined => (reason.trim() ? undefined : 'Ghi lý do.');
