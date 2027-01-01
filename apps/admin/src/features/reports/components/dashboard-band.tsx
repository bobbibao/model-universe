import { Button, formatDate, getVietnamClockParts, Icon } from '@mu/ui';
import { Link } from 'react-router';
import type { IPeriod } from '../../../lib/dates/period';
import type { IAdminSession } from '../../session/utils/session';
import { mayOpenPath } from '../../shell/utils/navigation';
import { dayText } from '../utils/report';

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

interface IDashboardBandProps {
  readonly session: IAdminSession;
  /** `null` for staff, who see no figures of a period. */
  readonly period: IPeriod | null;
}

/** Who is here, when it is, and the two steps the day starts with. */
export const DashboardBand = ({ session, period }: IDashboardBandProps) => {
  const now = new Date();
  const { clock } = getVietnamClockParts(now);
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h2 className="sr-only">Bảng điều hành</h2>
        <h1 className="text-3xl leading-tight font-semibold tracking-[-0.035em] text-mist-ink sm:text-[2.5rem]">
          {greetingOf(Number(clock.slice(0, 2)))}, {firstNameOf(session.name)}
        </h1>
        <p className="mt-1 flex flex-wrap gap-x-2 text-sm text-mist-muted tabular-nums">
          <span>{formatDate(now)}</span>
          <span aria-hidden="true">·</span>
          <span>{clock.slice(0, 5)} giờ Việt Nam</span>
          {period ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Kỳ {dayText(period.from)} → {dayText(period.to)}
              </span>
            </>
          ) : null}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {mayOpenPath(session.role, '/analytics') ? (
          <Button asChild size="sm" variant="mist">
            <Link to="/analytics">
              <Icon name="trend" size={16} />
              Xem thống kê đầy đủ
            </Link>
          </Button>
        ) : null}
        {mayOpenPath(session.role, '/orders/new') ? (
          <Button asChild size="sm" variant="ink">
            <Link to="/orders/new">
              <Icon name="plus" size={16} />
              Tạo đơn bán
            </Link>
          </Button>
        ) : null}
      </div>
    </header>
  );
};
