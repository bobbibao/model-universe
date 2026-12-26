import { Command } from '@nestjs/cqrs';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';

/** Steps that change only the request. Those of the customer come first. */
export type BuybackStep =
  | { readonly action: 'add_evidence'; readonly evidenceIds: readonly number[]; readonly note?: string | undefined }
  | { readonly action: 'send_item'; readonly inboundReference: string }
  | { readonly action: 'request_review'; readonly reason: string }
  | { readonly action: 'accept' }
  | { readonly action: 'reject'; readonly reason: string }
  | { readonly action: 'cancel'; readonly reason: string }
  | { readonly action: 'accept_return' }
  | { readonly action: 'request_evidence'; readonly evidenceRequest: string }
  | { readonly action: 'preliminary_offer'; readonly amountVnd: number | null; readonly details: string }
  | { readonly action: 'received'; readonly inspection: string }
  | { readonly action: 'return_offer'; readonly details: string }
  | { readonly action: 'return_dispatched'; readonly tracking: string }
  | { readonly action: 'approve_trade_refund' };

/** One step of the customer or of staff. */
export class TakeBuybackStepCommand extends Command<void> {
  constructor(
    readonly change: IRequestChange,
    readonly step: BuybackStep,
  ) {
    super();
  }
}
