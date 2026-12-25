'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import type { Pawn } from '../utils/trade-in';
import { type DisposalStatement, FileLink, PayoutAccount, SignedCopies } from './pawn-statement';

const AcceptedStatement = ({ statement }: { readonly statement: DisposalStatement }) => {
  const t = useTranslations('pawnDisposal');
  const { money } = useShopFormat();
  const { agreementText, costs, netProceedsVnd, orderId, payoutAccount, signatureEvidenceIds } = statement;
  return (
    <details>
      <summary className="cursor-pointer underline">{t('viewStatement')}</summary>
      <p className="whitespace-pre-line">{agreementText}</p>
      <p>{t('saleOption', { id: orderId, amount: money(netProceedsVnd) })}</p>
      {costs.map(({ evidenceId, description, amountVnd }) => (
        <p key={evidenceId}>
          {description} · {money(amountVnd)} · <FileLink fileId={evidenceId}>{t('viewEvidence')}</FileLink>
        </p>
      ))}
      <SignedCopies ids={signatureEvidenceIds} />
      <PayoutAccount account={payoutAccount} className="break-words" />
    </details>
  );
};

/** Every movement of money after the sale of a unit. */
export const PawnLedger = ({ entries }: Pick<NonNullable<Pawn['disposal']>, 'entries'>) => {
  const t = useTranslations('pawnDisposal');
  const { money } = useShopFormat();
  const { dateTime } = useShownTime();
  return entries.length === 0 ? null : (
    <div>
      <h4 className="font-bold">{t('ledger')}</h4>
      <ol className="mt-3 space-y-3">
        {entries.map(({ id, kind, amountVnd, createdAt, externalReference, statement }) => (
          <li className="mu-note break-words" key={id}>
            {t(`entry.${kind}`)} · {money(amountVnd)} · {dateTime(createdAt)}
            {externalReference ? <p>{externalReference}</p> : null}
            {statement && <AcceptedStatement statement={statement} />}
          </li>
        ))}
      </ol>
    </div>
  );
};
