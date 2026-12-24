'use client';

import { Button, cn, Icon, useToast } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useId, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { useRequest } from '@/features/requests/use-request';
import { useSession } from '@/features/session/islands/session-provider.island';
import { signInPath } from '@/features/session/return-path';
import { useMember } from '@/features/session/use-member';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { TierTable } from '../components/tier-table';
import { type IReward, type MyPromotions, type Promotions, prizeTextOf, type Spin } from '../promotions';
import { CheckInCardIsland } from './check-in-card.island';
import { LuckyWheelIsland } from './lucky-wheel.island';
import { MissionListIsland } from './mission-list.island';
import { RewardDialogIsland } from './reward-dialog.island';
import { VoucherTicketIsland } from './voucher-ticket.island';

const FILTERS = ['all', 'discount', 'freeship'] as const;

interface ISectionProps {
  readonly id: string;
  readonly title: string;
  readonly intro: string;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}

const Section = ({ id, title, intro, action, children }: ISectionProps) => {
  const headingId = useId();
  return (
    <section id={id} aria-labelledby={headingId} className="mt-12 scroll-mt-28">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 id={headingId} className="text-title-md font-semibold text-navy-950">
            {title}
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">{intro}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
};

const MemberSummary = ({ member }: Pick<MyPromotions, 'member'>) => {
  const t = useTranslations('promotions');
  const tTiers = useTranslations('tiers');
  const { locale } = useShopFormat();
  const { available, tier, pending } = member;
  return (
    <div className="flex flex-wrap items-center gap-x-10 gap-y-3">
      <p className="text-sm text-muted">
        {t('tierColumn')}
        <strong className="block text-title-sm font-semibold text-navy-950">{tTiers(tier.name)}</strong>
      </p>
      <p className="text-sm text-muted">
        {t('available')}
        <strong className="block text-title-sm font-semibold text-navy-950 tabular-nums">
          {available.toLocaleString(locale)}
        </strong>
      </p>
      {pending.orders > 0 ? <p className="max-w-sm text-sm text-muted">{t('pending', { ...pending })}</p> : null}
      <Button asChild variant="secondary" className="sm:ml-auto">
        <Link href="/services/loyalty">{t('openWallet')}</Link>
      </Button>
    </div>
  );
};

export interface IPromotionsIslandProps {
  readonly promotions: Promotions;
}

/** The offers of the shop with what the signed-in member did, saved and can still get today. */
export const PromotionsIsland = ({ promotions }: IPromotionsIslandProps) => {
  const t = useTranslations('promotions');
  const { notify } = useToast();
  const { account, status } = useSession();
  const isMember = useMember();
  const problemText = useAccountProblem();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [isBusy, setIsBusy] = useState(false);
  const [reward, setReward] = useState<IReward>();
  const { loyaltyOpen: isOpen, standing, drops, wheelPrizes, missions } = promotions;
  const memberId = account?.id;

  const ask = useCallback(
    () => (memberId === undefined ? Promise.resolve(null) : answerOf(visitorApi().GET('/api/v1/promotions/mine'))),
    [memberId],
  );
  const { request, reload } = useRequest<MyPromotions | null>(ask);
  const mine = memberId === undefined ? undefined : (request ?? undefined);

  const prizeText = (label: string): string => {
    const prize = prizeTextOf(label);
    return prize ? t(prize.key, prize.values) : label;
  };

  /** One thing at a time; `null` when the shop refused it or nobody is signed in. */
  const take = async <TAnswer,>(send: () => Promise<TAnswer>): Promise<TAnswer | null> => {
    if (!isMember(t('signInFirst'))) return null;
    setIsBusy(true);
    try {
      return await send();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
      await reload();
      return null;
    } finally {
      setIsBusy(false);
    }
  };
  const give = async (got: IReward): Promise<void> => {
    setReward(got);
    await reload();
  };

  const checkIn = async (): Promise<void> => {
    const result = await take(() => answerOf(visitorApi().POST('/api/v1/promotions/checkin')));
    if (!result) return;
    const { day, points, couponCode: code } = result;
    await give({ title: t(code === null ? 'checkedInDay' : 'checkinGift', { day }), points, code });
  };

  const showPrize = ({ prize, label, couponCode }: Spin): void => {
    if (couponCode !== null) void give({ title: t('wheelWon', { prize: prizeText(label) }), code: couponCode });
    else if (prize.kind === 'points') void give({ title: t('wheelTitle'), points: prize.points });
    else {
      notify({ title: prizeText(label) });
      void reload();
    }
  };

  const claimMission = async (mission: Promotions['missions'][number]['key']): Promise<void> => {
    if (mission === 'share' && account && 'share' in navigator)
      await navigator.share({ title: 'Model Universe', url: globalThis.location.origin }).catch(() => undefined);
    const path = { mission };
    const result = await take(() =>
      answerOf(visitorApi().POST('/api/v1/promotions/missions/{mission}', { params: { path } })),
    );
    if (result) await give({ title: t('missionDone'), points: result.points });
  };

  const save = async (couponId: number): Promise<void> => {
    const path = { couponId };
    const result = await take(() =>
      answerOf(visitorApi().POST('/api/v1/promotions/vouchers/{couponId}/claim', { params: { path } })),
    );
    if (result) await give({ title: t('savedTitle'), code: result.code });
  };

  const shown = [...standing, ...drops].filter(({ benefitType }) => filter === 'all' || benefitType === filter);
  const claimedCount = mine?.missions.filter(({ claimed: isClaimed }) => isClaimed).length ?? 0;

  return (
    <>
      <div className="mt-6 rounded-panel border border-ivory-line bg-surface p-5 shadow-mu-sm sm:p-6">
        {mine ? (
          <MemberSummary member={mine.member} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-navy-950">{t(status === 'signed-in' ? 'loading' : 'joinTitle')}</p>
              <p className="mt-1 text-sm leading-6 text-muted">{t('joinText')}</p>
            </div>
            {status === 'guest' ? (
              <Button asChild>
                <Link href={signInPath('/uu-dai')}>{t('signIn')}</Link>
              </Button>
            ) : null}
          </div>
        )}
      </div>

      <Section
        id="vouchers"
        title={t('dropsTitle')}
        intro={t('dropsText')}
        action={
          <div role="group" aria-label={t('filterLabel')} className="flex gap-1 rounded-control bg-fill p-1">
            {FILTERS.map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={filter === kind}
                onClick={() => {
                  setFilter(kind);
                }}
                className={cn(
                  'min-h-11 cursor-pointer rounded-[8px] px-3.5 text-sm font-medium transition-colors',
                  filter === kind ? 'bg-surface font-semibold text-ink shadow-mu-sm' : 'text-ink-muted hover:text-ink',
                )}
              >
                {t(`filter.${kind}`)}
              </button>
            ))}
          </div>
        }
      >
        {shown.length === 0 ? <p className="text-sm text-muted">{t('noDrops')}</p> : null}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((voucher) => (
            <VoucherTicketIsland
              key={voucher.id}
              voucher={voucher}
              savedCode={mine?.saved.find(({ couponId }) => couponId === voucher.id)?.code}
              isBusy={isBusy}
              onSave={({ id }) => void save(id)}
            />
          ))}
        </div>
      </Section>

      <Section id="daily" title={t('dailyTitle')} intro={t('dailyText')}>
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
          <CheckInCardIsland checkIn={mine?.checkIn} isOpen={isOpen} isBusy={isBusy} onCheckIn={() => void checkIn()} />
          <LuckyWheelIsland
            prizes={wheelPrizes.map(prizeText)}
            isOpen={isOpen}
            isDone={mine?.spunToday ?? false}
            isBusy={isBusy}
            onSpin={() => take(() => answerOf(visitorApi().POST('/api/v1/promotions/wheel')))}
            onLanded={showPrize}
          />
        </div>
      </Section>

      <Section
        id="missions"
        title={t('missionsTitle')}
        intro={t('missionsText')}
        action={
          mine ? (
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
              <Icon name="check" size={16} className="text-brand" />
              {t('missionsDone', { done: claimedCount, total: missions.length })}
            </p>
          ) : null
        }
      >
        <MissionListIsland
          missions={missions}
          mine={mine?.missions}
          isOpen={isOpen}
          isBusy={isBusy}
          onClaim={({ key }) => void claimMission(key)}
        />
      </Section>

      <Section id="tiers" title={t('tiersTitle')} intro={t('tiersText')}>
        <TierTable current={mine?.member.tier.name} />
        <p className="mt-4 text-sm leading-6 text-muted">{t('rules')}</p>
      </Section>

      <RewardDialogIsland
        reward={reward}
        balance={mine?.member.available}
        onClose={() => {
          setReward(undefined);
        }}
      />
    </>
  );
};
