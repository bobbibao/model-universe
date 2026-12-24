'use client';

import { Button, Image } from '@mu/ui';
import { REVIEW_WITH_MEDIA_POINTS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useSession } from '@/features/session/islands/session-provider.island';
import { Link, usePathname } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { PendingReview } from '../review';

const STORAGE_KEY = 'mu:review-prompt';
const PAUSE_MS = 3 * 24 * 60 * 60 * 1000;
const TO_REVIEW = '/order-history?tab=to_review';
/** Pages with a way to review of their own, or with something at the bottom that must stay free. */
const HIDDEN_ON = /^\/(?:san-pham\/|cart$|auth\/|assistant$|order-history$|thank-you$)/;

/** "Later" holds for three days, or until one more product can be reviewed. */
const isPaused = (count: number): boolean => {
  try {
    const paused: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (typeof paused !== 'object' || paused === null || !('at' in paused) || !('count' in paused)) return false;
    return Number(paused.count) >= count && Date.now() - Number(paused.at) < PAUSE_MS;
  } catch {
    return false;
  }
};
const pause = (count: number): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ at: Date.now(), count }));
  } catch {
    // Without storage it is gone until the next page load.
  }
};

/** Reminds a customer of the products they received and can review for points. */
export const ReviewReminderIsland = () => {
  const t = useTranslations('reviewReminder');
  const pathname = usePathname();
  const { account } = useSession();
  const [pending, setPending] = useState<readonly PendingReview[]>([]);
  const customerId = account?.role === 'USER' ? account.id : null;
  // What was reviewed in between is not asked for again.
  const isHidden = HIDDEN_ON.test(pathname);

  useEffect(() => {
    setPending([]);
    if (customerId === null || isHidden) return undefined;
    let isCurrent = true;
    answerOf(visitorApi().GET('/api/v1/reviews/pending')).then(
      (found) => {
        if (isCurrent && !isPaused(found.length)) setPending(found);
      },
      // Nobody misses a reminder.
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [customerId, isHidden]);

  const [first] = pending;
  if (!first || isHidden) return null;
  const count = pending.length;
  return (
    <aside
      data-reminder
      aria-label={t('label')}
      className="fixed inset-x-4 bottom-38 z-30 flex flex-wrap [html:has([data-consent])_&]:hidden items-center gap-3 rounded-panel border border-ivory-line bg-surface p-3 shadow-mu-md sm:right-auto sm:w-96 lg:bottom-6 lg:left-6"
    >
      <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
        <Image src={first.imageUrl} alt="" fit="contain" isFill sizes="48px" className="p-1" />
      </span>
      <div className="min-w-0 grow basis-40 text-sm">
        <p className="font-semibold text-navy-950">{t('title', { count })}</p>
        <p className="text-muted">{t('body', { points: REVIEW_WITH_MEDIA_POINTS * count })}</p>
      </div>
      <div className="flex w-full gap-2">
        <Button asChild size="sm" className="grow">
          <Link href={TO_REVIEW}>{t('review')}</Link>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            pause(count);
            setPending([]);
          }}
        >
          {t('later')}
        </Button>
      </div>
    </aside>
  );
};
