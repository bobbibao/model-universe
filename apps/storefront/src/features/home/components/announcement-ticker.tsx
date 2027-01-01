import { PromoIcon } from '@/components/icons/promo-icon';
import { getAnnouncementItems } from '@/features/shell/utils/data';
import type { Locale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';

/** A strip with the standing promises of the shop that moves by itself; it stands still under the pointer. */
export const AnnouncementTicker = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'homePage');
  const promises = getAnnouncementItems(locale).map(({ icon, text }) => (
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
