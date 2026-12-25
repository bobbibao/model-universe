import type { ReactNode } from 'react';
import { LineIcon } from '@/components/icons/line-icon';

export interface ISummaryRowProps {
  readonly label: string;
  readonly value: string;
  readonly isSaving?: boolean;
  readonly isStrong?: boolean;
}

export const SummaryRow = ({ label, value, isSaving = false, isStrong = false }: ISummaryRowProps) => (
  <div className={`cart-summary-row${isSaving ? ' is-saving' : ''}${isStrong ? ' is-strong' : ''}`}>
    <span>{label}</span>
    <span>{value}</span>
  </div>
);

export interface ISummaryGroupProps {
  readonly label: string;
  readonly value: string;
  /** What the amount is made of, to fold away. */
  readonly children?: ReactNode;
}

export const SummaryGroup = ({ label, value, children }: ISummaryGroupProps) =>
  children ? (
    <details className="cart-summary-group-lines" open>
      <summary className="cart-summary-row is-strong">
        <span>
          {label}
          <LineIcon name="arrow" size={12} />
        </span>
        <span>{value}</span>
      </summary>
      <div className="cart-summary-sub">{children}</div>
    </details>
  ) : (
    <SummaryRow label={label} value={value} isStrong />
  );
