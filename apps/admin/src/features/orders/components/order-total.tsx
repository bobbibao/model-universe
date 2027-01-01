import { CountUp, formatVnd } from '@mu/ui';
import type { Order } from '../utils/order';

/** The sum of the order on the dark card, and how much of it has reached the shop. */
export const OrderTotal = ({ order }: { readonly order: Order }) => {
  const { status, paymentStatus, totalVnd, outstandingVnd } = order;
  // A cancelled order owes nothing; what was paid for it is a matter of refunds.
  const isOpen = status !== 'CANCELLED';
  const isPaid = paymentStatus === 'PAID' && outstandingVnd === 0;
  const receivedVnd = Math.max(0, totalVnd - outstandingVnd);
  const share = totalVnd > 0 ? Math.min(100, Math.round((receivedVnd / totalVnd) * 100)) : 0;
  return (
    <section aria-label="Số tiền của đơn" className="rounded-mist bg-night p-5 text-night-ink sm:p-6">
      <p className="text-sm font-medium text-night-muted">Tổng đơn</p>
      <p className="mt-2 text-[2.25rem] leading-none font-semibold tracking-[-0.04em] whitespace-nowrap tabular-nums">
        <CountUp value={totalVnd}>{(shown) => formatVnd(shown)}</CountUp>
      </p>
      {isOpen && (isPaid || outstandingVnd > 0) ? (
        <>
          <span aria-hidden="true" className="mt-5 block h-2 overflow-hidden rounded-full bg-night-line">
            <span
              style={{ width: `${isPaid ? 100 : share}%` }}
              className="block h-full origin-left animate-grow-x rounded-full bg-mist-sky transition-[width] duration-700 ease-mu [animation-delay:350ms]"
            />
          </span>
          <div className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-night-muted">
            {isPaid ? (
              <span>Đã thanh toán đủ</span>
            ) : (
              <>
                <span>
                  Đã nhận <strong className="font-semibold text-night-ink">{formatVnd(receivedVnd)}</strong>
                </span>
                <span>
                  Còn thu <strong className="font-semibold text-night-ink">{formatVnd(outstandingVnd)}</strong>
                </span>
              </>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
};
