import { cn, formatDateTime, Icon } from '@mu/ui';
import { type IOrderStep, progressOf } from '../utils/order-progress';
import type { Order } from '../utils/order';

const noteOf = ({ at, isDone, note }: IOrderStep, isNext: boolean): string => {
  if (at) return formatDateTime(at);
  if (note) return note;
  if (isDone) return 'Đã qua bước này';
  return isNext ? 'Bước tiếp theo' : 'Chưa tới';
};

/** How far the order is, as one bar in parts that fill up one after the other. */
export const OrderProgress = ({ order }: { readonly order: Order }) => {
  const steps = progressOf(order);
  const next = steps.findIndex(({ isDone }) => !isDone);
  return (
    <ol aria-label="Tiến độ đơn" className="grid grid-cols-2 gap-x-2 gap-y-4 sm:flex">
      {steps.map((step, index) => {
        const { label, isDone, isEnd = false } = step;
        const isNext = index === next;
        return (
          <li key={label} aria-current={isNext ? 'step' : undefined} className="min-w-0 sm:flex-1">
            <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-mist-fill">
              {isDone || isNext ? (
                <span
                  style={{ animationDelay: `${250 + index * 160}ms` }}
                  className={cn(
                    'block h-full origin-left animate-grow-x rounded-full',
                    isEnd ? 'bg-danger' : isDone ? 'bg-lead' : 'w-1/3 bg-mist-sky',
                  )}
                />
              ) : null}
            </span>
            <span className="mt-3 flex items-center gap-2 text-sm font-semibold">
              <span
                aria-hidden="true"
                style={{ animationDelay: `${450 + index * 160}ms` }}
                className={cn(
                  'flex size-5 shrink-0 animate-pop items-center justify-center rounded-full',
                  isEnd && 'bg-danger text-white',
                  isDone && !isEnd && 'bg-lead text-mist',
                  !isDone && (isNext ? 'border-2 border-mist-sky' : 'border-2 border-mist-line'),
                )}
              >
                {isDone ? <Icon name={isEnd ? 'close' : 'check'} size={12} /> : null}
              </span>
              <span className={cn('truncate', !isDone && !isNext && 'text-mist-muted')}>{label}</span>
            </span>
            <span className="mt-0.5 block text-xs text-mist-muted tabular-nums sm:pl-7">{noteOf(step, isNext)}</span>
          </li>
        );
      })}
    </ol>
  );
};
