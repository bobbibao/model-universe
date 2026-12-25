import { Badge, Breadcrumb, Button, Icon, Image } from '@mu/ui';
import { getTranslations } from 'next-intl/server';
import { localizePath, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import { OG_IMAGE } from '@/seo/metadata';
import { ABOUT_VALUES } from '../data';

export interface IAboutViewProps {
  readonly locale: Locale;
}

export const AboutView = async ({ locale }: IAboutViewProps) => {
  const t = await getTranslations({ locale, namespace: 'studioContent' });
  const tCrumb = textsFor(locale, 'crumbs');

  return (
    <section className="mu-wrap py-10">
      <Breadcrumb
        ariaLabel={tCrumb('label')}
        items={[{ label: tCrumb('home'), href: localizePath(locale, '/') }, { label: tCrumb('about') }]}
        className="mb-5"
      />

      <div className="grid grid-cols-1 items-center gap-8 rounded-panel border border-ivory-line bg-surface p-7 shadow-mu-sm lg:grid-cols-2 lg:p-10">
        <div>
          <Badge tone="brand" appearance="soft" size="sm">
            {t('aboutEyebrow')}
          </Badge>
          <h1 className="mt-4 text-title-xl font-semibold tracking-tight text-navy-950">{t('aboutTitle')}</h1>
          <p className="mt-4 text-base leading-relaxed text-muted">{t('aboutIntro')}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild variant="primary">
              <Link href="/cua-hang">
                {t('explore')}
                <Icon name="arrow" size={16} />
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/contact">{t('contact')}</Link>
            </Button>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-card border border-ivory-line bg-fill">
          <Image
            src={OG_IMAGE.path}
            alt="Model Universe showroom"
            aspectRatio="fourThree"
            fit="cover"
            isPriority
            className="w-full"
          />
          <span className="absolute right-3 bottom-3 rounded-control bg-navy-950/90 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-gold">
            BUILD · COLLECT · CONNECT
          </span>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
        {ABOUT_VALUES.map((item) => (
          <Link
            key={item.key}
            href={item.route}
            className="group flex flex-col justify-between rounded-card border border-ivory-line bg-surface p-6 shadow-mu-sm transition-all hover:border-brand hover:shadow-mu-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <div>
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-control bg-fill text-navy-900 group-hover:bg-brand-soft group-hover:text-brand">
                <Icon name={item.iconName} size={22} />
              </span>
              <h2 className="mt-4 text-title-xsm font-semibold text-navy-950">{t(`${item.key}Title`)}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{t(`${item.key}Intro`)}</p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-brand">
              <span>{t('explore')}</span>
              <Icon name="arrow" size={15} />
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-panel bg-navy-950 p-7 text-cream sm:flex-row sm:items-center">
        <h2 className="text-title-sm font-semibold text-white">{t('connectTitle')}</h2>
        <Button asChild variant="primary">
          <Link href="/contact">
            {t('contact')}
            <Icon name="arrow" size={16} />
          </Link>
        </Button>
      </div>
    </section>
  );
};
