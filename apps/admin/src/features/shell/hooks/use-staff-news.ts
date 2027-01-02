import { openLiveStream, type operations } from '@mu/api-client';
import { useToast } from '@mu/ui';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useLocation, useNavigate, useRevalidator } from 'react-router';
import { alertClock } from '../../alerts/utils/alert-clock';
import { alertMemory } from '../../alerts/utils/alert-memory';
import { agoText, markAlertsSeen } from '../../alerts/utils/open-alerts';
import { readAppearance } from '../../appearance/utils/appearance';
import { orderPath } from '../../orders/utils/order';
import { chime } from '../utils/chime';

type StaffNews =
  operations['AdminNotificationsController_streamAlerts_v1']['responses'][200]['content']['text/event-stream'];
type NewAlert = StaffNews['alerts'][number];

const STREAM_URL = '/api/v1/admin/notifications/alerts/stream';
const SHOWN_MS = 12_000;
/** A reminder stays longer: the first card was missed. */
const REMINDER_SHOWN_MS = 30_000;
const REMINDER_CHECK_MS = 15_000;
const MINUTE_MS = 60_000;
const NEW_ORDER = 'order_placed';
/** More than these at once become one card, because a fourth would push the first away unread. */
const MOST_CARDS = 3;
/** As many as the server names at once; there may be older ones then. */
const MOST_NAMED = 20;
const NOTHING: StaffNews = { openCount: 0, unseenCount: 0, newestId: 0, alerts: [] };
const SUMMARY_ID = 'alerts-together';
const cardId = (id: number): string => `alert-${id}`;

const shown = alertMemory('admin-alerts-shown');
const rung = alertMemory('admin-alerts-rung');
const cardClock = alertClock('admin-alerts-card-times');
const toneClock = alertClock('admin-alerts-tone-times');

const isAbout = ({ page, orderId }: NewAlert, pathname: string): boolean =>
  pathname === `/${page}` || (orderId !== null && pathname === orderPath(orderId));

/**
 * What waits for the person who is signed in, as the shop has it now. Every message of the server says all of it, so
 * nothing is lost with one that did not arrive. Each unseen alert about an order gets one card in this browser, once
 * somebody can see the page, and one card for all of them again every few minutes until they were looked at. Opening
 * the order or closing its card counts as that, on every device.
 */
