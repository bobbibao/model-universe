import type { ReactNode } from 'react';

/** What a record says about one thing. */
export type Fact = readonly [label: string, value: ReactNode];

/** The facts of a record as small tiles beside each other; what nobody filled in takes no room. */
export const Facts = ({ facts }: { readonly facts: readonly Fact[] }) => {
  const known = facts.filter(
    ([, value]) => value !== null && value !== undefined && value !== false && value !== '' && value !== 0,
  );
  if (known.length === 0) return null;
  return (
    <dl className="facts">
      {known.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
};
