import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';
import { ContactIcon } from '@/components/icons/contact-icon';
import { LineIcon } from '@/components/icons/line-icon';
import { useCopy } from '@/hooks/use-copy';
import { CONTACT } from '@/lib/shop/contact';
import '../styles/contact.css';

const COPIED_MS = 1800;

export interface ICartContactHelpProps {
  /** The order in words; `null` while it is not known. */
  readonly message: string | null;
}

/** The order ready to send to the shop, and whom to ask when the checkout gets stuck. */
export const CartContactHelp = ({ message }: ICartContactHelpProps) => {
  const t = useTranslations('contactHub');
  const copy = useCopy();
  const titleId = useId();
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return undefined;
    const timer = setTimeout(() => {
      setIsCopied(false);
    }, COPIED_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isCopied]);

  return (
    <section className="ch-cart-help" aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{t('cartMessageTitle')}</h2>
        <a href={CONTACT.tel} aria-label={`${t('call')} ${CONTACT.phoneDisplay}`}>
          <ContactIcon name="phone" size={13} />
          {CONTACT.phoneDisplay}
        </a>
      </header>
      {message === null ? null : (
        <div className="ch-cart-message">
          {/* A quantity never stands alone on the next line. */}
          <p>{message.replaceAll(' × ', '\u00A0×\u00A0')}</p>
          <button
            type="button"
            className="ch-copy-message"
            data-copied={isCopied}
            aria-label={t('cartMessageCopy')}
            title={t('cartMessageCopy')}
            onClick={() => {
              copy(message, t('cartMessageCopied'), t('cartMessageFailed'), () => {
                setIsCopied(true);
              });
            }}
          >
            {isCopied ? <LineIcon name="check" size={14} /> : <ContactIcon name="copy" size={14} />}
          </button>
        </div>
      )}
      {/* A Zalo link opens the chat but has no documented way to carry a text: it is copied on the way. */}
      <a
        className="ch-cart-send mu-button mu-button-secondary"
        href={CONTACT.zalo}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          if (message !== null) copy(message, t('cartMessagePaste'), t('cartMessageFailed'));
        }}
      >
        <ContactIcon name="zalo" size={22} />
        {t(message === null ? 'zalo' : 'cartMessageSend')}
        <LineIcon name="arrow" size={16} />
      </a>
    </section>
  );
};
