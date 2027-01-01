import { cn, formatDateTime } from '@mu/ui';
import type { ReactNode } from 'react';

interface ITrailStep {
  readonly key: string;
  readonly at: string;
  readonly title: ReactNode;
  readonly note?: ReactNode;
  readonly children?: ReactNode;
}

interface ITrailProps {
  readonly steps: readonly ITrailStep[];
  /** The step that holds now has the full dot: the last one, where the newest stands at the end. */
  readonly isNewestLast?: boolean;
}

/** What happened, one thing under the other, on one line. */
export const Trail = ({ steps, isNewestLast = true }: ITrailProps) => {
  const newest = isNewestLast ? steps.length - 1 : 0;
  return (
    <ol className="text-sm">
      {steps.map(({ key, at, title, note, children }, index) => (
        <li key={key} className="relative pb-5 pl-7 last:pb-0">
          {index < steps.length - 1 ? (
            <span aria-hidden="true" className="absolute top-4 bottom-[-0.25rem] left-[0.4375rem] w-0.5 bg-mist-line" />
          ) : null}
          <span
            aria-hidden="true"
            className={cn(
              'absolute top-1 left-0 size-4 rounded-full border-[3px]',
              index === newest ? 'border-mist-deep bg-lead' : 'border-mist-card bg-mist-haze',
            )}
          />
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <p className="min-w-0 font-medium wrap-anywhere">{title}</p>
            <time dateTime={at} className="shrink-0 text-xs text-mist-muted tabular-nums">
              {formatDateTime(at)}
            </time>
          </div>
          {note ? <p className="mt-0.5 wrap-anywhere text-mist-muted">{note}</p> : null}
          {children}
        </li>
      ))}
    </ol>
  );
};
