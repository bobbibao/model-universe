'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from '@/i18n/navigation';
import { hasOpenDialog } from '@/lib/open-dialog';
import { isMotionReduced } from '@/lib/use-count-up';
import { useOverlay } from '@/lib/use-overlay';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { SaleBurst } from '../components/sale-burst';
import type { SaleEvent } from '../data';
import { SaleCardIsland } from './sale-card.island';

/** Pages where somebody is busy, or where the sale is in front of them already. */
const HIDDEN_ON = /^\/(?:cart|thank-you|user-profile)(?:\/|$)|^\/(?:auth|su-kien)\//;
const SHOW_AFTER_MS = 1600;
const LEAVE_MS = 260;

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

/** Announces a running sale over the whole screen on the first visit of the day. */
export const SaleSplashIsland = () => {
  const isHidden = HIDDEN_ON.test(usePathname());
  const isAsked = useRef(false);
  const { content: event, isClosing, show, close } = useOverlay<SaleEvent>(LEAVE_MS);

  useEffect(() => {
    if (isHidden || isAsked.current) return undefined;
    let isCurrent = true;
    const announce = async (): Promise<void> => {
      isAsked.current = true;
      const next = saleToAnnounce(await answerOf(visitorApi().GET('/api/v1/sales')));
      if (!isCurrent || !next || hasOpenDialog()) return;
      localStorage.setItem(seenKey(next.id), today());
      show(next);
    };
    const timer = setTimeout(() => {
      // Nobody misses an announcement.
      announce().catch(() => undefined);
    }, SHOW_AFTER_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [isHidden, show]);

  if (!event) return null;
  return (
    <div
      className={`sale-fx${isClosing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-fx-title"
    >
      <div className="sale-fx-backdrop" onClick={close} />
      {isMotionReduced() ? null : <SaleBurst />}
      <SaleCardIsland event={event} onClose={close} />
    </div>
  );
};
