'use client';

import { Button, Checkbox } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { AmountList } from '@/features/checkout/components/amount-list';
import { SectionCard } from '@/features/checkout/components/section-card';
import { TransferDetails } from '@/features/payment/components/transfer-details';
import { ConfirmActionIsland } from '@/features/requests/islands/confirm-action.island';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { type Guarantee, type Guarantees, isOpenGuarantee, type Listing } from '../listing';
import { maskedAccount } from '../partner';

const useRounding = (): ((settings: Readonly<Record<string, unknown>>) => string | null) => {
  const t = useTranslations('partnerGuarantee');
  return ({ guaranteeRounding: rounding }) =>
    typeof rounding === 'string' && t.has(`rounding.${rounding}`) ? t(`rounding.${rounding}`) : null;
};

interface ITermsProps {
  readonly quote: NonNullable<Guarantees['quote']>;
  readonly onAccept: () => Promise<void>;
}

/** The money the shop keeps aside for these goods, before the seller agrees to it. */
const Terms = ({ quote, onAccept }: ITermsProps) => {
  const t = useTranslations('partnerGuarantee');
  const { money } = useShopFormat();
  const roundingOf = useRounding();
  const { isSending, problem, send } = useSending();
  const [isAgreed, setIsAgreed] = useState(false);
  const rounding = roundingOf(quote.settings);

  return (
    <div className="space-y-4">
      <AmountList
        rows={[
          { key: 'value', label: t('value'), value: money(quote.productValueVnd) },
          { key: 'required', label: t('required'), value: money(quote.requiredVnd), tone: 'total' },
        ]}
      />
      <p className="text-muted">
        {t('policyVersion', { version: quote.policyVersion })}
        {rounding === null ? null : ` · ${rounding}`}
      </p>
      <p>{t('refundTerms')}</p>
      <Checkbox
        checked={isAgreed}
        onCheckedChange={(checked) => {
          setIsAgreed(checked === true);
        }}
        label={t('consent')}
      />
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <Button type="button" isLoading={isSending} disabled={!isAgreed} onClick={() => void send(onAccept)}>
        {t('accept')}
      </Button>
    </div>
  );
};

interface IRecordProps {
  readonly guarantee: Guarantee;
  readonly transfer: Guarantees['transfer'];
  readonly onCancel: () => Promise<void>;
}

const GuaranteeRecord = ({ guarantee, transfer, onCancel }: IRecordProps) => {
  const t = useTranslations('partnerGuarantee');
  const { money, time } = useShopFormat();
  const { id, listingVersion, terms, heldVnd, isCancelled, transfers } = guarantee;

  return (
    <li className="space-y-3 border-t border-ivory-line pt-4 first:border-t-0 first:pt-0">
      <h3 className="font-semibold text-navy-950">{t('record', { id, version: listingVersion })}</h3>
      <AmountList
        rows={[
          { key: 'required', label: t('required'), value: money(terms.requiredVnd) },
          { key: 'held', label: t('held'), value: money(heldVnd), tone: 'total' },
        ]}
      />
      <p className="wrap-anywhere text-muted">
        {t('bank')}: {terms.bank.bankName} · {maskedAccount(terms.bank.bankAccount)} · {terms.bank.accountHolder}
      </p>
      {isCancelled ? <p>{t('cancelled')}</p> : null}
      {transfer?.guaranteeId === id ? (
        <div className="space-y-2">
          <p className="font-semibold">{t('awaitingTransfer')}</p>
          <TransferDetails transfer={transfer} />
        </div>
      ) : null}
      {transfers.length > 0 ? (
        <ul className="space-y-1">
          {transfers.map(({ id: transferId, kind, amountVnd, externalReference, createdAt }) => (
            <li key={transferId} className="wrap-anywhere">
              <span className="font-semibold">
                {t(kind)} · {money(amountVnd)}
              </span>{' '}
              · {time(createdAt)} · {externalReference}
            </li>
          ))}
        </ul>
      ) : null}
      {!isCancelled && transfers.length === 0 ? (
        <ConfirmActionIsland
          label={t('cancel')}
          title={t('cancelTitle')}
          description={t('cancelNote')}
          isDanger
          onSend={onCancel}
        />
      ) : null}
    </li>
  );
};

export interface IListingGuaranteeIslandProps {
  readonly listing: Listing;
  readonly guarantees: Guarantees;
  readonly onAccept: (quote: NonNullable<Guarantees['quote']>) => Promise<void>;
  readonly onCancel: (guaranteeId: number) => Promise<void>;
}

/** The guarantee a seller leaves with the shop for one listing. Staff confirm the money at the bank. */
export const ListingGuaranteeIsland = ({ listing, guarantees, onAccept, onCancel }: IListingGuaranteeIslandProps) => {
  const t = useTranslations('partnerGuarantee');
  const { quote, isPolicyRequired, guarantees: records, transfer } = guarantees;
  const isOffered = quote !== null && listing.status === 'approved' && !records.some(isOpenGuarantee);

  return (
    <SectionCard title={t('title')}>
      <div className="space-y-5 text-sm leading-6 text-ink">
        <p className="text-muted">{t('intro')}</p>
        {isPolicyRequired ? <Notice tone="success">{t('policyPending')}</Notice> : null}
        {isOffered ? <Terms key={quote.policyVersion} quote={quote} onAccept={() => onAccept(quote)} /> : null}
        {records.length === 0 && quote === null && !isPolicyRequired ? <p>{t('empty')}</p> : null}
        {records.length > 0 ? (
          <ul className="space-y-4">
            {records.map((guarantee) => (
              <GuaranteeRecord
                key={guarantee.id}
                guarantee={guarantee}
                transfer={transfer}
                onCancel={() => onCancel(guarantee.id)}
              />
            ))}
          </ul>
        ) : null}
      </div>
    </SectionCard>
  );
};
