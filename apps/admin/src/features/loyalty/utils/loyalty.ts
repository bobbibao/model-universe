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

export const CLAIM_LABELS = {
  submitted: 'Chờ xác minh',
  checking: 'Đang kiểm tra',
  needs_evidence: 'Cần bổ sung bằng chứng',
  approved: 'Đã duyệt',
  rejected: 'Đã từ chối',
  cancelled: 'Đã hủy',
} as const;

export const recordedOrdersOf = (item: LoyaltyQueue['claims'][number], orders: readonly number[]) =>
  orders.filter((id) =>
    [item.transactionReference, item.orderCode, item.transferCode, item.trackingCode].some(
      (code) => Number(code?.replace(/^(MU|ORDER:|#)/i, '')) === id,
    ),
  );

export const relatedClaims = ({ claims, repeatedEvidence }: LoyaltyQueue) => {
  const groups = new Map<string, number[]>();
  for (const item of claims) {
    for (const code of [
      item.orderCode,
      item.transferCode,
      item.trackingCode,
      item.transactionReference,
      item.verifiedReference,
    ]) {
      if (!code) continue;
      const ids = groups.get(code) ?? [];
      ids.push(item.id);
      groups.set(code, ids);
    }
  }
  const related = new Map<number, Set<number>>();
  for (const group of [...groups.values(), ...repeatedEvidence]) {
    for (const id of group) {
      const matches = related.get(id) ?? new Set<number>();
      for (const other of group) if (other !== id) matches.add(other);
      related.set(id, matches);
    }
  }
  return related;
};
