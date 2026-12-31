import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { lockPageScroll } from '@/lib/dom/scroll-lock';
import '@/styles/components/store-dialog.css';

export interface IStoreDialogProps {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
  readonly width?: number;
  readonly className?: string;
}

/** A card in the middle of a wide screen, a sheet from the foot of a phone. Escape and the backdrop close it. */
export const StoreDialog = ({
  title,
  subtitle,
  onClose,
  children,
  footer,
  width = 560,
  className = '',
}: IStoreDialogProps) => {
  const t = useTranslations('common');
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const before = document.activeElement;
    if (!dialog.open) dialog.showModal();
    if (!dialog.contains(document.activeElement)) {
      dialog
        .querySelector<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex="0"]')
        ?.focus();
    }
    const unlock = lockPageScroll();
    return () => {
      unlock();
      if (dialog.open) dialog.close();
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`store-dialog ${className}`.trim()}
      style={{ '--store-dialog-width': `${width}px` } as CSSProperties}
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="store-dialog-head">
        <div>
          <h2 id={titleId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button type="button" className="store-dialog-close" aria-label={t('close')} onClick={onClose}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </header>
      <div className="store-dialog-body">{children}</div>
      {footer && <footer className="store-dialog-foot">{footer}</footer>}
    </dialog>
  );
};
