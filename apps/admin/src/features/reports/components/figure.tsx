import { cn, Skeleton } from '@mu/ui';
import type { ReactNode } from 'react';

/**
 * Marks the part of a page whose figures are on their way: `<div {...pendingArea(isPending)}>`. Each `Figure` in it then
 * fades to a placeholder of its own size, so that nothing moves, and back when the answer is there.
 */
export const pendingArea = (isPending: boolean) =>
  ({ 'data-pending': isPending ? 'true' : 'false', 'aria-busy': isPending }) as const;

interface IFigureProps {
  readonly children: ReactNode;
  readonly className?: string;
  /** How wide the placeholder is, and how it looks on its ground. */
  readonly skeletonClassName?: string;
}

/** An answer that comes at once shows no placeholder: it waits a moment before it appears. */
export const Figure = ({ children, className, skeletonClassName }: IFigureProps) => (
  <div className={cn('relative', className)}>
    <div className="transition-opacity duration-250 ease-mu group-data-[pending=true]/figures:opacity-0 group-data-[pending=true]/figures:delay-120">
      {children}
    </div>
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center opacity-0 transition-opacity duration-250 ease-mu group-data-[pending=true]/figures:opacity-100 group-data-[pending=true]/figures:delay-120"
    >
      <Skeleton
        tone="mist"
        shape="pill"
        className={cn(
          'h-[62%] max-h-9 min-h-2.5 w-3/4 [animation-play-state:paused] group-data-[pending=true]/figures:[animation-play-state:running]',
          skeletonClassName,
        )}
      />
    </div>
  </div>
);
