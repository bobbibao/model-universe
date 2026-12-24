'use client';

import { Button } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { ChannelMark } from '@/features/shell/components/channel-mark';
import { Link } from '@/i18n/navigation';
import { CONTACT } from '@/lib/contact';

/** For a question that the page does not answer. */
export const ServiceHelp = () => {
  const t = useTranslations('serviceGuide');
  return (
    <aside className="rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm">
      <p className="font-semibold text-navy-950">{t('faqHelpTitle')}</p>
      <p className="mt-1 text-sm leading-6 text-muted">{t('faqHelpText', { hours: CONTACT.hours })}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button asChild size="sm" variant="secondary">
          <a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
            <ChannelMark name="zalo" size={20} />
            {t('guestZalo')}
          </a>
        </Button>
        <Button asChild size="sm" variant="secondary">
          <a href={CONTACT.tel}>{t('guestCall', { phone: CONTACT.phoneDisplay })}</a>
        </Button>
        <Button asChild size="sm" variant="ghost">
          <Link href="/contact">{t('faqContact')}</Link>
        </Button>
      </div>
    </aside>
  );
};
