'use client';

import { Icon, type IconName, SlidingShelf } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { RewardDialogIsland } from '@/features/promotions/islands/reward-dialog.island';
import { VoucherTicketIsland } from '@/features/promotions/islands/voucher-ticket.island';
import type { Voucher } from '@/features/promotions/promotions';
import { useMyPromotions } from '@/features/promotions/use-my-promotions';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { renderShelfLink } from './product-shelf.island';

export interface IHomeOffersIslandProps {
  readonly vouchers: readonly Voucher[];
  /** The page of the sale that runs now. */
  readonly saleHref: string | undefined;
}

/** The short ways into the offers, and the vouchers of today. */
export const HomeOffersIsland = ({ vouchers, saleHref }: IHomeOffersIslandProps) => {
  const t = useTranslations('homeOffers');
  const { locale } = useShopFormat();
  const { mine, isBusy, save, savedCodeOf, reward, clearReward } = useMyPromotions();
  const doors: readonly { readonly icon: IconName; readonly label: string; readonly href: string }[] = [
    { icon: 'ticket', label: t('doorVouchers'), href: '/uu-dai#vouchers' },
    { icon: 'truck', label: t('doorFreeship'), href: '/uu-dai#vouchers' },
    { icon: 'calendar', label: t(mine?.checkIn.doneToday ? 'doorCheckedIn' : 'doorCheckin'), href: '/uu-dai#daily' },
    { icon: 'wheel', label: t('doorWheel'), href: '/uu-dai#daily' },
    { icon: 'bolt', label: t('doorFlash'), href: saleHref ?? '/uu-dai#sale' },
    { icon: 'crown', label: t('doorMember'), href: '/services/loyalty' },
  ];

  return (
    <>
      <nav aria-label={t('doors')} className="mu-wrap pt-4">
        <ul className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-6">
          {doors.map(({ icon, label, href }) => (
            <li key={icon}>
              <Link
                href={href}
                className="flex h-full min-h-20 flex-col items-center justify-center gap-2 rounded-card border border-ivory-line bg-surface p-3 text-center text-sm font-medium text-navy-950 shadow-mu-sm transition-colors hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <Icon name={icon} size={20} className="text-brand" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {vouchers.length === 0 ? null : (
        <SlidingShelf
          title={t('todayVouchers')}
          moreLabel={t('seeAll')}
          moreHref="/uu-dai#vouchers"
          renderLink={renderShelfLink}
          autoplayMs={3800}
          arrowPlacement="below"
          locale={locale}
          isLoop={vouchers.length > 3}
          slideBasis="min(100%, 23rem)"
          className="mu-wrap pt-12"
          itemKeys={vouchers.map(({ id }) => String(id))}
          items={vouchers.map((voucher) => (
            <VoucherTicketIsland
              key={voucher.id}
              voucher={voucher}
              savedCode={savedCodeOf(voucher)}
              isBusy={isBusy}
              onSave={({ id }) => void save(id)}
            />
          ))}
        />
      )}
      <RewardDialogIsland reward={reward} balance={mine?.member.available} onClose={clearReward} />
    </>
  );
};
