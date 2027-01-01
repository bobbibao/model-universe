'use client';

import { useTranslations } from 'next-intl';
import { type Restock, useRestocks } from './saved-products';

const stateOf = ({ isActive, notifiedAt }: Restock): 'alertActive' | 'alertSent' | 'alertOff' => {
  if (isActive) return 'alertActive';
  return notifiedAt === null ? 'alertOff' : 'alertSent';
};

/** The sold-out products a customer asked about, styled in today's CustomerInbox sidebar card. */
export const RestockList = () => {
  const t = useTranslations('customerTools');
  const tCommon = useTranslations('common');
  const { items, error, isLoading, reload, isBusy, toggle } = useRestocks();

  return (
    <aside className="min-w-0 rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-strokedark dark:bg-boxdark">
      <div className="border-b border-slate-100 pb-3 dark:border-strokedark">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t('restockPreferences')}</h2>
        <p className="text-[11px] text-slate-400">{t('inboxUi.restockNote')}</p>
      </div>

      <div className="mt-3 space-y-2.5">
        {items === undefined && error === undefined ? (
          <p className="py-4 text-center text-xs text-slate-400" role="status">
            {tCommon('loading')}
          </p>
        ) : null}

        {items === undefined && error !== undefined ? (
          <div role="alert" className="py-4 text-center text-xs text-slate-500 dark:text-slate-300">
            <p>{t('restockLoadFailed')}</p>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void reload()}
              className="mt-2 inline-flex min-h-11 items-center font-semibold underline disabled:opacity-50"
            >
              {isLoading ? tCommon('loading') : tCommon('retry')}
            </button>
          </div>
        ) : null}

        {items?.length === 0 ? <p className="py-4 text-center text-xs text-slate-400">{t('noAlerts')}</p> : null}

        {items?.map((row) => (
          <div
            key={row.productId}
            className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 dark:border-strokedark dark:bg-meta-4/30"
          >
            <div className="min-w-0 pr-2">
              <h3 className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                {row.product?.name ?? t('unavailableItem')}
              </h3>
              <span className="text-[11px] text-slate-400">{t(stateOf(row))}</span>
            </div>

            {row.isActive ? (
              <button
                type="button"
                disabled={isBusy(row.productId)}
                onClick={() => {
                  void toggle(row.productId);
                }}
                className="flex-shrink-0 text-[11px] text-slate-500 hover:text-rose-600 hover:underline max-[640px]:min-h-11 max-[640px]:px-2 max-[640px]:text-xs"
              >
                {t('stopAlert')}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </aside>
  );
};
