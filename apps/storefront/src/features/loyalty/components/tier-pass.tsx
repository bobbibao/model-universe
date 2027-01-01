import { MEMBER_TIERS } from '@mu/domain';
import type { ReactNode } from 'react';
import '../styles/tier-pass.css';

const TIER_ORDER = MEMBER_TIERS.map(({ name }) => name);

export interface ITierPassProps {
  readonly tier: string | null;
  readonly tierLabel: string;
  readonly kicker: string;
  readonly name: string;
  readonly collectorId: string;
  readonly action?: ReactNode;
  readonly wordmarkNote?: string;
}

/** The collector pass for a loyalty tier (MEMBER ... DIAMOND); higher tiers get richer finishes in tier-pass.css. */
export const TierPass = ({ tier, tierLabel, kicker, name, collectorId, action, wordmarkNote }: ITierPassProps) => {
  const level = Math.max(0, TIER_ORDER.indexOf((tier ?? 'MEMBER') as (typeof TIER_ORDER)[number]));
  return (
    <article className="tier-pass" data-tier={tier ?? 'MEMBER'} data-level={level}>
      <span className="tier-pass-art" aria-hidden="true" />
      <span className="tier-pass-pattern" aria-hidden="true" />
      <span className="tier-pass-sheen" aria-hidden="true" />
      <div className="tier-pass-top">
        <span className="tier-pass-brand">
          <span className="tier-pass-logo" aria-hidden="true" />
          <span className="tier-pass-wordmark">
            <b>Model Universe</b>
            {wordmarkNote ? <small>{wordmarkNote}</small> : null}
          </span>
        </span>
        <span className="tier-pass-ladder" aria-hidden="true">
          {TIER_ORDER.map((tierName, index) => (
            <i key={tierName} className={index <= level ? 'is-on' : undefined} />
          ))}
        </span>
      </div>
      <p className="tier-pass-kicker">{kicker}</p>
      <h2 className="tier-pass-tier">{tierLabel}</h2>
      <strong className="tier-pass-name">{name}</strong>
      <div className="tier-pass-bottom">
        <span className="tier-pass-id">{collectorId}</span>
        {action}
      </div>
    </article>
  );
};
