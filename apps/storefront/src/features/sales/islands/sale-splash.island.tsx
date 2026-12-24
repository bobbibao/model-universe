'use client';

import { Button, Icon, Image, Modal } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { hasOpenDialog } from '@/lib/open-dialog';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { SaleEvent } from '../data';
import { CountdownIsland } from './countdown.island';

/** Pages where somebody is busy, or where the sale is in front of them already. */
const HIDDEN_ON = /^\/(?:cart|thank-you|user-profile)(?:\/|$)|^\/(?:auth|su-kien)\//;
const SHOW_AFTER_MS = 1600;
const SHOWN_PRODUCTS = 3;

const seenKey = (eventId: number): string => `mu-sale-seen:${String(eventId)}`;
/** The day where the visitor is, such as 2026-12-24. */
const today = (): string => new Date().toLocaleDateString('en-CA');
/** Each sale is announced once a day on a device; without storage it is not, instead of on every page. */
const isSeen = (eventId: number): boolean => {
  try {
    return localStorage.getItem(seenKey(eventId)) === today();
  } catch {
    return true;
  }
};

/** The sale with the highest discount among those that run, have goods and were not announced today. */
const saleToAnnounce = (events: readonly SaleEvent[]): SaleEvent | undefined =>
  events
    .filter(
      ({ id, status, endsAt, products }) =>
        status === 'running' && products.length > 0 && Date.parse(endsAt) > Date.now() && !isSeen(id),
    )
    .toSorted((one, other) => other.maximumPercent - one.maximumPercent)[0];

interface IAnnouncementProps {
  readonly event: SaleEvent;
  readonly openedAt: string;
  readonly onClose: () => void;
}

const Announcement = ({ event, openedAt, onClose }: IAnnouncementProps) => {
  const t = useTranslations('saleSplash');
  const tSales = useTranslations('sales');
  const { money } = useShopFormat();
  const { id, title, description, endsAt, maximumPercent, products } = event;
  const shown = products.slice(0, SHOWN_PRODUCTS);
  const more = products.length - shown.length;

  return (
    <Modal
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      title={title}
      description={description === '' ? undefined : description}
      closeLabel={t('close')}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('later')}
          </Button>
          <Button asChild>
            <Link href={`/su-kien/${String(id)}`} onClick={onClose}>
              <Icon name="bolt" size={16} />
              {t('open')}
            </Link>
          </Button>
        </>
      }
    >
      <div className="rounded-card bg-navy-950 px-5 py-4 text-white">
        <p className="text-sm text-gold">{tSales('upTo')}</p>
        <p className="text-5xl font-semibold text-gold tabular-nums">{maximumPercent}%</p>
        <div className="mt-2">
          <CountdownIsland label={tSales('endsIn')} until={endsAt} renderedAt={openedAt} />
        </div>
      </div>
      <ul className="mt-4 grid grid-cols-3 gap-3">
        {shown.map((product) => (
          <li key={product.id}>
            <Link
              href={`/san-pham/${product.slug}`}
              onClick={onClose}
              className="block rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span className="relative block aspect-square overflow-hidden rounded-card border border-ivory-line bg-paper">
                <Image src={product.imageUrl} alt="" fit="contain" isFill sizes="160px" className="p-2" />
                <span className="absolute top-1 left-1 rounded-control bg-danger px-1.5 text-xs font-semibold text-white">
                  -{product.discountPercent}%
                </span>
              </span>
              <span className="mt-2 line-clamp-2 text-xs font-semibold wrap-anywhere text-navy-950">
                {product.name}
              </span>
              <span className="mt-1 block text-sm font-semibold text-danger tabular-nums">
                {money(product.salePriceVnd)}
              </span>
              <s className="block text-xs text-muted tabular-nums">{money(product.listPriceVnd)}</s>
            </Link>
          </li>
        ))}
      </ul>
      {more > 0 ? <p className="mt-3 text-center text-sm text-muted">{t('more', { count: more })}</p> : null}
    </Modal>
  );
};

/** Announces a running sale on the first visit of the day. */
export const SaleSplashIsland = () => {
  const isHidden = HIDDEN_ON.test(usePathname());
  const isAsked = useRef(false);
  const [shown, setShown] = useState<Pick<IAnnouncementProps, 'event' | 'openedAt'>>();

  useEffect(() => {
    if (isHidden || isAsked.current) return undefined;
    let isCurrent = true;
    const announce = async (): Promise<void> => {
      isAsked.current = true;
      const event = saleToAnnounce(await answerOf(visitorApi().GET('/api/v1/sales')));
      if (!isCurrent || !event || hasOpenDialog()) return;
      localStorage.setItem(seenKey(event.id), today());
      setShown({ event, openedAt: new Date().toISOString() });
    };
    const timer = setTimeout(() => {
      // Nobody misses an announcement.
      announce().catch(() => undefined);
    }, SHOW_AFTER_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [isHidden]);

  if (!shown) return null;
  return (
    <Announcement
      {...shown}
      onClose={() => {
        setShown(undefined);
      }}
    />
  );
};
