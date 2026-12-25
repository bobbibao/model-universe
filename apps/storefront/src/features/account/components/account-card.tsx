import { useId, type ReactNode } from 'react';
import { LineIcon, type LineIconName } from '@/components/line-icon';

export interface IAccountCardProps {
  readonly title: string;
  readonly iconName: LineIconName;
  readonly action?: ReactNode | undefined;
  readonly children: ReactNode;
}

export const AccountCard = ({ title, iconName, action, children }: IAccountCardProps) => {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col rounded-panel border border-ivory-line bg-surface p-6 shadow-mu-sm"
    >
      <h2 id={headingId} className="flex items-center gap-2.5 text-title-xsm font-semibold text-navy-950">
        <span className="text-brand">
          <LineIcon name={iconName} size={20} />
        </span>
        {title}
      </h2>
      <div className="mt-4 grow">{children}</div>
      {action === undefined ? null : <div className="mt-5 flex flex-wrap gap-3">{action}</div>}
    </section>
  );
};
