'use client';

import { useTranslations } from 'next-intl';
import { Carousel } from '@/components/carousel';
import { PromoIcon, type PromoIconName } from '@/components/promo-icon';
import { VoucherTicketIsland } from '@/features/promotions/islands/voucher-ticket.island';
import type { Voucher } from '@/features/promotions/promotions';
import { useMyPromotions } from '@/features/promotions/use-my-promotions';
import { Link } from '@/i18n/navigation';

const AUTOPLAY_MS = 3800;
const LOOPS_FROM = 4;

export interface IHomeOffersIslandProps {
  readonly vouchers: readonly Voucher[];
  /** The page of the sale that runs now. */
  readonly saleHref: string | undefined;
}

/** The short ways into the offers, and the vouchers of today. */
export const HomeOffersIsland = ({ vouchers, saleHref }: IHomeOffersIslandProps) => {
  const t = useTranslations('homePromotions');
  const { mine, isBusy, save, savedCodeOf } = useMyPromotions();
  const doors: readonly { readonly icon: PromoIconName; readonly label: string; readonly href: string }[] = [
    { icon: 'ticket', label: t('doorVouchers'), href: '/uu-dai#vouchers' },
    { icon: 'truck', label: t('doorFreeship'), href: '/uu-dai#vouchers' },
    { icon: 'calendar', label: t(mine?.checkIn.doneToday ? 'doorCheckedIn' : 'doorCheckin'), href: '/uu-dai#daily' },
    { icon: 'wheel', label: t('doorWheel'), href: '/uu-dai#daily' },
    { icon: 'bolt', label: t('doorFlash'), href: saleHref ?? '/uu-dai#sale' },
    { icon: 'crown', label: t('doorMember'), href: '/services/loyalty' },
  ];

  return (
    <>
      <nav className="home-doors" aria-label={t('doors')}>
        {doors.map(({ icon, label, href }) => (
          <Link key={icon} href={href} className="home-door">
            <PromoIcon name={icon} size={18} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      {vouchers.length === 0 ? null : (
        <div className="home-vouchers">
          <header>
            <h2>{t('todayVouchers')}</h2>
            <Link href="/uu-dai#vouchers">
              {t('seeAll')} <PromoIcon name="arrow" size={14} />
            </Link>
          </header>
          <Carousel
            label={t('todayVouchers')}
            className="voucher-carousel"
            autoplayMs={AUTOPLAY_MS}
            isLoop={vouchers.length >= LOOPS_FROM}
            hasDots={false}
          >
            {vouchers.map((voucher) => (
              <VoucherTicketIsland
                key={voucher.id}
                voucher={voucher}
                savedCode={savedCodeOf(voucher)}
                isBusy={isBusy}
                onSave={(drop) => void save(drop)}
              />
            ))}
          </Carousel>
        </div>
      )}
    </>
  );
};
