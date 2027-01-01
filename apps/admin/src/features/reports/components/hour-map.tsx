import { ChartCard, cn } from '@mu/ui';
import { ordersByWeekdayAndHour, type PlacedOrders, WEEKDAYS } from '../utils/statistics';

/** Four tones: white or dark digits can be read on each of them, which is not so for the tones between. */
const TONES = [
  'bg-brand-glow/20 dark:text-white',
  'bg-brand-glow/40 dark:text-white',
  'bg-brand-glow/80 dark:text-navy-950',
  'bg-brand-glow dark:text-navy-950',
] as const;
const toneOf = (orders: number, most: number) => TONES[Math.ceil((orders / most) * TONES.length) - 1];

/** The best hours of each day; the two charts beside it only know the days or the hours. */
export const HourMap = ({ report }: { readonly report: Pick<PlacedOrders, 'hours'> }) => {
  const days = ordersByWeekdayAndHour(report);
  const most = Math.max(...days.flat());
  return (
    <ChartCard title="Bản đồ giờ đặt đơn" subtitle="Số đơn theo thứ và giờ, càng đậm càng nhiều" isEmpty={most === 0}>
      <div
        role="region"
        aria-label="Bản đồ giờ đặt đơn"
        tabIndex={0}
        className="relative overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <table className="w-full min-w-120 table-fixed border-separate border-spacing-0.5 text-center text-[0.6875rem] tabular-nums">
          <thead>
            <tr>
              <td className="w-16" />
              {days[0]?.map((_, hour) => (
                <th key={hour} scope="col" className="font-normal text-muted dark:text-bodydark">
                  {hour}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((hours, day) => (
              <tr key={WEEKDAYS[day]}>
                <th scope="row" className="pr-2 text-left font-medium whitespace-nowrap">
                  {WEEKDAYS[day]}
                </th>
                {hours.map((orders, hour) => (
                  <td key={hour} className="h-6 rounded-sm bg-fill p-0 dark:bg-boxdark-2">
                    {orders > 0 ? (
                      <span
                        className={cn(
                          'flex h-6 items-center justify-center rounded-sm font-semibold text-navy-950',
                          toneOf(orders, most),
                        )}
                      >
                        {orders}
                      </span>
                    ) : (
                      <span className="sr-only">0</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartCard>
  );
};
