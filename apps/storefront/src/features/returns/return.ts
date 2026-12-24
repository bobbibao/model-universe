import type { AnswerOf } from '@/lib/api-answer';

export type OrderReturns = AnswerOf<'/api/v1/returns/orders/{orderId}'>;
export type ReturnSummary = OrderReturns['returns'][number];
export type ReturnCase = AnswerOf<'/api/v1/returns/{returnId}'>;
export type ReturnReason = ReturnSummary['lines'][number]['reason'];

export const RETURN_REASONS = [
  'defective',
  'not_as_described',
  'changed_mind',
  'other',
  'wrong_item',
  'missing_accessories',
  'undisclosed_defect',
  'shipping_damage',
] as const satisfies readonly ReturnReason[];

export const MAX_EVIDENCE = 12;
export const EVIDENCE_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

/** `null` for a file the shop does not take. */
export const evidenceTypeOf = ({ type }: File): EvidenceType | null =>
  EVIDENCE_TYPES.find((taken) => taken === type) ?? null;

export const isVideo = (mimeType: string): boolean => mimeType.startsWith('video/');

/** One word for where a case is: until the shop makes an offer, how far its check got says more. */
export const caseStateOf = ({ status, resolutionStatus }: ReturnSummary) =>
  resolutionStatus === null || resolutionStatus === 'pending'
    ? ({ kind: 'status', value: status } as const)
    : ({ kind: 'resolution', value: resolutionStatus } as const);
