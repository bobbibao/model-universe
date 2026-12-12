'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Api from '@/core/client/api/Api';

export interface NoticeDelivery {
  id: number;
  channel: string;
  status: string;
  lastError: string | null;
}

const ACRONYMS = new Set(['COD', 'GDTT', 'SPX', 'QR', 'OTP', 'VAT', 'API', 'SMS', 'URL']);

// Alerts written before titles were sentence case read "MODEL universe – ĐƠN SHIP COD MỚI"; they are shown as
// "Đơn ship COD mới". Codes with digits (MU898) and known acronyms keep their case.
export function noticeTitle(title: string) {
  const bare = title.replace(/^\s*MODEL\s+universe\s*[–-]\s*/i, '').trim();
  const letters = bare.replace(/[^\p{L}]/gu, '');
  if (!letters || letters !== letters.toUpperCase()) return bare;
  const lower = bare
    .split(/(\s+)/)
    .map((word) => (/\d/.test(word) || ACRONYMS.has(word) ? word : word.toLocaleLowerCase('vi')))
    .join('');
  return lower.charAt(0).toLocaleUpperCase('vi') + lower.slice(1);
}

const DOT: Record<string, string> = {
  sent: 'bg-emerald-500',
  pending: 'bg-amber-400',
  failed: 'bg-rose-500',
  skipped: 'bg-slate-300 dark:bg-slate-500',
};

// One delivery per channel as a small chip ("Email · đã gửi"); the error is the chip's tooltip, and a failed or skipped
// delivery can be sent again.
export function DeliveryChips({ deliveries }: { deliveries: NoticeDelivery[] }) {
  const t = useTranslations('fulfillment.notices');
  const [status, setStatus] = useState<Record<number, string>>({});
  if (!deliveries.length) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {deliveries.map((row) => {
        const current = status[row.id] || row.status;
        return (
          <span
            key={row.id}
            title={row.lastError ?? undefined}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-600 dark:border-strokedark dark:text-slate-300"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${DOT[current] ?? DOT.skipped}`} aria-hidden />
            {t.has(`channel.${row.channel}`) ? t(`channel.${row.channel}`) : row.channel} ·{' '}
            {t.has(`status.${current}`) ? t(`status.${current}`) : current}
            {['failed', 'skipped'].includes(current) && (
              <button
                type="button"
                className="ml-0.5 font-medium text-slate-800 underline underline-offset-2 dark:text-slate-100"
                onClick={async () => {
                  try {
                    const result = (await Api.post(`/admin/pricing/deliveries/${row.id}/retry`)).data;
                    setStatus((value) => ({ ...value, [row.id]: result.status }));
                  } catch {
                    /* The toast explains it. */
                  }
                }}
              >
                {t('retry')}
              </button>
            )}
          </span>
        );
      })}
    </span>
  );
}

// One notice as a single compact row: who it went to, its title, the deliveries and the time; the message text opens
// under it on demand.
export default function NoticeRow({
  audience,
  title,
  createdAt,
  content,
  deliveries,
  meta,
  children,
}: {
  audience: 'shop' | 'customer';
  title: string;
  createdAt: string;
  content?: string | null;
  deliveries: NoticeDelivery[];
  meta?: string | null;
  children?: React.ReactNode;
}) {
  const t = useTranslations('fulfillment.notices'),
    locale = useLocale();
  const [open, setOpen] = useState(false);
  const when = new Date(createdAt).toLocaleString(locale === 'en' ? 'en-GB' : 'vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
  const expandable = Boolean(content || children);
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span
          className={`min-w-12 shrink-0 rounded px-1.5 py-0.5 text-center text-[11px] font-medium ${
            audience === 'shop'
              ? 'bg-slate-100 text-slate-700 dark:bg-meta-4 dark:text-slate-200'
              : 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200'
          }`}
        >
          {t(audience === 'shop' ? 'toShop' : 'toCustomer')}
        </span>
        <button
          type="button"
          disabled={!expandable}
          aria-expanded={expandable ? open : undefined}
          onClick={() => setOpen((value) => !value)}
          className="min-w-0 flex-1 truncate text-left text-sm text-slate-900 enabled:hover:underline disabled:cursor-default dark:text-white"
        >
          {noticeTitle(title)}
          {meta && <span className="text-slate-500 dark:text-slate-400"> · {meta}</span>}
        </button>
        <DeliveryChips deliveries={deliveries} />
        <time className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400" dateTime={createdAt}>
          {when}
        </time>
      </div>
      {open && expandable && (
        <div className="mt-2 sm:ml-[60px] space-y-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-meta-4/30">
          {content && (
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-200">{content}</p>
          )}
          {children}
        </div>
      )}
    </li>
  );
}
