import { cn, Icon } from '@mu/ui';
import type { ReactNode } from 'react';

const TONES = {
  danger: 'border-danger/30 bg-danger/5 text-danger dark:border-rose-400/40 dark:bg-rose-950/35',
  warning: 'border-warning/40 bg-warning/10 text-ink dark:text-white',
  info: 'border-transparent bg-mist-deep/60 text-mist-ink',
} as const;

interface IAlertProps {
  readonly tone?: keyof typeof TONES;
  readonly children: ReactNode;
}

/** A refusal is read out at once; the other tones are part of the page. */
export const Alert = ({ tone = 'danger', children }: IAlertProps) => (
  <div
    role={tone === 'danger' ? 'alert' : undefined}
    className={cn('flex items-start gap-3 animate-settle rounded-2xl border px-4 py-3 text-sm', TONES[tone])}
  >
    <Icon name={tone === 'info' ? 'info' : 'alert'} size={18} className="mt-0.5 shrink-0" />
    <div className="min-w-0 flex-1 wrap-anywhere whitespace-pre-line">{children}</div>
  </div>
);
