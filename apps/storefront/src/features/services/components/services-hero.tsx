import { ContactIcon } from '@/components/icons/contact-icon';
import { LineIcon } from '@/components/icons/line-icon';
import { ProductImage } from '@/components/product/product-image';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/shop/contact';
import type { IShowcasePhoto } from '@/features/showcase/utils/showcase-photos';

const PHOTOS = 3;

export interface IServicesHeroProps {
  readonly locale: string;
  /** Photos the shop took itself. Fewer than three are not shown. */
  readonly photos: readonly IShowcasePhoto[];
}

export const ServicesHero = ({ locale, photos }: IServicesHeroProps) => {
  const t = textsFor(locale, 'serviceGuide');
  return (
    <section className="svx-hero" aria-labelledby="services-title">
      <div className="mu-wrap svx-hero-grid">
        <div className="svx-hero-copy">
          <p className="svx-where">
            <ContactIcon name="pin" size={16} />
            {t('heroWhere')}
          </p>
          <h1 id="services-title">{t('heroTitle')}</h1>
          <p className="svx-lead">{t('heroIntro')}</p>
          <div className="svx-actions">
            <Link className="svx-button is-primary" href="/services/sell">
              {t('heroPrimary')}
              <LineIcon name="arrow" size={18} />
            </Link>
            <a className="svx-button is-outline" href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
              <ContactIcon name="zalo" size={22} />
              {t('heroSecondary')}
            </a>
          </div>
        </div>
        {photos.length >= PHOTOS ? (
          <div className="svx-gallery">
            {photos.slice(0, PHOTOS).map(({ src, alt, href }, index) => (
              <Link key={src} href={href} className={`svx-shot is-${String(index)}`} title={alt}>
                <ProductImage
                  src={src}
                  alt={alt}
                  priority={index === 0}
                  sizes="(min-width: 1024px) 26vw, 50vw"
                  className="object-cover"
                />
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
};
