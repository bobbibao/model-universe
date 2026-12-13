import type { ReactNode } from 'react';
import { TIER_ORDER } from '@/shared/promotions';
import '@/css/tier-pass.css';

// The collector pass for a loyalty tier (MEMBER … DIAMOND): the higher the tier, the richer the card (see tier-pass.css).
// `tier` null while loading: drawn as the base tier.
export default function TierPass({
  tier,
  tierLabel,
  kicker,
  name,
  collectorId,
  action,
  wordmarkNote,
}: {
  tier: string | null;
  tierLabel: string;
  kicker: string;
  name: string;
  collectorId: string;
  action?: ReactNode;
  wordmarkNote?: string;
}) {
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
            {wordmarkNote && <small>{wordmarkNote}</small>}
          </span>
        </span>
        <span className="tier-pass-ladder" aria-hidden="true">
          {TIER_ORDER.map((name, index) => (
            <i key={name} className={index <= level ? 'is-on' : undefined} />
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
}
