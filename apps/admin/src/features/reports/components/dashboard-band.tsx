import { Arrive, Button, formatDate, getVietnamClockParts, Icon, RevealText } from '@mu/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { IAdminSession } from '../../session/utils/session';
import { mayOpenPath } from '../../shell/utils/navigation';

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
  /** How many pieces of work wait, as far as this person may see them. */
  readonly waitingCount: number;
  /** What the page lets somebody choose, before the two steps. */
  readonly children?: ReactNode;
}

/** Who is here, when it is, and the two steps the day starts with. */
export const DashboardBand = ({ session, waitingCount, children }: IDashboardBandProps) => {
  const now = new Date();
  const { clock } = getVietnamClockParts(now);
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h2 className="sr-only">Bảng điều hành</h2>
        <h1 className="text-3xl leading-tight font-semibold tracking-[-0.035em] text-mist-ink sm:text-[2.5rem]">
          <RevealText startMs={120} text={`${greetingOf(Number(clock.slice(0, 2)))}, ${firstNameOf(session.name)}`} />
        </h1>
        <p className="mt-1 flex animate-appear [animation-delay:420ms] flex-wrap gap-x-2 text-sm text-mist-muted tabular-nums">
          <span>{formatDate(now)}</span>
          <span aria-hidden="true">·</span>
          <span>{clock.slice(0, 5)} giờ Việt Nam</span>
          <span aria-hidden="true">·</span>
          <span>
            {waitingCount > 0 ? (
              <>
                <strong className="text-mist-ink">{waitingCount} việc</strong> đang chờ bạn
              </>
            ) : (
              'Không còn việc nào chờ'
            )}
          </span>
        </p>
      </div>
      <Arrive from="right" order={2} className="flex flex-wrap items-center gap-2.5">
        {children}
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
      </Arrive>
    </header>
  );
};
