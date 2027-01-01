import type { IFreeShippingTier } from '@mu/domain';
import { PromoIcon } from '@/components/icons/promo-icon';
import { getAnnouncementItems } from '@/features/shell/utils/data';
import type { Locale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';

interface IAnnouncementTickerProps {
  readonly locale: Locale;
  readonly freeShipping: readonly IFreeShippingTier[];
}

/** A strip with the standing promises of the shop that moves by itself; it stands still under the pointer. */
export const AnnouncementTicker = ({ locale, freeShipping }: IAnnouncementTickerProps) => {
  const t = textsFor(locale, 'homePage');
  const promises = getAnnouncementItems(locale, freeShipping).map(({ icon, text }) => (
    <span key={text} className="ticker-item">
      <PromoIcon name={icon} size={15} />
      {text}
    </span>
  ));
  return (
    <div className="ticker" aria-label={t('promises')}>
      <div className="ticker-track">
        <div className="ticker-group">{promises}</div>
        <div className="ticker-group" aria-hidden="true">
          {promises}
        </div>
      </div>
    </div>
  );
};
