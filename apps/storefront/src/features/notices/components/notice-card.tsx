import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/hooks/use-shop-format';
import { useShownTime } from '@/hooks/use-shown-time';
import { type Notice, pathOf, topicOf } from '../utils/notice';

const AMOUNTS = ['amountVnd', 'proposedRefundVnd', 'confirmedPaidVnd', 'remainingVnd', 'codAmountVnd'] as const;
/** What the shop wrote to this customer. */
const WORDS = ['reason', 'request', 'address', 'description'] as const;
const STRONG = 'text-slate-800 dark:text-slate-200';
const QUIET = 'text-slate-500 dark:text-slate-400';

const isFilled = (value: unknown): value is string => typeof value === 'string' && value !== '';

interface IOneNotice {
  readonly notice: Notice;
}

/** Where a refund stands; a transfer that the bank refused is no refused refund. */
const useRefundStatus = ({ kind, details }: Notice): string | null => {
  const tRefund = useTranslations('refundRequest');
  const tCancellation = useTranslations('cancellation');
  if (kind !== 'refund_update') return null;
  if (details.payoutFailed) return tRefund('payoutFailed');
  const key = `refundStatus.${String(details.status)}`;
  return tCancellation.has(key) ? tCancellation(key) : null;
};

/** The codes a customer knows the thing by; a refund of a hold has none, so the hold is named. */
const useCodes = ({ kind, details }: Notice): readonly string[] => {
  const t = useTranslations('customerTools');
  const { orderCode, code, trackingNumber, purpose, targetId } = details;
  const isOfHold = kind === 'refund_update' && purpose === 'hold_refund' && typeof targetId === 'number';
  return [orderCode, code, trackingNumber, isOfHold ? t('holdRef', { id: targetId }) : null].filter(isFilled);
};

const ActionText = ({ notice: { kind, details } }: IOneNotice) => {
  const t = useTranslations('customerTools.inboxUi');
  const { action, productName, listingId } = details;
  const partnerKey = `partnerActions.${String(action)}`;
  const listingKey = `listingActions.${String(action)}`;
  if (kind === 'partner_update' && t.has(partnerKey)) return <p className={STRONG}>{t(partnerKey)}</p>;
  if (kind !== 'partner_listing_update' || !t.has(listingKey)) return null;
  return (
    <p className={STRONG}>
      {t(listingKey, { id: Number(listingId) })}
      {isFilled(productName) && (
        <>
          {' '}
          <strong>{productName}</strong>
        </>
      )}
    </p>
  );
};

const Words = ({ notice: { kind, details }, hasStatus }: IOneNotice & { readonly hasStatus: boolean }) => {
  const t = useTranslations('cancellation');
  const shownOf = (key: (typeof WORDS)[number], words: string): string | null => {
    if (key !== 'reason' || kind !== 'order_cancelled') return words;
    const reasonKey = `reasons.${words}`;
    return t.has(reasonKey) ? t('cancelledReason', { reason: t(reasonKey) }) : null;
  };
  return WORDS.map((key) => {
    const words = details[key];
    // The status says the same in the language of the page.
    if (!isFilled(words) || (key === 'description' && hasStatus)) return null;
    return (
      <p key={key} className={`whitespace-pre-line ${QUIET}`}>
        {shownOf(key, words)}
      </p>
    );
  });
};

const Times = ({ notice: { kind, details } }: IOneNotice) => {
  const t = useTranslations('customerTools.inboxUi');
  const { short } = useShownTime();
  const { expiresAt, dueAt } = details;
  return (
    <>
      {isFilled(expiresAt) && kind === 'voucher_expiring' && (
        <p className="text-slate-500">{t('voucherExpires', { time: short(expiresAt) })}</p>
      )}
      {isFilled(expiresAt) && kind.startsWith('reservation_') && (
        <p className="text-slate-500">{t('heldUntil', { time: short(expiresAt) })}</p>
      )}
      {isFilled(dueAt) && <p className="text-slate-500">{t('payBy', { time: short(dueAt) })}</p>}
    </>
  );
};

