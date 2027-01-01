import { cn } from '@mu/ui';

interface IBarProps {
  /** From 0 to 100; more or less than that is held there. */
  readonly percent: number;
  readonly className: string;
  /** Before it fills up for the first time. */
  readonly delayMs?: number;
}

/**
 * How full a track is; the track around it clips. It slides in its track instead of growing, which a browser does
 * without laying anything out again, and its end stays round on the way.
 */
export const Bar = ({ percent, className, delayMs = 0 }: IBarProps) => (
  <span
    className={cn('block size-full animate-fill rounded-full transition-[translate] duration-700 ease-mu', className)}
    style={{ translate: `${Math.min(100, Math.max(0, percent)) - 100}% 0`, animationDelay: `${delayMs}ms` }}
  />
);
