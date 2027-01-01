import { cn, formatDateTime, Icon } from '@mu/ui';

export interface IProgressStep {
  readonly label: string;
  readonly isDone: boolean;
  /** When it happened, or the time somebody agreed on; left out when nobody wrote it down. */
  readonly at?: string | null;
  /** The record ended here, before its last step. */
  readonly isEnd?: boolean;
  /** In place of a time nobody wrote down. */
  readonly note?: string;
}

const noteOf = ({ at, isDone, note }: IProgressStep, isNext: boolean): string => {
  if (at) return formatDateTime(at);
  if (note) return note;
  if (isDone) return 'Đã xong';
  return isNext ? 'Bước tiếp theo' : 'Chưa tới';
};

interface IProgressProps {
  readonly label: string;
  /** What lies before a done step counts as done too. */
  readonly steps: readonly IProgressStep[];
}

/** How far a record is, as one bar in parts that fill up one after the other. */
export const Progress = ({ label: name, steps }: IProgressProps) => {
  const lastDone = steps.findLastIndex(({ isDone }) => isDone);
  return (
    <ol aria-label={name} className="grid grid-cols-2 gap-x-2 gap-y-4 sm:flex">
      {steps.map((step, index) => {
        const { label, isEnd = false } = step;
        const isDone = index <= lastDone;
        const isNext = index === lastDone + 1;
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
            <span className="mt-0.5 block text-xs text-mist-muted tabular-nums sm:pl-7">
              {noteOf({ ...step, isDone }, isNext)}
            </span>
          </li>
        );
      })}
    </ol>
  );
};
