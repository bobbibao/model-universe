import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useRequest } from '@/features/requests/hooks/use-request';
import { useShopFormat } from '@/hooks/use-shop-format';
import { useShownTime } from '@/hooks/use-shown-time';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { type Guarantee, type Guarantees, type GuaranteeStep, isOpenGuarantee, type Listing } from '../utils/listing';
import { maskedAccount } from '../utils/partner';

type Quote = NonNullable<Guarantees['quote']>;

const useRoundingText = () => {
  const t = useTranslations('partnerGuarantee');
  return ({ guaranteeRounding: rounding }: Quote['settings']): string =>
    typeof rounding === 'string' && t.has(`rounding.${rounding}`) ? t(`rounding.${rounding}`) : '';
};

interface IOfferProps {
  readonly quote: Quote;
  readonly isBusy: boolean;
  readonly onAccept: () => void;
}

/** The money the shop keeps aside for these goods, before the seller agrees to it. */
const Offer = ({ quote, isBusy, onAccept }: IOfferProps) => {
  const t = useTranslations('partnerGuarantee');
  const { money } = useShopFormat();
  const roundingText = useRoundingText();
  const { productValueVnd, requiredVnd, policyVersion, settings } = quote;
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    onAccept();
  };
  return (
    <form className="space-y-4" onSubmit={submit}>
      <dl className="mu-note space-y-2">
        <div>
          <dt>{t('value')}</dt>
          <dd className="font-semibold">{money(productValueVnd)}</dd>
        </div>
        <div>
          <dt>{t('required')}</dt>
          <dd className="font-semibold">{money(requiredVnd)}</dd>
        </div>
        <div>
          <dt>{t('policyVersion', { version: policyVersion })}</dt>
          <dd>{roundingText(settings)}</dd>
        </div>
      </dl>
      <p className="mu-note">{t('refundTerms')}</p>
      <label className="flex gap-3">
        <input type="checkbox" name="termsAccepted" required />
        {t('consent')}
      </label>
      <button type="submit" className="mu-button" disabled={isBusy}>
        {t('accept')}
      </button>
    </form>
  );
};

const Transfer = ({ transfer }: { readonly transfer: NonNullable<Guarantees['transfer']> }) => {
  const t = useTranslations('partnerGuarantee');
  const { money } = useShopFormat();
  const { amountVnd, memo, account } = transfer;
  return (
    <div className="space-y-1 rounded border border-store-muted/30 p-3">
      <p className="font-semibold">{t('awaitingTransfer')}</p>
      <p className="mu-note">
        {t('transferAmount')}: <strong>{money(amountVnd)}</strong> · {t('transferMemo')}: <strong>{memo}</strong>
      </p>
      <p className="mu-note">
        {account ? `${account.bankName} · ${account.accountNumber} · ${account.accountHolder}` : t('accountPending')}
      </p>
    </div>
  );
};

interface IRecordProps {
  readonly guarantee: Guarantee;
  readonly transfer: Guarantees['transfer'];
  readonly isBusy: boolean;
  readonly onCancel: () => void;
}

const GuaranteeRecord = ({ guarantee, transfer, isBusy, onCancel }: IRecordProps) => {
  const t = useTranslations('partnerGuarantee');
  const { money } = useShopFormat();
  const { dateTime } = useShownTime();
  const roundingText = useRoundingText();
  const { id, listingVersion, terms, heldVnd, isCancelled, transfers } = guarantee;
  const { bank, policyVersion, requiredVnd, settings } = terms;
  return (
    <section className="space-y-3 border-t border-store-muted/20 pt-4">
      <h3 className="font-semibold">{t('record', { id, version: listingVersion })}</h3>
      <p className="mu-note">
        {t('required')}: {money(requiredVnd)} · {t('held')}: <strong>{money(heldVnd)}</strong>
      </p>
      <p className="mu-note">
        {t('policyVersion', { version: policyVersion })} · {roundingText(settings)}
      </p>
      <p className="mu-note break-words">
        {t('bank')}: {bank.bankName} · {maskedAccount(bank.bankAccount)} · {bank.accountHolder}
      </p>
      {isCancelled && <p role="status">{t('cancelled')}</p>}
      {transfer?.guaranteeId === id && <Transfer transfer={transfer} />}
      {!isCancelled && transfers.length === 0 && (
        <button type="button" className="mu-button-secondary" disabled={isBusy} onClick={onCancel}>
          {t('cancel')}
        </button>
      )}
      {transfers.map((payment) => (
        <div key={payment.id} className="mu-note border-l border-store-muted/30 pl-3">
          <strong>
            {t(payment.kind)} · {money(payment.amountVnd)}
          </strong>
          <p>{dateTime(payment.createdAt)}</p>
          <p className="break-all">{payment.externalReference}</p>
          <p>{payment.reason}</p>
        </div>
      ))}
    </section>
  );
};

