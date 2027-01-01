import { BrandLogo } from '@/components/brand/brand-logo';
import { ContactIcon } from '@/components/icons/contact-icon';
import { Mascot } from '@/components/brand/mascot';
import { hasTags } from '@/features/consent/utils/tags';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/shop/contact';
import { getStorefrontEnv } from '@/lib/shop/env';
import { BackToTop, ConsentSettings } from './footer-buttons';
import '../styles/store-footer.css';

const OUTSIDE = { target: '_blank', rel: 'noopener noreferrer' } as const;
const SOCIALS = [
  { name: 'zalo', label: 'Zalo', href: CONTACT.zalo },
  { name: 'facebook', label: 'Facebook', href: CONTACT.facebook },
  { name: 'tiktok', label: 'TikTok', href: CONTACT.tiktok },
] as const;

export const StoreFooter = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'footer');
  const tNav = textsFor(locale, 'nav');
  const tServices = textsFor(locale, 'services');
  const tContact = textsFor(locale, 'contactHub');
  const { hasAssistant, tagIds } = getStorefrontEnv();

  return (
    <footer className="mu-footer sf">
      <div className="mu-wrap">
        <div className="sf-grid">
          <div className="sf-about">
            <div className="sf-brand-row">
              <BrandLogo className="sf-brand" />
              <Mascot variant="line" size={96} className="sf-mascot" />
            </div>
            <p>{t('description')}</p>
            <div className="sf-socials">
              {SOCIALS.map(({ name, label, href }) => (
                <a key={name} href={href} {...OUTSIDE} aria-label={label}>
                  <ContactIcon name={name} size={34} />
                </a>
              ))}
            </div>
          </div>

          <nav aria-labelledby="footer-shop">
            <h2 id="footer-shop">{tContact('footerShop')}</h2>
            <Link href="/cua-hang">{tNav('shop')}</Link>
            <Link href="/uu-dai">{tContact('footerOffers')}</Link>
            <Link href="/huong-dan">{tContact('footerGuides')}</Link>
            {hasAssistant ? <Link href="/assistant">{tNav('assistant')}</Link> : null}
            <Link href="/wishlist">{tNav('saved')}</Link>
          </nav>

          <nav aria-labelledby="footer-services">
            <h2 id="footer-services">{t('services')}</h2>
            <Link href="/reservations">{tNav('holds')}</Link>
            <Link href="/services/sell">{tServices('buyback')}</Link>
            <Link href="/services/trade">{tServices('trade')}</Link>
            <Link href="/services/pawn">{tServices('pawn')}</Link>
            <Link href="/services/loyalty">{tServices('loyalty')}</Link>
            <Link href="/services/partner">{tServices('partner')}</Link>
          </nav>

          <nav aria-labelledby="footer-support">
            <h2 id="footer-support">{tContact('footerSupport')}</h2>
            <Link href="/order-history">{tContact('footerOrders')}</Link>
            <Link href="/contact">{tNav('contact')}</Link>
            <Link href="/about">{tNav('about')}</Link>
          </nav>

          <address className="sf-contact" aria-labelledby="footer-contact">
            <h2 id="footer-contact">{tContact('footerContact')}</h2>
            <a href={CONTACT.tel}>
              <ContactIcon name="phone" size={16} />
              <span>
                <small>{tContact('hotline')}</small>
                {CONTACT.phoneDisplay}
              </span>
            </a>
            <a href={`mailto:${CONTACT.supportEmail}`}>
              <ContactIcon name="mail" size={16} />
              <span>
                <small>{tContact('supportEmail')}</small>
                {CONTACT.supportEmail}
              </span>
            </a>
            <a href={CONTACT.mapsUrl} {...OUTSIDE}>
              <ContactIcon name="pin" size={16} />
              <span>
                <small>{tContact('showroomTitle')}</small>
                {tContact('addressLine')}
              </span>
            </a>
            <p>
              <ContactIcon name="clock" size={16} />
              <span>
                <small>{tContact('hours')}</small>
                {tContact('hoursValue', { hours: CONTACT.hours })}
              </span>
            </p>
          </address>
        </div>

        <div className="sf-bottom">
          <div className="sf-payments">
            <span className="sf-payments-label">{tContact('footerPayments')}</span>
            <span className="sf-chip">{tContact('paymentTransfer')}</span>
            <span className="sf-chip">{tContact('paymentCod')}</span>
          </div>
          <div className="sf-legal">
            <span>
              © {new Date().getFullYear()} {t('copyright')}
            </span>
            {hasTags(tagIds) ? <ConsentSettings label={t('cookies')} /> : null}
            <BackToTop label={tContact('backToTop')} />
          </div>
        </div>
      </div>
    </footer>
  );
};
