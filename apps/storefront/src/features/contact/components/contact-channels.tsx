import { ContactIcon } from '@/components/contact-icon';
import { LineIcon } from '@/components/line-icon';
import type { Locale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { CONTACT } from '@/lib/contact';
import { CopyButtonIsland } from '../islands/copy-button.island';

export const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' } as const;

const QUICK = [
  { key: 'phone', href: CONTACT.tel, iconSize: 20, title: 'callHotline', short: 'quickShortCall' },
  { key: 'zalo', href: CONTACT.zalo, iconSize: 44, title: 'chatZalo', short: 'quickShortZalo' },
  { key: 'messenger', href: CONTACT.messenger, iconSize: 44, title: 'chatMessenger', short: 'quickShortMessenger' },
] as const;

/** The three fastest ways to the shop, first on the page. */
export const QuickChannels = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'contactHub');
  const notes = { phone: CONTACT.phoneDisplay, zalo: t('fastestReply'), messenger: 'Model Universe' };
  return (
    <ul className="ch-quick">
      {QUICK.map(({ key, href, iconSize, title, short }) => (
        <li key={key}>
          <a className={`ch-quick-item is-${key}`} href={href} {...(key === 'phone' ? {} : NEW_TAB)}>
            <span className="ch-quick-icon" aria-hidden="true">
              <ContactIcon name={key} size={iconSize} />
            </span>
            <span className="ch-quick-text">
              <strong>
                <span className="ch-quick-long">{t(title)}</span>
                <span className="ch-quick-short">{t(short)}</span>
              </strong>
              <small>{notes[key]}</small>
            </span>
            <LineIcon name="arrow" size={18} />
          </a>
        </li>
      ))}
    </ul>
  );
};

const MAILBOXES = ['supportEmail', 'email'] as const;

export const OtherChannels = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'contactHub');
  return (
    <section className="ch-card" aria-labelledby="contact-channels">
      <h2 id="contact-channels" className="ch-card-title">
        {t('otherChannels')}
      </h2>
      <ul className="ch-channel-list">
        <li className="ch-channel">
          <span className="ch-channel-icon">
            <ContactIcon name="tiktok" size={36} />
          </span>
          <a className="ch-channel-body" href={CONTACT.tiktok} {...NEW_TAB}>
            <small>{t('tiktok')}</small>
            <strong>{CONTACT.tiktokHandle}</strong>
            <span>{t('tiktokNote')}</span>
          </a>
        </li>
        {MAILBOXES.map((key) => (
          <li key={key} className="ch-channel">
            <span className="ch-channel-icon is-line">
              <ContactIcon name="mail" size={18} />
            </span>
            <a className="ch-channel-body" href={`mailto:${CONTACT[key]}`}>
              <small>{t(key)}</small>
              <strong>{CONTACT[key]}</strong>
              <span>{t(`${key}Note`)}</span>
            </a>
            <CopyButtonIsland value={CONTACT[key]} />
          </li>
        ))}
      </ul>
    </section>
  );
};