export interface IListingGuaranteeProps {
  readonly listing: Listing;
  /** The goods cannot change while the shop holds money for them, or waits for it. */
  readonly onLock: (isLocked: boolean) => void;
}

/** The guarantee a seller leaves with the shop for one listing. Staff confirm the money at the bank. */
export const ListingGuarantee = ({ listing, onLock }: IListingGuaranteeProps) => {
  const t = useTranslations('partnerGuarantee');
  const tCommon = useTranslations('common');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [isBusy, setIsBusy] = useState(false);
  const { id: listingId, version: expectedVersion } = listing;
  const ask = useCallback(
    () =>
      answerOf(
        visitorApi().GET('/api/v1/partners/listings/{listingId}/guarantee', { params: { path: { listingId } } }),
      ),
    [listingId],
  );
  const { request: detail, error, reload, step } = useRequest(ask);

  const isHeld = detail?.guarantees.some(isOpenGuarantee) ?? true;
  useEffect(() => {
    onLock(isHeld);
  }, [isHeld, onLock]);

  const send = async (body: GuaranteeStep): Promise<void> => {
    setIsBusy(true);
    try {
      const params = { path: { listingId } };
      await step(() =>
        answerOf(visitorApi().POST('/api/v1/partners/listings/{listingId}/guarantee', { params, body })),
      );
      notify({ tone: 'success', title: t(body.action === 'accept' ? 'accepted' : 'withdrawn') });
    } catch (failure) {
      notify({ tone: 'danger', title: problemText(failure) });
    } finally {
      setIsBusy(false);
    }
  };
  const recordsOf = ({ quote, isPolicyRequired, guarantees, transfer }: Guarantees) => (
    <>
      {isPolicyRequired && (
        <p role="status" className="mu-note">
          {t('policyPending')}
        </p>
      )}
      {!isHeld && quote && listing.status === 'approved' ? (
        <Offer
          quote={quote}
          isBusy={isBusy}
          onAccept={() => {
            const { policyVersion, requiredVnd } = quote;
            void send({ action: 'accept', expectedVersion, policyVersion, requiredVnd, termsAccepted: true });
          }}
        />
      ) : null}
      {guarantees.length === 0 && !quote && !isPolicyRequired ? <p className="mu-note">{t('empty')}</p> : null}
      {guarantees.map((guarantee) => (
        <GuaranteeRecord
          key={guarantee.id}
          guarantee={guarantee}
          transfer={transfer}
          isBusy={isBusy}
          onCancel={() => void send({ action: 'cancel', guaranteeId: guarantee.id })}
        />
      ))}
    </>
  );

  return (
    <article className="mu-panel space-y-5 p-6" aria-label={t('title')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="mu-heading text-2xl">{t('title')}</h2>
        <button type="button" className="mu-button-secondary" disabled={isBusy} onClick={() => void reload()}>
          {tCommon('refresh')}
        </button>
      </div>
      <p className="mu-note">{t('intro')}</p>
      {error === undefined ? null : (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
        >
          <p>{problemText(error)}</p>
          <button type="button" className="mu-button-secondary" onClick={() => void reload()}>
            {tCommon('retry')}
          </button>
        </div>
      )}
      {error === undefined && !detail ? <p role="status">{tCommon('loading')}</p> : null}
      {error === undefined && detail ? recordsOf(detail) : null}
    </article>
  );
};
