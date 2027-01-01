import type { ReactNode } from 'react';
import { LineIcon, type LineIconName } from '../icons/line-icon';

export interface IWorkspaceHeaderProps {
  readonly title: string;
  readonly description?: string | undefined;
  readonly icon?: LineIconName;
  readonly count?: string | undefined;
  readonly actions?: ReactNode;
}

export const WorkspaceHeader = ({ title, description, icon, count, actions }: IWorkspaceHeaderProps) => (
  <header className="store-workspace-heading">
    <div className="store-workspace-heading-copy">
      <h1>
        {icon ? (
          <span className="store-heading-icon" aria-hidden="true">
            <LineIcon name={icon} size={22} />
          </span>
        ) : null}
        {title}
        {count ? <span className="store-heading-count">{count}</span> : null}
      </h1>
      {description ? <p>{description}</p> : null}
    </div>
    {actions ? <div className="store-workspace-heading-actions">{actions}</div> : null}
  </header>
);
