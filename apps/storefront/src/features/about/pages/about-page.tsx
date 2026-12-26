import { LineIcon } from '@/components/icons/line-icon';
import { ProductStage } from '@/components/product/product-stage';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';

const VALUES = [
  { key: 'collection', icon: 'box', route: '/cua-hang' },
  { key: 'condition', icon: 'shield', route: '/services/sell' },
  { key: 'community', icon: 'spark', route: '/services/loyalty' },
] as const;

export const AboutPage = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'studioContent');

  return (
    <section className="mu-wrap mu-section studio-about">
      <div className="studio-about-hero">
        <div>
          <p className="studio-kicker">{t('aboutEyebrow')}</p>
          <h1>{t('aboutTitle')}</h1>
          <p className="studio-hero-intro">{t('aboutIntro')}</p>
          <Link href="/cua-hang" className="mu-button mt-7">
            {t('explore')} <LineIcon name="arrow" size={18} />
          </Link>
        </div>
        <div className="studio-about-stage">
          <ProductStage
            src="/images/catalog/unicorn-ntd-front.webp"
            alt="RX-0 Gundam Unicorn"
            sizes="(min-width: 900px) 42vw, 90vw"
            priority
          />
          <span className="studio-about-stamp">BUILD · COLLECT · CONNECT</span>
        </div>
      </div>
      <div className="studio-about-values">
        {VALUES.map(({ key, icon, route }) => (
          <Link key={key} href={route}>
            <LineIcon name={icon} size={27} />
            <h2>{t(`${key}Title`)}</h2>
            <p>{t(`${key}Intro`)}</p>
            <span aria-hidden="true">↗</span>
          </Link>
        ))}
      </div>
      <div className="studio-about-contact">
        <h2>{t('connectTitle')}</h2>
        <Link href="/contact" className="mu-button-secondary">
          {t('contact')} ↗
        </Link>
      </div>
    </section>
  );
};
