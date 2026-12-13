'use client';
import { useEffect, useState } from 'react';
import Link from '@/i18n/navigation';
import { amount, type Report } from '@/core/client/features/finance/api';
import './market-tape.css';

// The shop is open 08:00-22:00 every day (Vietnam time); the session dot reads that clock.
const OPEN_HOUR = 8,
  CLOSE_HOUR = 22;

const vnParts = (date: Date) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Asia/Ho_Chi_Minh',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return { hour: Number(parts.hour), clock: `${parts.hour}:${parts.minute}:${parts.second}` };
};

const greetingFor = (hour: number, en: boolean) => {
  if (en) return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  if (hour < 11) return 'Chào buổi sáng';
  if (hour < 14) return 'Chào buổi trưa';
  return hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
};

type Quote = {
  label: string;
  value: string;
  change: number | null;
  lead?: boolean;
  isNew?: boolean;
  snapshot?: boolean;
  detail?: string;
};

// Percentage change against the prior period of the same length; null when there is nothing to compare with.
const changeOf = (now: number | null | undefined, then: number | null | undefined) =>
  now === null || now === undefined || then === null || then === undefined || then === 0
    ? null
    : ((now - then) / Math.abs(then)) * 100;

// The dashboard's head, laid out like a trading terminal's quote band: the session (open or closed, the live Vietnam
// clock), the greeting and the main action, then the period's figures in one row with their change against the prior
// period. Every number is the finance report's own; nothing is computed here but the percentage change.
export default function MarketTape({
  en,
  firstName,
  staff,
  report,
  loading,
}: {
  en: boolean;
  firstName?: string;
  staff: boolean;
  report?: Report;
  loading: boolean;
}) {
  // Rendered after hydration: the clock depends on the admin's device, not the server.
  const [now, setNow] = useState<Date>();
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const vn = now ? vnParts(now) : null;
  const open = vn ? vn.hour >= OPEN_HOUR && vn.hour < CLOSE_HOUR : null;
  const locale = en ? 'en-GB' : 'vi-VN';

  const current = report?.current,
    previous = report?.previous;
  const quotes: Quote[] =
    current && previous && report
      ? [
          {
            label: en ? 'Net revenue' : 'Doanh thu thuần',
            value: amount(current.netRevenueVnd, en),
            change: changeOf(current.netRevenueVnd, previous.netRevenueVnd),
            lead: true,
          },
          {
            label: en ? 'Verified net receipts' : 'Tiền thu ròng',
            value: amount(current.verifiedCashNetVnd, en),
            change: changeOf(current.verifiedCashNetVnd, previous.verifiedCashNetVnd),
          },
          {
            label: en ? 'Profit on recorded costs' : 'Lợi nhuận',
            value: amount(current.profitVnd, en),
            change: changeOf(current.profitVnd, previous.profitVnd),
          },
          {
            // Orders and the units in them: "5 orders" alone hides how much stock went out.
            label: en ? 'Delivered' : 'Đã giao',
            value: `${current.orders.toLocaleString(locale)} ${en ? 'orders' : 'đơn'}`,
            detail: `${current.soldUnits.toLocaleString(locale)} ${en ? 'items went out' : 'sản phẩm đã ra khỏi kho'}`,
            change: changeOf(current.orders, previous.orders),
            isNew: previous.orders === 0 && current.orders > 0,
          },
          {
            label: en ? 'Average order' : 'Giá trị đơn TB',
            value: amount(current.aovVnd, en),
            change: changeOf(current.aovVnd, previous.aovVnd),
          },
          {
            label: en ? 'Stock at cost' : 'Vốn tồn kho',
            value: amount(report.inventory.referenceValueVnd, en),
            change: null,
            snapshot: true,
          },
        ]
      : [];

  return (
    <section className="market-tape" aria-labelledby="market-tape-title">
      <div className="market-tape-top">
        <div className="market-tape-intro">
          <p className="market-tape-session">
            <span className={`market-tape-dot ${open === false ? 'is-closed' : ''}`} aria-hidden="true" />
            <span>
              {open === null
                ? en
                  ? 'Today'
                  : 'Hôm nay'
                : open
                  ? en
                    ? 'Shop open'
                    : 'Cửa hàng đang mở'
                  : en
                    ? 'Shop closed'
                    : 'Ngoài giờ mở cửa'}
            </span>
            {now && (
              <>
                <span className="market-tape-sep" aria-hidden="true" />
                <span>
                  {now.toLocaleDateString(locale, {
                    weekday: 'long',
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    timeZone: 'Asia/Ho_Chi_Minh',
                  })}
                </span>
                <span className="market-tape-sep" aria-hidden="true" />
                <time className="market-tape-clock" dateTime={now.toISOString()}>
                  {vn?.clock}
                </time>
                <span className="market-tape-zone">GMT+7</span>
              </>
            )}
          </p>
          <h1 id="market-tape-title">
            {greetingFor(vn?.hour ?? 12, en)}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="market-tape-lead">
            {staff
              ? 'Việc cần xử lý hôm nay: đơn chờ xác nhận, đơn cần giao, tin nhắn và hàng sắp hết.'
              : en
                ? 'The period at a glance, then what needs doing first.'
                : 'Toàn cảnh kỳ đang xem, sau đó là việc cần xử lý trước.'}
          </p>
        </div>
        <div className="market-tape-actions">
          {report && (
            <span className="market-tape-period">
              {report.from} → {report.to}
            </span>
          )}
          {!staff && (
            <Link className="market-tape-secondary" href="/admin/analytics">
              {en ? 'Full analytics' : 'Xem thống kê đầy đủ'}
            </Link>
          )}
          <Link className="market-tape-primary" href="/admin/orders/new">
            {en ? 'Create sale' : '+ Tạo đơn bán'}
          </Link>
        </div>
      </div>
      {!staff && (
        <dl className="market-tape-quotes" aria-busy={loading}>
          {quotes.length
            ? quotes.map((quote) => (
                <div key={quote.label} className={quote.lead ? 'is-lead' : ''}>
                  <dt>{quote.label}</dt>
                  <dd className="market-tape-value">{quote.value}</dd>
                  {quote.detail && <dd className="market-tape-detail">{quote.detail}</dd>}
                  {quote.snapshot ? (
                    <dd className="market-tape-change">
                      <span>{en ? 'Right now' : 'Hiện tại'}</span>
                    </dd>
                  ) : (
                    <dd
                      className={`market-tape-change ${
                        quote.change === null ? '' : quote.change >= 0 ? 'is-up' : 'is-down'
                      }`}
                    >
                      {quote.change === null ? (
                        <span>
                          {quote.isNew
                            ? en
                              ? 'None in the prior period'
                              : 'Kỳ trước chưa có'
                            : en
                              ? 'Nothing to compare'
                              : 'Chưa có số kỳ trước'}
                        </span>
                      ) : (
                        <>
                          <span aria-hidden="true">{quote.change >= 0 ? '▲' : '▼'}</span>
                          {Math.abs(quote.change).toLocaleString(locale, { maximumFractionDigits: 1 })}%
                          <span className="market-tape-vs">{en ? 'vs prior' : 'so với kỳ trước'}</span>
                        </>
                      )}
                    </dd>
                  )}
                </div>
              ))
            : Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="is-loading" aria-hidden="true">
                  <dt />
                  <dd className="market-tape-value" />
                </div>
              ))}
        </dl>
      )}
    </section>
  );
}
