import type { IPartnerProps, Partner } from '../../domain/partner.entity.js';
import type { IEvidenceFile } from '../ports/evidence.store.interface.js';
import type { IPartnerEvent } from '../ports/partner.repository.interface.js';
import type { ICustomerContact } from '../ports/shop-records.interface.js';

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

export const visibleProps = ({ props }: Partner): VisibleProps => {
  const { requestKey: _key, requestDigest: _digest, evidenceIds: _ids, ...visible } = props;
  return visible;
};

export const toPartnerSummary = (partner: Partner): IPartnerSummary => {
  const { application, pendingBankChange, ...summary } = visibleProps(partner);
  return { ...summary, displayName: application.displayName, isBankChangePending: pendingBankChange !== null };
};
