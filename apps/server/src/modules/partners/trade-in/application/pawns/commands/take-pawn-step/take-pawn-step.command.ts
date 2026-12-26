import { Command } from '@nestjs/cqrs';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';

interface IProvenStep {
  /** What was checked, and the paper it is written in. */
  readonly reference: string;
  /** Scans of the proof. */
  readonly evidenceIds: readonly number[];
}

interface IPawnQuoteInput {
  readonly appraisalVnd: number;
  readonly principalVnd: number;
  readonly termDays: number;
  readonly contractText: string;
  readonly disposalAfterGrace: boolean;
}

/** Steps that move no money. Those of the customer come first. */
export type PawnStep =
  | { readonly action: 'accept'; readonly isDisposalAccepted: boolean }
  | { readonly action: 'attach_contract'; readonly evidenceIds: readonly number[] }
  | { readonly action: 'request_extension'; readonly proposedDueAt: Date; readonly reason: string }
  | { readonly action: 'raise_dispute' | 'mark_dispute'; readonly reason: string }
  | { readonly action: 'cancel'; readonly reason: string }
  | { readonly action: 'condition_evidence_added'; readonly evidenceIds: readonly number[] }
  | (IPawnQuoteInput & { readonly action: 'quote' })
  | { readonly action: 'confirm_contract'; readonly contractReference: string }
  | { readonly action: 'receive_asset'; readonly custodyReference: string; readonly inspection: string }
  | { readonly action: 'extension_decision'; readonly isAccepted: boolean; readonly reason: string }
  | { readonly action: 'handback'; readonly reason: string }
  | (IProvenStep & { readonly action: 'verify_documents' | 'resolve_dispute' | 'title_transfer' })
  | (IProvenStep & { readonly action: 'record_notice'; readonly servedAt: Date; readonly eligibleAt: Date })
  | { readonly action: 'compliance_disposal' | 'finance_disposal'; readonly reference: string }
  | { readonly action: 'dispose'; readonly reason: string; readonly disposalReference: string };

/** One step of the customer or of staff. */
export class TakePawnStepCommand extends Command<void> {
  constructor(
    readonly change: IRequestChange,
    readonly step: PawnStep,
  ) {
    super();
  }
}
