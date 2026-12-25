'use client';

import { useTranslations } from 'next-intl';
import { evidencePath } from '@/features/requests/utils/evidence';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Pawn } from '../utils/trade-in';

export type DisposalStatement = NonNullable<Pawn['disposalStatement']>;

interface IFileLinkProps {
  readonly fileId: number;
  readonly className?: string;
  readonly children: string;
}

export const FileLink = ({ fileId, className = 'underline', children }: IFileLinkProps) => (
  <a className={className} target="_blank" rel="noreferrer" href={evidencePath(fileId)}>
    {children}
  </a>
);

const ALLOCATED = ['principalAppliedVnd', 'interestAppliedVnd', 'remainingVnd', 'surplusVnd'] as const;

export const SignedCopies = ({ ids }: { readonly ids: DisposalStatement['signatureEvidenceIds'] }) => {
  const t = useTranslations('pawnDisposal');
  return ids.map((id) => (
    <FileLink key={id} fileId={id} className="block underline">
      {t('signedAmendment')}
    </FileLink>
  ));
};

export const PayoutAccount = ({
  account,
  className,
}: {
  readonly account: DisposalStatement['payoutAccount'];
  readonly className: string;
}) =>
  account ? (
    <p className={className}>
      {account.bankName} · {account.accountNumber} · {account.holderName}
    </p>
  ) : null;

/** What the statement says about its own money: the rows both sides sign. */
export const StatementAmounts = ({ statement }: { readonly statement: DisposalStatement }) => {
  const t = useTranslations('pawnDisposal');
  const { money } = useShopFormat();
  return (
    <>
      {statement.costs.map(({ evidenceId, description, amountVnd }) => (
        <div key={evidenceId}>
          <p>
            {description} · {money(amountVnd)}
          </p>
          <FileLink fileId={evidenceId}>{t('viewEvidence')}</FileLink>
        </div>
      ))}
      <dl className="grid gap-3 sm:grid-cols-2">
        {ALLOCATED.map((key) => (
          <div key={key}>
            <dt className="mu-note">{t(key)}</dt>
            <dd>{money(statement[key])}</dd>
          </div>
        ))}
      </dl>
    </>
  );
};
