import { MEMBER_TIERS, WHEEL_SPIN_COST_POINTS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { ProductImage } from '@/components/product/product-image';
import { PromoIcon, type PromoIconName } from '@/components/icons/promo-icon';
import type { IShowcasePhoto } from '@/features/showcase/utils/showcase-photos';
import { Link } from '@/i18n/navigation';
import { CHECK_IN_POINTS, type MyPromotions } from '../utils/promotions';

const SECTIONS = ['vouchers', 'daily', 'referral', 'missions', 'tiers'] as const;

export interface IPromotionsHeroProps {
  /** What is worth doing today. */
  readonly children?: ReactNode;
  /** The card of the member, or the way to become one. */
  readonly aside?: ReactNode;
  /** False when the page could not load the sections below. */
  readonly hasAnchors?: boolean;
}

export const PromotionsHero = ({ children, aside, hasAnchors = true }: IPromotionsHeroProps) => {
  const t = useTranslations('promotions');
  return (
    <section className="promo-hero" aria-labelledby="promo-title">
      <div className="promo-hero-inner">
        <div className="promo-hero-copy">
          <h1 id="promo-title">{t('title')}</h1>
          <p>{t('intro')}</p>
          {children}
        </div>
        {aside}
      </div>
      {hasAnchors ? (
        <div className="promo-hero-inner">
          <nav className="promo-anchors" aria-label={t('sections')}>
            {SECTIONS.map((section) => (
              <a key={section} href={`#${section}`}>
                {t(`nav.${section}`)}
              </a>
            ))}
          </nav>
        </div>
      ) : null}
    </section>
  );
};

interface ITodayLinkProps {
  readonly href: string;
  readonly icon: PromoIconName;
  readonly title: string;
  readonly text: string;
  readonly isDone?: boolean;
}

const TodayLink = ({ href, icon, title, text, isDone = false }: ITodayLinkProps) => (
  <li className={isDone ? 'is-done' : ''}>
    <a href={href}>
      <span className="promo-today-icon">
        <PromoIcon name={isDone ? 'check' : icon} size={20} />
      </span>
      <strong>{title}</strong>
      <small>{text}</small>
      <PromoIcon name="arrow" size={16} className="promo-today-go" />
    </a>
  </li>
);

export interface ITodayListProps {
  /** `undefined` for a guest. */
  readonly mine: Pick<MyPromotions, 'checkIn' | 'spunToday'> | undefined;
  readonly isWheelOpen: boolean;
  /** The vouchers this visitor can still save. */
  readonly openCount: number;
}

export const TodayList = ({ mine, isWheelOpen, openCount }: ITodayListProps) => {
  const t = useTranslations('promotions');
  const checkIn = mine?.checkIn;
  return (
    <ul className="promo-today" aria-label={t('todayTitle')}>
      <TodayLink
        href="#daily"
        icon="calendar"
        isDone={checkIn?.doneToday ?? false}
        title={t('checkinTitle')}
        text={
          checkIn?.doneToday
            ? t('checkedInStreak', { streak: checkIn.streak })
            : t('checkinNow', { points: checkIn?.nextReward.points ?? CHECK_IN_POINTS[0] })
        }
      />
      {isWheelOpen ? (
        <TodayLink
          href="#daily"
          icon="wheel"
          isDone={mine?.spunToday ?? false}
          title={t('wheelTitle')}
          text={mine?.spunToday ? t('spunToday') : t('wheelReady', { cost: WHEEL_SPIN_COST_POINTS })}
        />
      ) : null}
      <TodayLink
        href="#vouchers"
        icon="ticket"
        title={t('dropsTitle')}
        text={t('openVouchers', { count: openCount })}
      />
    </ul>
  );
};

/** For a guest: what a member gets, and the way to sign in. */
export const JoinCard = ({ photo }: { readonly photo: IShowcasePhoto | undefined }) => {
  const t = useTranslations('promotions');
  const tTiers = useTranslations('tiers');
  return (
    <div className="promo-hero-aside promo-join">
      <div className="promo-join-scene" aria-hidden="true">
        {photo ? (
          <span className="promo-join-photo">
            <ProductImage src={photo.src} alt="" sizes="(min-width: 1100px) 38vw, 100vw" className="object-cover" />
          </span>
        ) : null}
        <span className="member-object">
          <span className="member-object-head">
            <span className="member-object-mark" />
            <span className="member-object-brand">Model Universe</span>
          </span>
          <span className="member-object-label">{t('memberCardLabel')}</span>
          <span className="member-object-tiers">
            {MEMBER_TIERS.map(({ name }) => (
              <i key={name} className={`tier-${name.toLowerCase()}`} />
            ))}
          </span>
        </span>
      </div>
      <h2>{t('joinTitle')}</h2>
      <p>{t('joinText')}</p>
      <ol className="promo-join-tiers" aria-label={t('tiersTitle')}>
        {MEMBER_TIERS.map(({ name }) => (
          <li key={name} className={`tier-${name.toLowerCase()}`}>
            {tTiers(name)}
          </li>
        ))}
      </ol>
      <Link href="/auth/signin?redirect=/uu-dai" className="promo-button">
        {t('signIn')}
        <PromoIcon name="arrow" size={18} />
      </Link>
    </div>
  );
};
