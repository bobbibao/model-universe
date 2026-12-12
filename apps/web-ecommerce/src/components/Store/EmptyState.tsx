import type { ReactNode } from 'react';
import AdminIcon from '@/components/Admin/AdminIcon';
import Mascot from '@/components/Brand/Mascot';

export default function EmptyState({
  icon,
  title,
  description,
  children,
  mascot = false,
}: {
  icon: string;
  // The shop's mascot instead of the icon (the main empty states: the cart).
  mascot?: boolean;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="store-empty-state">
      {mascot ? (
        <Mascot size={148} className="store-empty-mascot" />
      ) : (
        <span className="store-empty-icon" aria-hidden="true">
          <AdminIcon name={icon} size={32} />
        </span>
      )}
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      <div className="store-empty-actions">{children}</div>
    </div>
  );
}
