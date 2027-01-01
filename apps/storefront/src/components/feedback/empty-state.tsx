import type { ReactNode } from 'react';
import { LineIcon, type LineIconName } from '../icons/line-icon';
import { Mascot } from '../brand/mascot';

export interface IEmptyStateProps {
  readonly icon: LineIconName;
  /** The ram of the shop instead of the icon. */
  readonly hasMascot?: boolean;
  readonly title: string;
  readonly description?: string | undefined;
  readonly children?: ReactNode;
}

export const EmptyState = ({ icon, title, description, children, hasMascot = false }: IEmptyStateProps) => (
  <div className="store-empty-state">
    {hasMascot ? (
      <Mascot size={148} className="store-empty-mascot" />
    ) : (
      <span className="store-empty-icon" aria-hidden="true">
        <LineIcon name={icon} size={32} />
      </span>
    )}
    <h2>{title}</h2>
    {description ? <p>{description}</p> : null}
    <div className="store-empty-actions">{children}</div>
  </div>
);
