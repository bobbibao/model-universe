'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import type { Buyback } from '../utils/trade-in';

const Line = ({ label, children }: { readonly label: string; readonly children: ReactNode }) => (
  <div className="grid gap-1 p-3 text-sm sm:grid-cols-[160px_1fr]">
    <span className="text-slate-500 dark:text-slate-400">{label}</span>
    {children}
  </div>
);

const Amount = ({ amountVnd }: { readonly amountVnd: number }) => {
  const { money } = useShopFormat();
  return (
    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">{money(amountVnd)}</span>
  );
};

const useDifferenceText = ({ tradeQuote, preliminaryOffer }: Buyback): string => {
  const t = useTranslations('buybackTrade');
  const { money } = useShopFormat();
  const differenceVnd = tradeQuote?.differenceVnd ?? null;
  if (differenceVnd !== null) {
    if (differenceVnd === 0) return t('even');
    return t(differenceVnd > 0 ? 'customerPaysYou' : 'shopPaysYou', { amount: money(Math.abs(differenceVnd)) });
  }
  if (!tradeQuote || !preliminaryOffer) return t('incomplete');
  // Before the final price: what the trade should cost, from the first price.
  const estimateVnd = tradeQuote.itemPriceVnd - preliminaryOffer.amountVnd;
  if (estimateVnd === 0) return t('estimateEven');
  return t(estimateVnd > 0 ? 'estimateYouPay' : 'estimateShopPays', { amount: money(Math.abs(estimateVnd)) });
};

/** The product of the shop, what the unit is worth for it, and who pays the difference. */
const TradeQuote = ({ request }: { readonly request: Buyback }) => {
  const t = useTranslations('buybackTrade');
  const { money } = useShopFormat();
  const difference = useDifferenceText(request);
  const { tradeQuote: quote, tradeProduct: product, differenceTransfer: transfer } = request;
  if (!quote) return null;
  const isOwedByShop = (quote.differenceVnd ?? 0) < 0 && quote.status === 'ready';

  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <h3 className="font-bold">{t('title', { revision: quote.revision })}</h3>
      <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
        <dt>{t('item')}</dt>
        <dd>{product ? `${product.name} (${product.sku})` : `#${String(quote.productId)}`}</dd>
        <dt>{t('itemPrice')}</dt>
        <dd>{money(quote.itemPriceVnd)}</dd>
        <dt>{t('buyback')}</dt>
        <dd>{quote.buybackVnd === null ? t('pending') : money(quote.buybackVnd)}</dd>
        <dt className="font-bold">{t('difference')}</dt>
        <dd className="font-bold">{difference}</dd>
      </dl>
      <p className="mu-note mt-2">{t(`customerStatus.${quote.status}`)}</p>
      {isOwedByShop && (
        <p className="mu-note">{t(quote.refundApprovedByUserId === null ? 'refundPending' : 'refundApproved')}</p>
      )}
      <p className="mu-note">{t('noPoints')}</p>
      {transfer && (
        <div className="mt-3 rounded-lg border border-cyan-200 bg-white p-3 text-sm dark:border-cyan-900 dark:bg-boxdark">
          <p className="font-semibold">{t('transferTitle', { amount: money(transfer.amountVnd) })}</p>
          <p>
            {t('transferMemo')}: <b>{transfer.memo}</b>
          </p>
          {transfer.account ? (
            <p>
              {transfer.account.bankName} · {transfer.account.accountNumber} · {transfer.account.accountHolder}
            </p>
          ) : (
            <p className="mu-note">{t('transferAccountPending')}</p>
          )}
          <p className="mu-note">{t('transferNote')}</p>
        </div>
      )}
    </div>
  );
};

/** The prices the shop offered, the payment and the terms of a return, as one list. */
export const BuybackOffers = ({ request }: { readonly request: Buyback }) => {
  const t = useTranslations('buyback');
  const { dateTime } = useShownTime();
  const { payout, returnTerms, tradeQuote } = request;
  const offers = (['preliminaryOffer', 'finalOffer'] as const).flatMap((key) => {
    const offer = request[key];
    return offer ? [{ key, offer }] : [];
  });

  if (offers.length === 0 && !payout && !returnTerms && !tradeQuote) return null;
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('offers')}</h3>
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/90 dark:divide-strokedark dark:border-strokedark">
        {offers.map(({ key, offer }) => (
          <Line key={key} label={t(key)}>
            <div>
              <Amount amountVnd={offer.amountVnd} />
              {offer.details && (
                <p className="mt-0.5 whitespace-pre-line text-xs text-slate-600 dark:text-slate-300">{offer.details}</p>
              )}
              <p className="mt-0.5 text-xs text-slate-400">
                {t(key === 'preliminaryOffer' ? 'preliminaryNote' : 'finalNote')}
              </p>
            </div>
          </Line>
        ))}
        {payout && (
          <Line label={t(payout.direction === 'customer_pays' ? 'paidByYou' : 'paid')}>
            <div>
              <Amount amountVnd={payout.amountVnd} />
              <p className="mt-0.5 break-all font-mono text-xs text-slate-500">
                {payout.externalReference} · {dateTime(payout.createdAt)}
              </p>
            </div>
          </Line>
        )}
        {returnTerms && (
          <Line label={t('returnTerms')}>
            <div className="text-xs text-slate-700 dark:text-slate-300">
              <p className="whitespace-pre-line">{returnTerms.details}</p>
              <p className="mt-0.5 font-semibold">{t(returnTerms.accepted ? 'returnAccepted' : 'returnPending')}</p>
              {returnTerms.tracking && (
                <p className="mt-0.5 font-mono text-slate-500">{t('list.tracking', { ref: returnTerms.tracking })}</p>
              )}
            </div>
          </Line>
        )}
      </div>
      <TradeQuote request={request} />
    </section>
  );
};
