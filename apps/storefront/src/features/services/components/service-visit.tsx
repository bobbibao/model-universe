import { ContactIcon } from '@/components/icons/contact-icon';
import { LineIcon } from '@/components/icons/line-icon';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/shop/contact';

/** Where to bring a kit: the showroom, its hours, and the ways there. */
export const ServiceVisit = ({ locale }: { readonly locale: string }) => {
  const t = textsFor(locale, 'serviceGuide');
  return (
    <section className="svc-visit" aria-labelledby="svc-visit-title">
      <span className="svc-visit-icon" aria-hidden="true">
        <ContactIcon name="pin" size={24} />
      </span>
      <div className="svc-visit-copy">
        <h2 id="svc-visit-title">{t('visitTitle')}</h2>
        <a className="svc-visit-address" href={CONTACT.mapsUrl} target="_blank" rel="noopener noreferrer">
          {textsFor(locale, 'contactHub')('addressLine')}
        </a>
        <dl className="svc-visit-facts">
          <div>
            <dt>
              <ContactIcon name="clock" size={16} />
              {t('visitHoursLabel')}
            </dt>
            <dd>{t('visitHoursValue', { hours: CONTACT.hours })}</dd>
          </div>
          <div>
            <dt>
              <ContactIcon name="phone" size={16} />
              {t('visitPhoneLabel')}
            </dt>
            <dd>
              <a href={CONTACT.tel}>{CONTACT.phoneDisplay}</a>
            </dd>
          </div>
        </dl>
      </div>
      <div className="svc-visit-actions">
        <a className="svx-button is-primary" href={CONTACT.mapsUrl} target="_blank" rel="noopener noreferrer">
          {t('visitDirections')}
          <LineIcon name="arrow" size={18} />
        </a>
        <a className="svx-button is-outline" href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
          <ContactIcon name="zalo" size={22} />
          {t('guestZalo')}
        </a>
        <a className="svx-button is-outline" href={CONTACT.tel}>
          <ContactIcon name="phone" size={18} />
          {t('guestCall', { phone: CONTACT.phoneDisplay })}
        </a>
      </div>
    </section>
  );
};
