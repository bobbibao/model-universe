'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import Api from '@/core/client/api/Api';
import NoticeRow from './NoticeRow';

interface Alert {
  id: number;
  kind: string;
  dedupeKey: string;
  orderId: number | null;
  title: string;
  content: string;
  status: 'open' | 'resolved';
  createdAt: string;
  deliveries: { id: number; channel: string; status: string; lastError: string | null; attemptCount: number }[];
}

// Shop alerts (new deposit orders, waybills, failed deliveries, appointment changes). Each one also goes to
// the Telegram group of its topic; this list keeps them all.
export default function AlertsWorkspace() {
  const t = useTranslations('fulfillment.notices');
  const [status, setStatus] = useState<'open' | 'resolved' | 'all'>('open');
  const [rows, setRows] = useState<Alert[]>([]);
  const load = useCallback(async () => {
    try {
      setRows((await Api.get('/admin/pricing/alerts', { params: { status } })).data);
    } catch {
      /* The toast explains it. */
    }
  }, [status]);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (path: string) => {
    try {
      await Api.post(path);
      await load();
    } catch {
      /* The toast explains it. */
    }
  };
  return (
    <section className="space-y-6 py-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t('alertsTitle')}</h1>
          <p className="mu-note">{t('alertsNote')}</p>
        </div>
        <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
          {(['open', 'resolved', 'all'] as const).map((value) => (
            <option key={value} value={value}>
              {t(`filter.${value}`)}
            </option>
          ))}
        </select>
      </header>
      {!rows.length && <p className="mu-note">{t('noAlerts')}</p>}
      {rows.length > 0 && (
        <ul className="mu-panel divide-y divide-slate-100 px-5 py-2 dark:divide-strokedark">
          {rows.map((alert) => (
            <NoticeRow
              key={alert.id}
              audience="shop"
              title={alert.title}
              createdAt={alert.createdAt}
              content={alert.content}
              deliveries={alert.deliveries}
            >
              <div className="flex gap-4 text-xs">
                {alert.orderId && (
                  <Link className="underline" href={`/admin/orders/${alert.orderId}`}>
                    {t('openOrder')}
                  </Link>
                )}
                {alert.kind === 'catalog_issue' && /^catalog_issue:\d+$/.test(alert.dedupeKey) && (
                  <Link className="underline" href={`/admin/products/${alert.dedupeKey.split(':')[1]}`}>
                    {t('openProduct')}
                  </Link>
                )}
                {alert.status === 'open' && (
                  <button
                    className="underline"
                    onClick={() => void act(`/admin/pricing/alerts/${alert.id}/resolve`)}
                  >
                    {t('resolve')}
                  </button>
                )}
              </div>
            </NoticeRow>
          ))}
        </ul>
      )}
    </section>
  );
}
