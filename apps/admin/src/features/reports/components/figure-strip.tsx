import { Icon, IconButton } from '@mu/ui';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

interface IFigureStripProps {
  /** The name of the row, for screen readers. */
  readonly label: string;
  readonly title: string;
  readonly description: string;
  readonly action: ReactNode;
  /** The cards, each a `dt` with its `dd`. */
  readonly children: ReactNode;
}

const ARROW_CLASS =
  'text-mist-ink hover:bg-mist-card focus-visible:outline-mist-ink disabled:opacity-30 dark:text-mist-ink dark:hover:bg-mist-card';

/** One row of cards. Where not all of them have room, two arrows and the edge that fades say that there are more. */
export const FigureStrip = ({ label, title, description, action, children }: IFigureStripProps) => {
  const row = useRef<HTMLDListElement>(null);
  const [{ isBefore, isAfter }, setMore] = useState({ isBefore: false, isAfter: false });

  const look = useCallback(() => {
    if (!row.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = row.current;
    // A browser that zooms leaves a part of a pixel at the end.
    setMore({ isBefore: scrollLeft > 2, isAfter: scrollWidth - clientWidth - scrollLeft > 2 });
  }, []);
  useEffect(() => {
    if (!row.current) return;
    const observer = new ResizeObserver(look);
    observer.observe(row.current);
    return () => {
      observer.disconnect();
    };
  }, [look]);

  const turn = (direction: 1 | -1): void => {
    row.current?.scrollBy({ left: direction * row.current.clientWidth * 0.7 });
  };

  return (
    <section aria-label={label} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-0.5 text-sm text-mist-muted tabular-nums">{description}</p>
        </div>
        <div className="flex items-center gap-1">
          {action}
          {isBefore || isAfter ? (
            <div className="flex">
              <IconButton
                variant="ghost"
                shape="circle"
                className={ARROW_CLASS}
                aria-label="Chỉ số trước"
                disabled={!isBefore}
                onClick={() => {
                  turn(-1);
                }}
              >
                <Icon name="chevron-left" size={20} />
              </IconButton>
              <IconButton
                variant="ghost"
                shape="circle"
                className={ARROW_CLASS}
                aria-label="Chỉ số tiếp theo"
                disabled={!isAfter}
                onClick={() => {
                  turn(1);
                }}
              >
                <Icon name="chevron-right" size={20} />
              </IconButton>
            </div>
          ) : null}
        </div>
      </div>
      <dl
        ref={row}
        // Reached by the keyboard, which moves it with its arrows.
        tabIndex={isBefore || isAfter ? 0 : undefined}
        data-before={isBefore}
        data-after={isAfter}
        onScroll={look}
        // The room below the cards is theirs to slide in from, and the next row takes it back.
        className="fades-at-edges no-scrollbar grid grid-cols-2 gap-3 text-mist-ink outline-none focus-visible:*:outline-2 focus-visible:*:-outline-offset-2 focus-visible:*:outline-mist-steel max-sm:first:*:col-span-2 sm:-mb-22 sm:snap-x sm:snap-proximity sm:auto-cols-[calc((100%-1rem)/2)] sm:grid-flow-col sm:grid-cols-none sm:gap-4 sm:overflow-x-auto sm:pb-22 sm:overflow-y-hidden sm:scroll-smooth @3xl:auto-cols-[calc((100%-2rem)/3)] @6xl:auto-cols-fr"
      >
        {children}
      </dl>
    </section>
  );
};
