import type { ReactNode } from 'react';

export interface IServiceTermsProps {
  readonly title: string;
  readonly children: ReactNode;
}

export const ServiceTerms = ({ title, children }: IServiceTermsProps) => (
  <details className="service-terms">
    <summary>
      <span>{title}</span>
      <span className="service-terms-toggle" aria-hidden="true">
        +
      </span>
    </summary>
    <div className="service-terms-content">{children}</div>
  </details>
);
