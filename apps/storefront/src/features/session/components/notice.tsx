import { cn } from '@mu/ui';
import type { ReactNode } from 'react';

export interface INoticeProps {
  readonly tone: 'danger' | 'success';
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

/** A line about the whole form; a screen reader reads it when it appears. */
export const Notice = ({ tone, className, children }: INoticeProps) => (
  <div
    role={tone === 'danger' ? 'alert' : 'status'}
    className={cn(
      'rounded-control p-3.5 text-sm leading-6',
      tone === 'danger' ? 'bg-danger/10 text-danger' : 'bg-brand-soft/70 text-ink',
      className,
    )}
  >
    {children}
  </div>
);
