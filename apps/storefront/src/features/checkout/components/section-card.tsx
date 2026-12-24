import { cn } from '@mu/ui';
import { type ReactNode, useId } from 'react';

export interface ISectionCardProps {
  readonly title: string;
  readonly action?: ReactNode;
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

/** One step of the checkout, or one part of an order. */
export const SectionCard = ({ title, action, className, children }: ISectionCardProps) => {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn('rounded-panel border border-ivory-line bg-surface p-5 shadow-mu-sm sm:p-6', className)}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-title-sm font-semibold text-navy-950">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
};
