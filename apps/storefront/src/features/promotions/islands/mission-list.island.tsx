'use client';

import { useTranslations } from 'next-intl';
import { PromoIcon } from '@/components/promo-icon';
import type { MyPromotions, Promotions } from '../promotions';

type Mission = Promotions['missions'][number];

const ICONS = { complete_profile: 'user', first_order: 'bag', review: 'star', share: 'share' } as const;

export interface IMissionListIslandProps {
  readonly missions: Promotions['missions'];
  /** `undefined` for a guest. */
  readonly mine: MyPromotions['missions'] | undefined;
  readonly isOpen: boolean;
  readonly isBusy: boolean;
  readonly onClaim: (mission: Mission) => void;
}

/** What brings points once each, and how many of them this member has. */
export const MissionListIsland = ({ missions, mine, isOpen, isBusy, onClaim }: IMissionListIslandProps) => {
  const t = useTranslations('promotions');
  const claimedCount = mine?.filter(({ claimed: isClaimed }) => isClaimed).length ?? 0;

  return (
    <section id="missions" className="promo-section">
      <header className="promo-section-head">
        <div>
          <h2>{t('missionsTitle')}</h2>
          <p>{t('missionsText')}</p>
        </div>
        <span className="mission-progress">
          <b>
            {claimedCount}/{missions.length}
          </b>
          <i>
            <em style={{ width: `${String((claimedCount / Math.max(1, missions.length)) * 100)}%` }} />
          </i>
        </span>
      </header>
      <ul className="mission-grid">
        {missions.map((mission) => {
          const { key, points } = mission;
          const state = mine?.find((own) => own.key === key);
          const isClaimed = state?.claimed ?? false;
          const isReady = (state?.ready ?? false) || key === 'share';
          return (
            <li key={key} className={isClaimed ? 'is-done' : isReady ? 'is-ready' : ''}>
              <span className="mission-icon" aria-hidden="true">
                <PromoIcon name={isClaimed ? 'check' : ICONS[key]} size={22} />
              </span>
              <span className="mission-points">+{points}</span>
              <span className="mission-copy">
                <strong>{t(`missions.${key}.title`)}</strong>
                <small>{t(`missions.${key}.text`)}</small>
              </span>
              <button
                type="button"
                disabled={isBusy || isClaimed || !isOpen || !isReady}
                onClick={() => {
                  onClaim(mission);
                }}
              >
                {t(isClaimed ? 'claimed' : isReady ? 'claim' : 'notYet')}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
