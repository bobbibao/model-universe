import { Button, formatDate, getVietnamClockParts, Money } from '@mu/ui';
import { Link } from 'react-router';
import type { IAdminSession } from '../../session/utils/session';
import { mayOpenPath } from '../../shell/utils/navigation';
import { type BusinessReport, changePercent, countText, dayText } from '../utils/report';

const greetingOf = (hour: number): string => {
  if (hour < 11) return 'Chào buổi sáng';
  if (hour < 14) return 'Chào buổi trưa';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
};

const firstNameOf = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.at(-1) ?? name;
};

const deltaText = (now: number | null, before: number | null): string | null => {
  const delta = changePercent(now, before);
  if (delta === null) return null;
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% so với kỳ trước`;
};

interface IDashboardBandProps {
  readonly session: IAdminSession;
  readonly report: BusinessReport | null;
}

/** Top greeting and headline quote strip, matching today's MarketTape layout. */
export const DashboardBand = ({ session, report }: IDashboardBandProps) => {
  const now = new Date();
  const clock = getVietnamClockParts(now);
  const hour = Number(clock.clock.slice(0, 2));
  const canCreateOrder = mayOpenPath(session.role, '/orders/new');
  const canViewAnalytics = mayOpenPath(session.role, '/analytics');

  const current = report?.current;
  const previous = report?.previous;

  return (
    <section
      aria-label="Tổng quan nhanh"
      className="overflow-hidden rounded-card bg-navy-950 text-ivory shadow-sm dark:border dark:border-strokedark"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ivory/70">
            <span className="inline-block size-2 rounded-full bg-success" aria-hidden="true" />
            <h2 className="font-semibold tracking-wider text-ivory/80 uppercase">Bảng điều hành</h2>
            <span>
              · {formatDate(now)} · {clock.clock.slice(0, 5)} giờ Việt Nam
            </span>
            {report ? (
              <span className="hidden sm:inline">
                · Kỳ {dayText(report.from)} → {dayText(report.to)}
              </span>
            ) : null}
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {greetingOf(hour)}, {firstNameOf(session.name)}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canViewAnalytics ? (
            <Button
              asChild
              size="sm"
              variant="secondary"
              className="border-white/20 bg-white/10 text-white hover:bg-white/15"
            >
              <Link to="/analytics">Xem thống kê đầy đủ</Link>
            </Button>
          ) : null}
          {canCreateOrder ? (
            <Button asChild size="sm">
              <Link to="/orders/new">+ Tạo đơn bán</Link>
            </Button>
          ) : null}
        </div>
      </div>

      {report && current && previous ? (
        <dl className="grid grid-cols-2 divide-y divide-white/10 border-t border-white/10 sm:grid-cols-3 sm:divide-x xl:grid-cols-[1.35fr_repeat(5,minmax(0,1fr))] xl:divide-y-0">
          <div className="min-w-0 px-3 py-3 sm:px-4">
            <dt className="text-xs text-ivory/70">Doanh thu thuần</dt>
            <dd className="mt-0.5 text-base font-semibold text-brand-glow tabular-nums sm:text-lg">
              <Money amountVnd={current.netRevenueVnd} size="lg" className="text-brand-glow max-sm:text-base" />
            </dd>
            <dd className="mt-0.5 text-xs text-ivory/65">
              {deltaText(current.netRevenueVnd, previous.netRevenueVnd) ?? 'Chưa có kỳ trước'}
            </dd>
          </div>
          <div className="min-w-0 px-3 py-3 sm:px-4">
            <dt className="text-xs text-ivory/70">Tiền thu ròng</dt>
            <dd className="mt-0.5 text-base font-semibold text-white tabular-nums">
              <Money amountVnd={current.verifiedCashNetVnd} size="md" className="text-white" />
            </dd>
            <dd className="mt-0.5 text-xs text-ivory/65">
              {deltaText(current.verifiedCashNetVnd, previous.verifiedCashNetVnd) ?? 'Đã xác nhận'}
            </dd>
          </div>
          <div className="min-w-0 px-3 py-3 sm:px-4">
            <dt className="text-xs text-ivory/70">Lợi nhuận</dt>
            <dd className="mt-0.5 text-base font-semibold text-white tabular-nums">
              {current.profitVnd === null ? (
                '—'
              ) : (
                <Money
                  amountVnd={current.profitVnd}
                  size="md"
                  className={current.profitVnd < 0 ? 'text-red-300' : 'text-white'}
                />
              )}
            </dd>
            <dd className="mt-0.5 text-xs text-ivory/65">
              {current.marginPercent === null
                ? current.profitVnd === null
                  ? 'Chưa đủ hồ sơ đối soát'
                  : 'Chưa có doanh thu dương'
                : `Biên ${current.marginPercent.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`}
            </dd>
          </div>
          <div className="min-w-0 px-3 py-3 sm:px-4">
            <dt className="text-xs text-ivory/70">Đã giao</dt>
            <dd className="mt-0.5 text-base font-semibold text-white tabular-nums">{countText(current.orders)} đơn</dd>
            <dd className="mt-0.5 text-xs text-ivory/65">
              {current.cancelledOrders} hủy · {current.refundedOrders} hoàn
            </dd>
          </div>
          <div className="min-w-0 px-3 py-3 sm:px-4">
            <dt className="text-xs text-ivory/70">Giá trị đơn trung bình</dt>
            <dd className="mt-0.5 text-base font-semibold text-white tabular-nums">
              {current.aovVnd === null ? '—' : <Money amountVnd={current.aovVnd} size="md" className="text-white" />}
            </dd>
            <dd className="mt-0.5 text-xs text-ivory/65">
              Chi phí <Money amountVnd={current.expenseVnd} size="sm" className="text-ivory/80" />
            </dd>
          </div>
          <div className="min-w-0 px-3 py-3 sm:px-4">
            <dt className="text-xs text-ivory/70">Vốn tồn kho</dt>
            <dd className="mt-0.5 text-base font-semibold text-white tabular-nums">
              <Money amountVnd={report.stock.referenceValueVnd} size="md" className="text-white" />
            </dd>
            <dd className="mt-0.5 text-xs text-ivory/65">{countText(report.stock.units)} chiếc hiện tại</dd>
          </div>
        </dl>
      ) : null}
    </section>
  );
};
