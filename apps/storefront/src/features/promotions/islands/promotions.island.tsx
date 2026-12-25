'use client';

import { useTranslations } from 'next-intl';
import { useToast } from '@/components/toast';
import { useSession } from '@/features/session/islands/session-provider.island';
import type { IShowcasePhoto } from '@/features/showcase/showcase-photos';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { MemberCard } from '../components/member-card';
import { JoinCard, PromotionsHero, TodayList } from '../components/promotions-hero';
import { TierTable } from '../components/tier-table';
import { type Promotions, prizeTextOf, type Spin } from '../promotions';
import { useMyPromotions } from '../use-my-promotions';
import { CheckInCardIsland } from './check-in-card.island';
import { LuckyWheelIsland } from './lucky-wheel.island';
import { MissionListIsland } from './mission-list.island';
import { VoucherListIsland } from './voucher-list.island';

export interface IPromotionsIslandProps {
  readonly promotions: Promotions;
  readonly photo: IShowcasePhoto | undefined;
}

/** The offers of the shop with what the signed-in member did, saved and can still get today. */
export const PromotionsIsland = ({ promotions, photo }: IPromotionsIslandProps) => {
  const t = useTranslations('promotions');
  const tReward = useTranslations('rewardCelebration');
  const { notify } = useToast();
  const { account, status } = useSession();
  const { mine, isBusy, take, give, save, savedCodeOf, reload } = useMyPromotions();
  const { loyaltyOpen: isOpen, standing, drops, wheelPrizes, missions } = promotions;

  const prizeText = (label: string): string => {
    const prize = prizeTextOf(label);
    return prize ? t(prize.key, prize.values) : label;
  };

  const checkIn = async (): Promise<void> => {
    const result = await take(() => answerOf(visitorApi().POST('/api/v1/promotions/checkin')));
    if (!result) return;
    const { day, points, couponCode } = result;
    give({
      title: tReward(couponCode === null ? 'checkinTitle' : 'checkinGiftTitle', { day }),
      points,
      voucher: couponCode === null ? undefined : { code: couponCode, label: 'Freeship' },
    });
  };

  const showPrize = ({ prize, label, couponCode }: Spin): void => {
    const text = prizeText(label);
    if (couponCode !== null)
      give({ title: tReward('wheelVoucher', { prize: text }), voucher: { code: couponCode, label: text } });
    else if (prize.kind === 'points') give({ title: tReward('wheelPoints'), points: prize.points });
    else {
      notify({ title: t('wheelWon', { prize: text }) });
      void reload();
    }
  };

  const claimMission = async (mission: Promotions['missions'][number]['key']): Promise<void> => {
    if (mission === 'share' && 'share' in navigator)
      navigator.share({ title: 'Model Universe', url: globalThis.location.origin }).catch(() => undefined);
    const path = { mission };
    const result = await take(() =>
      answerOf(visitorApi().POST('/api/v1/promotions/missions/{mission}', { params: { path } })),
    );
    if (result) give({ title: tReward('missionTitle'), points: result.points });
  };

  const aside = () => {
    if (mine)
      return (
        <div className="promo-hero-aside">
          <MemberCard member={mine.member} />
        </div>
      );
    if (account || status === 'loading') return <div className="promo-hero-aside promo-skeleton" aria-hidden="true" />;
    return <JoinCard photo={photo} />;
  };
  const openCount = drops.filter(
    (drop) => Date.parse(drop.startsAt) <= Date.now() && savedCodeOf(drop) === undefined,
  ).length;

  return (
    <div className="promo-screen">
      <PromotionsHero aside={aside()}>
        <TodayList mine={mine} openCount={openCount} />
      </PromotionsHero>
      <div className="promo-page">
        <VoucherListIsland
          standing={standing}
          drops={drops}
          savedCodeOf={savedCodeOf}
          isBusy={isBusy}
          onSave={(drop) => void save(drop)}
        />
        <section id="daily" className="promo-section promo-daily">
          <CheckInCardIsland checkIn={mine?.checkIn} isOpen={isOpen} isBusy={isBusy} onCheckIn={() => void checkIn()} />
          <LuckyWheelIsland
            prizes={wheelPrizes.map(prizeText)}
            isOpen={isOpen}
            isDone={mine?.spunToday ?? false}
            isBusy={isBusy}
            onSpin={() => take(() => answerOf(visitorApi().POST('/api/v1/promotions/wheel')))}
            onLanded={showPrize}
          />
        </section>
        <MissionListIsland
          missions={missions}
          mine={mine?.missions}
          isOpen={isOpen}
          isBusy={isBusy}
          onClaim={({ key }) => void claimMission(key)}
        />
        <section id="tiers" className="promo-section">
          <header className="promo-section-head">
            <div>
              <h2>{t('tiersTitle')}</h2>
              <p>{t('tiersText')}</p>
            </div>
          </header>
          <TierTable current={mine?.member.tier.name} />
          <p className="promo-footnote">{t('rules')}</p>
        </section>
      </div>
    </div>
  );
};
