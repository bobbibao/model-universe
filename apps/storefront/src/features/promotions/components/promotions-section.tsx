'use client';

import { WHEEL_SPIN_COST_POINTS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useToast } from '@/components/feedback/toast';
import { useSession } from '@/features/session/components/session-provider';
import type { IShowcasePhoto } from '@/features/showcase/utils/showcase-photos';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { MemberCard } from './member-card';
import { JoinCard, PromotionsHero, TodayList } from './promotions-hero';
import { TierTable } from './tier-table';
import { type Promotions, prizeTextOf, type Spin } from '../utils/promotions';
import { useMyPromotions } from '../hooks/use-my-promotions';
import { CheckInCard } from './check-in-card';
import { LuckyWheel } from './lucky-wheel';
import { MissionList } from './mission-list';
import { ReferralCard } from './referral-card';
import { VoucherList } from './voucher-list';

export interface IPromotionsSectionProps {
  readonly promotions: Promotions;
  readonly photo: IShowcasePhoto | undefined;
}

/** The offers of the shop with what the signed-in member did, saved and can still get today. */
export const PromotionsSection = ({ promotions, photo }: IPromotionsSectionProps) => {
  const t = useTranslations('promotions');
  const tCommon = useTranslations('common');
  const tReward = useTranslations('rewardCelebration');
  const { notify } = useToast();
  const { account, status } = useSession();
  const { mine, loadError, isBusy, take, give, save, savedCodeOf, reload } = useMyPromotions();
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
    else if (prize.kind === 'points')
      give({ title: tReward('wheelPoints'), points: prize.points }, WHEEL_SPIN_COST_POINTS);
    else {
      notify({ title: t('wheelWon', { prize: text }) });
      void reload();
    }
  };

  const claimMission = async (mission: Promotions['missions'][number]['key']): Promise<void> => {
    const path = { mission };
    const result = await take(() =>
      answerOf(visitorApi().POST('/api/v1/promotions/missions/{mission}', { params: { path } })),
    );
    if (result) give({ title: tReward('missionTitle'), points: result.points });
  };

  const enterCode = async (code: string): Promise<void> => {
    const result = await take(() => answerOf(visitorApi().POST('/api/v1/promotions/referral', { body: { code } })));
    if (result) give({ title: tReward('referralTitle'), points: result.points });
  };

  const aside = () => {
    if (mine)
      return (
        <div className="promo-hero-aside">
          <MemberCard member={mine.member} />
        </div>
      );
    if (loadError !== undefined)
      return (
        <div className="promo-hero-aside promo-card" role="alert">
          <p>{loadError}</p>
          <button
            type="button"
            className="promo-button"
            onClick={() => {
              void reload();
            }}
          >
            {tCommon('retry')}
          </button>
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
        <TodayList mine={mine} isWheelOpen={wheelPrizes.length > 0} openCount={openCount} />
      </PromotionsHero>
      <div className="promo-page">
        <VoucherList
          standing={standing}
          drops={drops}
          savedCodeOf={savedCodeOf}
          isBusy={isBusy}
          onSave={(drop) => void save(drop)}
        />
        <section id="daily" className="promo-section promo-daily">
          <CheckInCard checkIn={mine?.checkIn} isOpen={isOpen} isBusy={isBusy} onCheckIn={() => void checkIn()} />
          <LuckyWheel
            prizes={wheelPrizes.map(({ id, label }) => ({ id, label: prizeText(label) }))}
            isOpen={isOpen}
            available={mine?.member.available}
            isDone={mine?.spunToday ?? false}
            isBusy={isBusy}
            onSpin={() => take(() => answerOf(visitorApi().POST('/api/v1/promotions/wheel')))}
            onLanded={showPrize}
          />
        </section>
        <ReferralCard
          referral={mine?.referral}
          isLoading={!mine && loadError === undefined && (account !== null || status === 'loading')}
          loadError={loadError}
          isBusy={isBusy}
          onEnter={(code) => void enterCode(code)}
          onRetry={() => {
            void reload();
          }}
        />
        <MissionList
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