const Body = ({ notice }: IOneNotice) => {
  const t = useTranslations('customerTools');
  const tSupport = useTranslations('supportResolution');
  const { money } = useShopFormat();
  const status = useRefundStatus(notice);
  const codes = useCodes(notice);
  const { kind, details } = notice;
  const outcomeKey = `outcomes.${String(details.outcome)}`;
  return (
    <div className="mt-2 space-y-1.5 pl-3.5 text-xs text-slate-600 dark:text-slate-300">
      {kind === 'restock' && (
        <div className={STRONG}>
          <strong>{isFilled(details.productName) ? details.productName : ''}</strong> ·{' '}
          {t('stockObserved', { count: Number(details.observedStock ?? 0) })}
        </div>
      )}
      <ActionText notice={notice} />
      {tSupport.has(outcomeKey) && <p className={STRONG}>{tSupport(outcomeKey)}</p>}
      {codes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400">{t('codeLabel')}</span>
          {codes.map((code) => (
            <span key={code} className="font-mono text-xs font-semibold text-slate-800 dark:text-white">
              {code}
            </span>
          ))}
        </div>
      )}
      {AMOUNTS.map((key) => {
        const amountVnd = details[key];
        if (typeof amountVnd !== 'number') return null;
        return (
          <div key={key} className="font-semibold text-slate-900 dark:text-white">
            {t(`amounts.${key}`, { amount: money(amountVnd) })}
          </div>
        );
      })}
      {status !== null && <p className={QUIET}>{status}</p>}
      <Words notice={notice} hasStatus={status !== null} />
      <Times notice={notice} />
    </div>
  );
};

export interface INoticeCardProps extends IOneNotice {
  readonly headingLevel?: 2 | 3;
  readonly isBusy: boolean;
  readonly onRead: () => void;
}

/** One thing the shop told this customer, and the way to act on it. */
export const NoticeCard = ({ notice, headingLevel = 2, isBusy, onRead }: INoticeCardProps) => {
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  const t = useTranslations('customerTools');
  const { short } = useShownTime();
  const { kind, readAt, createdAt } = notice;
  const isUnread = readAt === null;
  const path = pathOf(notice);
  const kindKey = `kinds.${kind}`;

  return (
    <article
      className={`rounded-xl border p-4 transition-colors ${
        isUnread
          ? 'border-slate-300 bg-slate-50/60 dark:border-slate-600 dark:bg-meta-4/40'
          : 'border-slate-200/80 bg-white dark:border-strokedark dark:bg-boxdark'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          {isUnread && <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-slate-900 dark:bg-white" />}
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-meta-4 dark:text-slate-300">
            {t(`inboxUi.categories.${topicOf(notice)}`)}
          </span>
          <Heading
            className={`text-xs sm:text-sm ${isUnread ? 'font-bold text-slate-900 dark:text-white' : 'font-medium text-slate-700 dark:text-slate-300'}`}
          >
            {t.has(kindKey) ? t(kindKey) : t('notification')}
          </Heading>
        </div>
        <span className="flex-shrink-0 text-[11px] text-slate-400">{short(createdAt)}</span>
      </div>
      <Body notice={notice} />
      <div className="mt-3 flex items-center gap-3 border-t border-slate-100 pt-2.5 pl-3.5 dark:border-strokedark">
        {path !== null && (
          <Link
            href={path}
            onClick={isUnread ? onRead : undefined}
            className="text-xs font-bold text-slate-900 hover:underline max-[640px]:inline-flex max-[640px]:min-h-11 max-[640px]:items-center dark:text-white"
          >
            {t('view')} ↗
          </Link>
        )}
        {isUnread ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={onRead}
            className="text-xs text-slate-500 hover:text-slate-900 max-[640px]:min-h-11 max-[640px]:px-2 dark:hover:text-white"
          >
            {t('markRead')}
          </button>
        ) : (
          <span className="text-xs text-slate-400">{t('read')}</span>
        )}
      </div>
    </article>
  );
};
