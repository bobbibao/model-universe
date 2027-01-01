import { useTranslations } from 'next-intl';
import { LineIcon, type LineIconName } from '@/components/icons/line-icon';
import { CONTACT } from '@/lib/shop/contact';
import { useShownTime } from '@/hooks/use-shown-time';
import { type IOrderView, reportDeadlineOf } from '../utils/order';
import '../styles/unboxing-notice.css';

const STEPS: readonly { readonly key: 'before' | 'open' | 'check' | 'report'; readonly icon: LineIconName }[] = [
  { key: 'before', icon: 'box' },
  { key: 'open', icon: 'camera' },
  { key: 'check', icon: 'search' },
  { key: 'report', icon: 'shield' },
];

/** Where the shop helps after the time on the web is over, and before it. */
export const ShopChannels = ({ className = '' }: { readonly className?: string }) => (
  <p className={`shop-channels ${className}`}>
    <a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
      Zalo
    </a>
    <a href={CONTACT.messenger} target="_blank" rel="noopener noreferrer">
      Messenger
    </a>
    <a href={CONTACT.tel}>{CONTACT.phoneDisplay}</a>
  </p>
);

interface IUnboxingNoticeProps {
  readonly order: Pick<IOrderView, 'status' | 'deliveredAt' | 'returnWindowHours'>;
  readonly heading?: 'h2' | 'h3' | 'h4';
  /** Opens the form that asks for help; only for goods that have arrived. */
  readonly onReport?: (() => void) | undefined;
}

/** To film the opening of the parcel: without the film the shop cannot tell what was wrong or missing. */
export const UnboxingNotice = ({ order, heading: Heading = 'h2', onReport }: IUnboxingNoticeProps) => {
  const t = useTranslations('unboxing');
  const { short } = useShownTime();
  const deadline = order.status === 'DELIVERED' ? reportDeadlineOf(order) : null;
  return (
    <section className="unboxing-notice" aria-label={t('title')}>
      <header>
        <span className="unboxing-camera" aria-hidden="true">
          <LineIcon name="camera" size={30} />
        </span>
        <div>
          <p className="unboxing-kicker">{t('kicker')}</p>
          <Heading>{t(deadline === null ? 'title' : 'titleArrived')}</Heading>
          <p>{t('lead')}</p>
        </div>
      </header>
      <ol>
        {STEPS.map(({ key, icon }) => (
          <li key={key}>
            <LineIcon name={icon} size={22} />
            <strong>{t(`steps.${key}.title`)}</strong>
            <span>{t(`steps.${key}.text`, { hours: order.returnWindowHours })}</span>
          </li>
        ))}
      </ol>
      <footer>
        <p>{deadline === null ? t('later') : t('deadline', { time: short(deadline) })}</p>
        {deadline !== null && onReport ? (
          <button type="button" onClick={onReport}>
            {t('reportNow')}
          </button>
        ) : null}
        <ShopChannels />
      </footer>
    </section>
  );
};
