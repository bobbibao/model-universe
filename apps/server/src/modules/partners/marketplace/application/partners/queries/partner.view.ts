import { omit } from '#common/domain/omit.js';
import type { IPartnerProps, Partner } from '../../../domain/partners/partner.entity.js';
import type { IEvidenceFile } from '../../shared/ports/evidence.store.interface.js';
import type { IPartnerEvent } from '../ports/partner.repository.interface.js';
import type { ICustomerContact } from '../../../../../customers/identity/index.js';

type VisibleProps = Omit<IPartnerProps, 'requestKey' | 'requestDigest' | 'evidenceIds'>;

/** Everything about one seller, for themselves and for admins only. */
export interface IPartnerView extends VisibleProps {
  readonly events: readonly IPartnerEvent[];
  /** The identity documents of the current revision. */
  readonly evidence: readonly IEvidenceFile[];
  /** The proof of the payout account that waits for a decision. */
  readonly bankEvidence: readonly IEvidenceFile[];
  /** For admins: the customer account behind the application. */
  readonly account?: ICustomerContact | null;
}

/** One row of the queue: never the private application. */
export type IPartnerSummary = Omit<VisibleProps, 'application' | 'pendingBankChange'> & {
  readonly displayName: string;
  readonly isBankChangePending: boolean;
};

export const visibleProps = ({ props }: Partner): VisibleProps =>
  omit(props, 'requestKey', 'requestDigest', 'evidenceIds');

export const toPartnerSummary = (partner: Partner): IPartnerSummary => {
  const { application, pendingBankChange, ...summary } = visibleProps(partner);
  return { ...summary, displayName: application.displayName, isBankChangePending: pendingBankChange !== null };
};
