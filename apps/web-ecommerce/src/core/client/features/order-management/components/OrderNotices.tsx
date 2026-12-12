'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Order } from '@/shared/types/order';
import NoticeRow from '@/core/client/features/pricing/NoticeRow';

const FIRST = 5;

// Every notice this order produced, oldest first, one row each: shop alerts (Telegram, Zalo or the admin list) with
// their text folded, and the customer's website/email messages with read state; failed deliveries can be sent again.
export default function OrderNotices({ order }: { order: Order }) {
  const t = useTranslations('fulfillment.notices'),
    kinds = useTranslations('customerTools.kinds');
  const [all, setAll] = useState(false);
  const data = order.notifications;
  if (!data || (!data.alerts.length && !data.notifications.length)) return null;
  const deliveries = (sourceType: string, sourceId: number) =>
    data.deliveries.filter((row) => row.sourceType === sourceType && row.sourceId === sourceId);
  const rows = [
    ...data.alerts.map((alert) => ({
      key: `a${alert.id}`,
      at: alert.createdAt,
      node: (
        <NoticeRow
          key={`a${alert.id}`}
          audience="shop"
          title={alert.title}
          createdAt={alert.createdAt}
          content={alert.content}
          deliveries={deliveries('admin_alert', alert.id)}
        />
      ),
    })),
    ...data.notifications.map((notice) => ({
      key: `n${notice.id}`,
      at: notice.createdAt,
      node: (
        <NoticeRow
          key={`n${notice.id}`}
          audience="customer"
          title={kinds.has(notice.kind) ? kinds(notice.kind) : notice.kind}
          meta={t(notice.readAt ? 'read' : 'unread')}
          createdAt={notice.createdAt}
          deliveries={deliveries('customer_notification', notice.id)}
        />
      ),
    })),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const shown = all ? rows : rows.slice(-FIRST);
  return (
    <section className="mu-panel order-sheet text-sm">
      <div className="order-sheet-head">
        <h2>{t('title')}</h2>
        <span>{rows.length}</span>
      </div>
      {rows.length > FIRST && (
        <button
          type="button"
          className="mb-1 text-xs font-medium text-slate-600 underline underline-offset-2 dark:text-slate-300"
          onClick={() => setAll((value) => !value)}
        >
          {all ? t('showLatest', { count: FIRST }) : t('showEarlier', { count: rows.length - FIRST })}
        </button>
      )}
      <ul className="divide-y divide-slate-100 dark:divide-strokedark">{shown.map((row) => row.node)}</ul>
    </section>
  );
}
