import { omit } from '#common/domain/omit.js';
import type { IExtensionRequest, IPawnBalance, IPawnProps, Pawn } from '../../../domain/pawns/pawn.entity.js';
import { pawnCode } from '../../../domain/pawns/pawn.entity.js';
import type { IRefundView } from '../../../../../sales/refunds/index.js';
import type { IEvidenceFile } from '../../shared/ports/evidence.store.interface.js';
import type { IRecordedPawnPayment } from '../ports/pawn.repository.interface.js';
import type { IRequestEvent } from '../../shared/ports/request-event.interface.js';
import type { ICustomerContact } from '../../../../../customers/identity/index.js';
import type { IDisposalSummary } from '../services/disposal.reader.js';
import type { ITransferInstruction } from '../../shared/queries/request.view.js';

export interface IPawnSummary extends Omit<IPawnProps, 'requestKey' | 'requestDigest'> {
  readonly code: string;
  /** Running and past its due date. */
  readonly isOverdue: boolean;
}

/** What the loan costs over the whole term, before anything is signed. */
interface IPawnSimulation {
  readonly rateDailyBasisPoints: number;
  readonly principalVnd: number;
  readonly days: number;
  readonly interestVnd: number;
  readonly owedVnd: number;
}

export interface IPawnView extends Omit<IPawnSummary, 'extensionRequest'> {
  readonly events: readonly IRequestEvent[];
  readonly evidence: readonly IEvidenceFile[];
  readonly payments: readonly IRecordedPawnPayment[];
  readonly balance: IPawnBalance;
  readonly simulation: IPawnSimulation | null;
  /** The extension that waits, with the prepayment staff verified for it. */
  readonly extensionRequest: (IExtensionRequest & { readonly creditReceivedVnd: number }) | null;
  /** Set while something is owed. */
  readonly redeemTransfer: ITransferInstruction | null;
  readonly disposal: (IDisposalSummary & { readonly evidence: readonly IEvidenceFile[] }) | null;
  /** Requests to give prepaid interest back. */
  readonly refunds: readonly Pick<IRefundView, 'id' | 'status' | 'amountVnd' | 'createdAt'>[];
  /** For admins: whom to call. */
  readonly customer?: ICustomerContact | null;
}

export const toPawnSummary = (pawn: Pawn, now: Date): IPawnSummary => {
  const { props, isRunning } = pawn;
  return {
    ...omit(props, 'requestKey', 'requestDigest'),
    code: pawnCode(props.id),
    isOverdue: isRunning && props.dueAt !== null && props.dueAt < now,
  };
};
