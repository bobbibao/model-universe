import { Badge, Breadcrumb, Button, Icon } from '@mu/ui';
import { getTranslations } from 'next-intl/server';
import { localizePath, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { ChannelMark } from '@/features/shell/components/channel-mark';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/contact';
import { OTHER_CHANNELS, QUICK_CHANNELS } from '../data';
import { CopyButtonIsland } from '../islands/copy-button.island';
import { ContactFormIsland, ShopStatusBadgeIsland } from '../islands/contact-form.island';

export interface IContactViewProps {
  readonly locale: Locale;
}

export const ContactView = async ({ locale }: IContactViewProps) => {
  const [tStudio, tContact] = await Promise.all([
    getTranslations({ locale, namespace: 'studioContent' }),
    getTranslations({ locale, namespace: 'contactHub' }),
  ]);
  const tCrumb = textsFor(locale, 'crumbs');

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        ariaLabel={tCrumb('label')}
        items={[{ label: tCrumb('home'), href: localizePath(locale, '/') }, { label: tCrumb('contact') }]}
        className="mb-5"
      />

      <section
        className="grid grid-cols-1 gap-8 rounded-panel bg-navy-950 p-7 text-cream lg:grid-cols-[1.1fr_1fr] lg:p-10"
        aria-labelledby="contact-title"
      >
        <div>
          <Badge tone="gold" appearance="soft" size="sm">
            {tContact('eyebrow')}
          </Badge>
          <h1 id="contact-title" className="mt-4 text-title-xl font-semibold tracking-tight text-white">
            {tContact('heroTitle')}
          </h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-navy-300">{tContact('heroIntro')}</p>
          <ShopStatusBadgeIsland
            openNowLabel={tContact('openNow')}
            closedNowLabel={tContact('closedNow')}
            hoursLabel={tContact('openHours', { hours: CONTACT.hours })}
          />
        </div>

        <ul className="space-y-3">
          {QUICK_CHANNELS.map((channel) => (
            <li key={channel.key}>
              <a
                href={channel.href}
                target={channel.isExternal ? '_blank' : undefined}
                rel={channel.isExternal ? 'noopener noreferrer' : undefined}
                className="flex min-h-16 items-center justify-between gap-4 rounded-card border border-white/15 bg-navy-900/75 px-5 py-3.5 text-white transition-colors hover:border-brand-glow hover:bg-navy-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow"
              >
                <span className="flex items-center gap-3.5">
                  {channel.mark ? (
                    <ChannelMark name={channel.mark} size={40} />
                  ) : (
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-brand-ink">
                      <Icon name="phone" size={18} />
                    </span>
                  )}
                  <span className="flex flex-col">
                    <strong className="text-sm font-semibold">{tContact(channel.titleKey)}</strong>
                    <small className="text-xs text-navy-300">
                      {channel.noteKey ? tContact(channel.noteKey) : channel.noteText}
                    </small>
                  </span>
                </span>
                <Icon name="arrow" size={18} className="text-brand-glow" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10" aria-labelledby="contact-topics-heading">
        <h2 id="contact-topics-heading" className="text-title-md font-semibold text-navy-950">
          {tContact('channelsTitle')}
        </h2>
        <p className="mt-1.5 text-sm text-muted">{tContact('channelsIntro')}</p>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <article className="flex flex-col justify-between rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm">
            <div>
              <Icon name="spark" size={20} className="text-brand" />
              <h3 className="mt-3 text-base font-semibold text-navy-950">{tContact('topicAdviceTitle')}</h3>
              <p className="mt-1.5 text-sm text-muted">{tContact('topicAdviceText')}</p>
            </div>
            <a
              href={CONTACT.zalo}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline"
            >
              {tContact('chatZalo')} →
            </a>
          </article>

          <article className="flex flex-col justify-between rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm">
            <div>
              <Icon name="truck" size={20} className="text-brand" />
              <h3 className="mt-3 text-base font-semibold text-navy-950">{tContact('topicOrderTitle')}</h3>
              <p className="mt-1.5 text-sm text-muted">{tContact('topicOrderText')}</p>
            </div>
            <Link
              href="/order-history"
              className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline"
            >
              {tContact('topicOrderAction')} →
            </Link>
          </article>

          <article className="flex flex-col justify-between rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm">
            <div>
              <Icon name="exchange" size={20} className="text-brand" />
              <h3 className="mt-3 text-base font-semibold text-navy-950">{tContact('topicServiceTitle')}</h3>
              <p className="mt-1.5 text-sm text-muted">{tContact('topicServiceText')}</p>
            </div>
            <Link
              href="/services/sell"
              className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline"
            >
              {tContact('topicServiceAction')} →
            </Link>
          </article>

          <article className="flex flex-col justify-between rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm">
            <div>
              <Icon name="users" size={20} className="text-brand" />
              <h3 className="mt-3 text-base font-semibold text-navy-950">{tContact('topicPartnerTitle')}</h3>
              <p className="mt-1.5 text-sm text-muted">{tContact('topicPartnerText')}</p>
            </div>
            <a
              href={`mailto:${CONTACT.email}`}
              className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline"
            >
              {CONTACT.email} →
            </a>
          </article>
        </div>
      </section>

      <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.15fr]">
        <div className="space-y-6">
          <section
            className="rounded-panel border border-ivory-line bg-surface p-6 shadow-mu-sm"
            aria-labelledby="contact-showroom"
          >
            <h2 id="contact-showroom" className="text-title-sm font-semibold text-navy-950">
              {tContact('showroomTitle')}
            </h2>
            <a
              href={CONTACT.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-base font-medium text-ink hover:text-brand hover:underline"
            >
              {tContact('addressLine')}
            </a>
            <p className="mt-2 flex items-center gap-2 text-sm text-muted">
              <Icon name="clock" size={16} />
              <span>{tContact('hoursValue', { hours: CONTACT.hours })}</span>
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted">{tContact('visitNote')}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button asChild variant="primary">
                <a href={CONTACT.mapsUrl} target="_blank" rel="noopener noreferrer">
                  <Icon name="pin" size={16} />
                  {tContact('directions')}
                </a>
              </Button>
              <Button asChild variant="secondary">
                <a href={CONTACT.tel}>
                  <Icon name="phone" size={16} />
                  {tContact('call')} {CONTACT.phoneDisplay}
                </a>
              </Button>
            </div>
          </section>

          <section
            className="rounded-panel border border-ivory-line bg-surface p-6 shadow-mu-sm"
            aria-labelledby="contact-other-channels"
          >
            <h2 id="contact-other-channels" className="text-title-xsm font-semibold text-navy-950">
              {tContact('otherChannels')}
            </h2>
            <PageTexts locale={locale} namespaces={['contactHub']}>
              <ul className="mt-4 divide-y divide-ivory-line">
                {OTHER_CHANNELS.map((channel) => (
                  <li key={channel.key} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <a
                      href={channel.href}
                      target={channel.isExternal ? '_blank' : undefined}
                      rel={channel.isExternal ? 'noopener noreferrer' : undefined}
                      className="flex min-h-11 min-w-0 items-start gap-3 rounded-control transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    >
                      {channel.mark ? (
                        <ChannelMark name={channel.mark} size={20} />
                      ) : (
                        <Icon name="mail" size={18} className="mt-1 shrink-0 text-navy-700" />
                      )}
                      <span className="flex min-w-0 flex-col wrap-anywhere">
                        <small className="text-xs text-muted">{tContact(channel.labelKey)}</small>
                        <strong className="text-sm font-semibold text-ink">{channel.value}</strong>
                        <span className="text-xs text-muted">{tContact(channel.noteKey)}</span>
                      </span>
                    </a>
                    {channel.isExternal ? null : <CopyButtonIsland value={channel.value} />}
                  </li>
                ))}
              </ul>
            </PageTexts>
          </section>
        </div>

        <PageTexts locale={locale} namespaces={['refusals']}>
          <ContactFormIsland
            labels={{
              openNow: tContact('openNow'),
              closedNow: tContact('closedNow'),
              openHours: tContact('openHours', { hours: CONTACT.hours }),
              formTitle: tContact('formTitle'),
              formIntro: tContact('formIntro'),
              formTopic: tContact('formTopic'),
              topicLabels: {
                topicAdviceTitle: tContact('topicAdviceTitle'),
                topicOrderTitle: tContact('topicOrderTitle'),
                topicServiceTitle: tContact('topicServiceTitle'),
                topicPartnerTitle: tContact('topicPartnerTitle'),
                topicOther: tContact('topicOther'),
              },
              name: tStudio('name'),
              email: 'Email',
              phone: tStudio('phone'),
              company: tStudio('company'),
              optional: tStudio('optional'),
              message: tStudio('message'),
              messagePlaceholder: tContact('messagePlaceholder'),
              send: tStudio('send'),
              privacy: tContact('privacy'),
              thanks: tStudio('thanks'),
              reply: tStudio('reply'),
              viaMessenger: tStudio('viaMessenger'),
              sendAnother: tStudio('sendAnother'),
              nameError: tStudio('nameError'),
              emailError: tStudio('emailError'),
              messageError: tStudio('messageError', { count: 10 }),
            }}
          />
        </PageTexts>
      </div>
    </div>
  );
};
