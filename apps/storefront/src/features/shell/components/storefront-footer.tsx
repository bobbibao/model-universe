import {
  Badge,
  SiteFooter,
  type ISiteFooterColumn,
  type ISiteFooterContactItem,
  type ISiteFooterLinkProps,
  type ISiteFooterSocialLink,
} from '@mu/ui';
import { getTranslations } from 'next-intl/server';
import { ConsentSettingsIsland } from '@/features/consent/islands/consent-settings.island';
import { hasTags } from '@/features/consent/tags';
import { type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { CONTACT } from '@/lib/contact';
import { getStorefrontEnv } from '@/lib/env';
import { BackToTopIsland } from '../islands/back-to-top.island';
import { BrandWordmark } from './brand-wordmark';
import { ChannelMark } from './channel-mark';

export interface IStorefrontFooterProps {
  readonly locale: Locale;
}

export const StorefrontFooter = async ({ locale }: IStorefrontFooterProps) => {
  const [tFooter, tNav, tServices, tContact] = await Promise.all([
    getTranslations({ locale, namespace: 'footer' }),
    getTranslations({ locale, namespace: 'nav' }),
    getTranslations({ locale, namespace: 'services' }),
    getTranslations({ locale, namespace: 'contactHub' }),
  ]);

  const columns: readonly ISiteFooterColumn[] = [
    {
      key: 'shop',
      title: tContact('footerShop'),
      links: [
        { key: 'shop', label: tNav('shop'), href: '/cua-hang' },
        { key: 'offers', label: tContact('footerOffers'), href: '/uu-dai' },
        { key: 'guides', label: tContact('footerGuides'), href: '/huong-dan' },
        ...(getStorefrontEnv().hasAssistant
          ? [{ key: 'assistant', label: tNav('assistant'), href: '/assistant' }]
          : []),
        { key: 'saved', label: tNav('saved'), href: '/wishlist' },
      ],
    },
    {
      key: 'services',
      title: tFooter('services'),
      links: [
        { key: 'allServices', label: tNav('servicesShort'), href: '/services' },
        { key: 'reserve', label: tNav('holds'), href: '/services/reserve' },
        { key: 'sell', label: tServices('buyback'), href: '/services/sell' },
        { key: 'trade', label: tServices('trade'), href: '/services/trade' },
        { key: 'pawn', label: tServices('pawn'), href: '/services/pawn' },
        { key: 'loyalty', label: tServices('loyalty'), href: '/services/loyalty' },
        { key: 'partner', label: tServices('partner'), href: '/services/partner' },
      ],
    },
    {
      key: 'support',
      title: tContact('footerSupport'),
      links: [
        { key: 'orders', label: tContact('footerOrders'), href: '/order-history' },
        { key: 'contact', label: tNav('contact'), href: '/contact' },
        { key: 'about', label: tNav('about'), href: '/about' },
      ],
    },
  ];

  const contactItems: readonly ISiteFooterContactItem[] = [
    {
      key: 'hotline',
      label: tContact('hotline'),
      value: CONTACT.phoneDisplay,
      href: CONTACT.tel,
      iconName: 'phone',
    },
    {
      key: 'email',
      label: tContact('supportEmail'),
      value: CONTACT.supportEmail,
      href: `mailto:${CONTACT.supportEmail}`,
      iconName: 'mail',
    },
    {
      key: 'showroom',
      label: tContact('showroomTitle'),
      value: tContact('addressLine'),
      href: CONTACT.mapsUrl,
      iconName: 'pin',
      isExternal: true,
    },
    {
      key: 'hours',
      label: tContact('hours'),
      value: tContact('hoursValue', { hours: CONTACT.hours }),
      iconName: 'clock',
    },
  ];

  const socialLinks: readonly ISiteFooterSocialLink[] = [
    {
      key: 'zalo',
      label: 'Zalo',
      href: CONTACT.zalo,
      icon: <ChannelMark name="zalo" />,
      isExternal: true,
    },
    {
      key: 'facebook',
      label: 'Facebook',
      href: CONTACT.facebook,
      icon: <ChannelMark name="facebook" />,
      isExternal: true,
    },
    {
      key: 'tiktok',
      label: 'TikTok',
      href: CONTACT.tiktok,
      icon: <ChannelMark name="tiktok" />,
      isExternal: true,
    },
  ];

  const renderFooterLink = ({ href, className, children, target, rel, ariaLabel }: ISiteFooterLinkProps) => {
    if (target === '_blank' || href.startsWith('http') || href.startsWith('tel:') || href.startsWith('mailto:')) {
      return (
        <a href={href} className={className} target={target} rel={rel} aria-label={ariaLabel}>
          {children}
        </a>
      );
    }
    return (
      <Link href={href} className={className} aria-label={ariaLabel}>
        {children}
      </Link>
    );
  };

  return (
    <SiteFooter
      brand={<BrandWordmark />}
      tagline={tFooter('description')}
      contactItems={contactItems}
      socialLinks={socialLinks}
      columns={columns}
      renderLink={renderFooterLink}
      bottomStartSlot={
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-navy-300">{tContact('footerPayments')}</span>
          <Badge tone="navy" appearance="outline" className="border-white/20 text-cream">
            {tContact('paymentTransfer')}
          </Badge>
          <Badge tone="navy" appearance="outline" className="border-white/20 text-cream">
            {tContact('paymentCod')}
          </Badge>
        </div>
      }
      copyright={
        <span className="inline-flex flex-wrap items-center gap-3">
          <span>
            © {new Date().getFullYear()} {tFooter('copyright')}
          </span>
          {hasTags(getStorefrontEnv().tagIds) ? <ConsentSettingsIsland label={tFooter('cookies')} /> : null}
          <BackToTopIsland label={tContact('backToTop')} />
        </span>
      }
    />
  );
};
