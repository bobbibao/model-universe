'use client';

import { Button, Icon } from '@mu/ui';
import { useTranslations } from 'next-intl';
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

export const MissionListIsland = ({ missions, mine, isOpen, isBusy, onClaim }: IMissionListIslandProps) => {
  const t = useTranslations('promotions');

  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {missions.map((mission) => {
        const { key, points } = mission;
        const state = mine?.find((own) => own.key === key);
        const isClaimed = state?.claimed ?? false;
        // A guest is asked to sign in; the server knows whether a member did it.
        const isReady = state?.ready ?? true;
        const label = isClaimed ? 'claimed' : isReady ? 'claim' : 'notYet';
        return (
          <li
            key={key}
            className="flex items-center gap-4 rounded-panel border border-ivory-line bg-surface p-4 shadow-mu-sm"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-soft/70 text-brand">
              <Icon name={isClaimed ? 'check' : ICONS[key]} size={20} />
            </span>
            <div className="min-w-0 grow text-sm leading-6">
              <h3 className="font-semibold text-navy-950">{t(`missions.${key}.title`)}</h3>
              <p className="text-muted">{t(`missions.${key}.text`)}</p>
              <p className="font-semibold text-brand">{t('missionPoints', { points })}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={isReady && !isClaimed ? 'primary' : 'secondary'}
              disabled={!isOpen || isClaimed || !isReady || isBusy}
              aria-label={`${t(label)}: ${t(`missions.${key}.title`)}`}
              onClick={() => {
                onClaim(mission);
              }}
              className="shrink-0"
            >
              {t(label)}
            </Button>
          </li>
        );
      })}
    </ul>
  );
};
