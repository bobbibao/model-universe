import type { AnswerOf } from '@/lib/api/api-answer';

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
