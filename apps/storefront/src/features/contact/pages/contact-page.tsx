import { ContactIcon } from '@/components/icons/contact-icon';
import { LineIcon } from '@/components/icons/line-icon';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/shop/contact';
import { ContactForm } from '../components/contact-form';
import { ShopStatus } from '../components/shop-status';
import { NEW_TAB, OtherChannels, QuickChannels } from '../components/contact-channels';
import '@/features/contact/components/contact.css';

interface IContactPartProps {
  readonly locale: Locale;
}

const Topics = ({ locale }: IContactPartProps) => {
  const t = textsFor(locale, 'contactHub');
  return (
    <section className="ch-topics" aria-labelledby="contact-topics">
      <div className="ch-section-head">
        <h2 id="contact-topics">{t('channelsTitle')}</h2>
        <p>{t('channelsIntro')}</p>
      </div>
      <div className="ch-topic-grid">
        <article className="ch-topic">
          <span className="ch-topic-icon">
            <LineIcon name="spark" size={20} />
          </span>
          <h3>{t('topicAdviceTitle')}</h3>
          <p>{t('topicAdviceText')}</p>
          <a className="ch-topic-link" href={CONTACT.zalo} {...NEW_TAB}>
            {t('chatZalo')} →
          </a>
        </article>
        <article className="ch-topic">
          <span className="ch-topic-icon">
            <LineIcon name="truck" size={20} />
          </span>
          <h3>{t('topicOrderTitle')}</h3>
          <p>{t('topicOrderText')}</p>
          <div className="ch-topic-links">
            <Link className="ch-topic-link" href="/order-history">
              {t('topicOrderAction')} →
            </Link>
            <a className="ch-topic-link is-quiet" href={CONTACT.tel}>
              {t('call')} {CONTACT.phoneDisplay}
            </a>
          </div>
        </article>
        <article className="ch-topic">
          <span className="ch-topic-icon">
            <LineIcon name="exchange" size={20} />
          </span>
          <h3>{t('topicServiceTitle')}</h3>
          <p>{t('topicServiceText')}</p>
          <Link className="ch-topic-link" href="/services/sell">
            {t('topicServiceAction')} →
          </Link>
        </article>
        <article className="ch-topic">
          <span className="ch-topic-icon">
            <LineIcon name="users" size={20} />
          </span>
          <h3>{t('topicPartnerTitle')}</h3>
          <p>{t('topicPartnerText')}</p>
          <a className="ch-topic-link" href={`mailto:${CONTACT.email}`}>
            {CONTACT.email} →
          </a>
        </article>
      </div>
    </section>
  );
};

const Showroom = ({ locale }: IContactPartProps) => {
  const t = textsFor(locale, 'contactHub');
  return (
    <section className="ch-visit" aria-labelledby="contact-showroom">
      <h2 id="contact-showroom">{t('showroomTitle')}</h2>
      <a className="ch-visit-address" href={CONTACT.mapsUrl} {...NEW_TAB}>
        {t('addressLine')}
      </a>
      <p className="ch-visit-hours">
        <ContactIcon name="clock" size={16} />
        {t('hoursValue', { hours: CONTACT.hours })}
      </p>
      <p className="ch-visit-note">{t('visitNote')}</p>
      <div className="ch-visit-actions">
        <a className="ch-visit-button is-primary" href={CONTACT.mapsUrl} {...NEW_TAB}>
          <ContactIcon name="pin" size={18} />
          {t('directions')}
        </a>
        <a className="ch-visit-button" href={CONTACT.tel}>
          <ContactIcon name="phone" size={18} />
          {t('call')} {CONTACT.phoneDisplay}
        </a>
      </div>
    </section>
  );
};

export const ContactPage = ({ locale }: IContactPartProps) => {
  const t = textsFor(locale, 'contactHub');

  return (
    <PageTexts locale={locale} namespaces={['contactHub', 'refusals', 'studioContent']}>
      <div className="mu-wrap ch-page">
        <section className="ch-hero" aria-labelledby="contact-title">
          <div className="ch-hero-copy">
            <p className="ch-eyebrow">{t('eyebrow')}</p>
            <h1 id="contact-title">{t('heroTitle')}</h1>
            <p className="ch-hero-intro">{t('heroIntro')}</p>
            <ShopStatus />
          </div>
          <QuickChannels locale={locale} />
        </section>
        <Topics locale={locale} />
        <div className="ch-columns">
          <div className="ch-stack">
            <Showroom locale={locale} />
            <OtherChannels locale={locale} />
          </div>
          <section className="ch-card ch-form-card" aria-labelledby="contact-form">
            <h2 id="contact-form" className="ch-form-title">
              {t('formTitle')}
            </h2>
            <p className="ch-form-intro">{t('formIntro')}</p>
            <ContactForm />
          </section>
        </div>
      </div>
    </PageTexts>
  );
};
