import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { ContactIcon } from '@/components/icons/contact-icon';
import { LineIcon } from '@/components/icons/line-icon';
import { useCopy } from '@/hooks/use-copy';
import { CONTACT } from '@/lib/shop/contact';
import '../styles/contact.css';

const COPIED_MS = 1800;
const PREVIEW_LINES = 3;
const FALLBACK_LINE_HEIGHT_PX = 17.4;
const OVERFLOW_SLACK_PX = 2;

const hasOverflowLines = (text: string | null): boolean => text !== null && text.split('\n').length > PREVIEW_LINES;

export interface ICartContactHelpProps {
  /** The order in words; `null` while it is not known. */
  readonly message: string | null;
}

/** The order ready to send to the shop, and whom to ask when the checkout gets stuck. */
export const CartContactHelp = ({ message }: ICartContactHelpProps) => {
  const t = useTranslations('contactHub');
  const copy = useCopy();
  const titleId = useId();
  const messageId = useId();
  const bodyRef = useRef<HTMLParagraphElement>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    if (!isCopied) return undefined;
    const timer = setTimeout(() => {
      setIsCopied(false);
    }, COPIED_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isCopied]);

  useEffect(() => {
    const element = bodyRef.current;
    if (message === null || !element) {
      setIsOverflowing(false);
      return undefined;
    }

    const measure = (): void => {
      if (element.scrollHeight === 0) {
        setIsOverflowing(false);
        return;
      }
      const parsed = Number.parseFloat(getComputedStyle(element).lineHeight);
      const lineHeight = Number.isFinite(parsed) && parsed > 0 ? parsed : FALLBACK_LINE_HEIGHT_PX;
      setIsOverflowing(element.scrollHeight > lineHeight * PREVIEW_LINES + OVERFLOW_SLACK_PX);
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [message]);

  const isFoldable = hasOverflowLines(message) || isOverflowing;
  const isFolded = isFoldable && !isExpanded;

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
        <div className="ch-cart-message" data-folded={isFolded}>
          {/* A quantity never stands alone on the next line. */}
          <p id={messageId} ref={bodyRef}>
            {message.replaceAll(' × ', '\u00A0×\u00A0')}
          </p>
          {isFoldable ? (
            <button
              type="button"
              className="ch-toggle-message"
              aria-expanded={isExpanded}
              aria-controls={messageId}
              onClick={() => {
                setIsExpanded((open) => !open);
              }}
            >
              {t(isExpanded ? 'cartMessageLess' : 'cartMessageMore')}
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d={isExpanded ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ) : null}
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