export const useStaffNews = (onOpenAll: () => void) => {
  const { notify, dismiss } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { revalidate } = useRevalidator();
  const [news, setNews] = useState<StaffNews>();
  /** The cards of this page that may still be up. */
  const cards = useRef<readonly number[]>([]);
  const told = useRef(new Set<number>());

  const markSeen = (alerts: readonly NewAlert[]): void => {
    for (const { id } of alerts) told.current.add(id);
    // The stream brings the new number to every page.
    markAlertsSeen({ alertIds: alerts.map(({ id }) => id) }).catch(() => {
      for (const { id } of alerts) told.current.delete(id);
    });
  };

  const show = (alerts: readonly NewAlert[], isReminder = false): void => {
    cardClock.start(alerts.map(({ id }) => id));
    const durationMs = isReminder ? REMINDER_SHOWN_MS : SHOWN_MS;
    if (alerts.length > (isReminder ? 1 : MOST_CARDS)) {
      const count = `${alerts.length}${alerts.length < MOST_NAMED ? '' : '+'}`;
      notify({
        id: SUMMARY_ID,
        tone: 'warning',
        title: isReminder ? `Nhắc lại: ${count} thông báo về đơn hàng chưa xem` : `${count} thông báo mới về đơn hàng`,
        description: `Mới nhất: ${alerts[0]?.title}`,
        durationMs,
        action: { label: 'Xem', onClick: onOpenAll },
        onClose: () => {
          markSeen(alerts);
        },
      });
      return;
    }
    // The newest stands nearest to the edge.
    for (const alert of alerts.toReversed()) {
      const { id, kind, orderId, title, summary, createdAt } = alert;
      notify({
        id: cardId(id),
        tone: kind === NEW_ORDER ? 'success' : 'warning',
        title: isReminder ? `Nhắc lại: ${title}` : title,
        description: `${summary} · ${agoText(createdAt).toLowerCase()}`,
        durationMs,
        ...(orderId !== null && {
          action: { label: 'Mở đơn', onClick: () => void navigate(orderPath(orderId)) },
        }),
        onClose: () => {
          markSeen([alert]);
        },
      });
    }
    cards.current = [...cards.current, ...alerts.map(({ id }) => id)];
  };

  const follow = useEffectEvent(({ alerts }: StaffNews): void => {
    const unseen = new Set(alerts.map(({ id }) => id));
    // Somebody looked at it on another page or device, or its work is done.
    for (const id of cards.current.filter((card) => !unseen.has(card))) dismiss(cardId(id));
    cards.current = cards.current.filter((card) => unseen.has(card));
    if (alerts.length === 0) dismiss(SUMMARY_ID);

    const here = alerts.filter((alert) => isAbout(alert, pathname) && !told.current.has(alert.id));
    if (here.length > 0 && document.visibilityState === 'visible') markSeen(here);

    const isFirstVisit = shown.isEmpty();
    const fresh = isFirstVisit ? [] : alerts.filter(({ id }) => !shown.has(id));
    const { hasAlertCards, hasOrderSound } = readAppearance();
    if (hasOrderSound && fresh.some(({ id, kind }) => kind === NEW_ORDER && !rung.has(id))) chime();
    if (fresh.length > 0) {
      toneClock.start(fresh.filter(({ id }) => !rung.has(id)).map(({ id }) => id));
      rung.add(fresh.map(({ id }) => id));
    }
    // A card in a tab nobody looks at would be gone before anybody came: it waits for them.
    if (document.visibilityState === 'hidden' && !isFirstVisit) return;
    // Older ones that come into view later are no news either.
    const oldest = alerts.length < MOST_NAMED ? undefined : alerts.at(-1)?.id;
    shown.add(
      alerts.map(({ id }) => id),
      oldest,
    );
    const others = fresh.filter((alert) => !isAbout(alert, pathname));
    if (hasAlertCards && others.length > 0) show(others);
  });

  /** The tone also calls somebody who looks elsewhere; the card comes once they look here. */
  const remind = useEffectEvent((): void => {
    const { hasAlertCards, hasOrderSound, remindAfter } = readAppearance();
    if (!news || remindAfter === 'off') return;
    const waitMs = Number(remindAfter) * MINUTE_MS;
    const waiting = news.alerts.filter((alert) => !told.current.has(alert.id) && !isAbout(alert, pathname));
    const orders = waiting.filter(({ kind }) => kind === NEW_ORDER).map(({ id }) => id);
    if (toneClock.isOverdue(orders, waitMs)) {
      toneClock.start(orders);
      if (hasOrderSound) chime();
    }
    if (document.visibilityState === 'hidden') return;
    const missed = waiting.filter(({ id }) => shown.has(id));
    if (
      hasAlertCards &&
      cardClock.isOverdue(
        missed.map(({ id }) => id),
        waitMs,
      )
    )
      show(missed, true);
  });
  useEffect(() => {
    const timer = setInterval(remind, REMINDER_CHECK_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);

  /** The page of all alerts shows a new one, and loses one that is done, without being opened again. */
  const refreshList = useEffectEvent(({ openCount, newestId }: StaffNews): void => {
    const hasChanged = news !== undefined && (news.openCount !== openCount || news.newestId !== newestId);
    if (hasChanged && pathname === '/alerts') void revalidate();
  });

  useEffect(
    () =>
      openLiveStream<StaffNews>({
        url: STREAM_URL,
        onNews: (latest) => {
          refreshList(latest);
          setNews(latest);
          follow(latest);
        },
      }),
    [],
  );
  const followAgain = useEffectEvent(() => {
    if (news) follow(news);
  });
  useEffect(() => {
    followAgain();
  }, [pathname]);
  useEffect(() => {
    document.addEventListener('visibilitychange', followAgain);
    return () => {
      document.removeEventListener('visibilitychange', followAgain);
    };
  }, []);

  return news ?? NOTHING;
};
