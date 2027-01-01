import { openLiveStream, type operations } from '@mu/api-client';
import { cn, Icon, Popover, useToast } from '@mu/ui';
import { useEffect, useEffectEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { keepSeenAlertId, readSeenAlertId } from '../../alerts/utils/open-alerts';
import { readAppearance } from '../../appearance/utils/appearance';
import { orderPath } from '../../orders/utils/order';
import type { IAdminSession } from '../../session/utils/session';
import { HEADER_BUTTON } from '../utils/header-button';
import { AlertPanel } from './alert-panel';

type StaffNews =
  operations['AdminNotificationsController_streamAlerts_v1']['responses'][200]['content']['text/event-stream'];

const STREAM_URL = '/api/v1/admin/notifications/alerts/stream';
const SHOWN_MS = 12_000;
const NEW_ORDER = 'order_placed';

const chime = (): void => {
  try {
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, audio.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.35);
    tone.connect(gain).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.4);
    tone.onended = () => void audio.close();
  } catch {
    // Browsers play no sound before the first click; the message still shows.
  }
};

/**
 * The open alerts of the shop behind a bell, and a card in the corner for each new one, unless somebody turned those
 * off for this browser. Those from before the site was opened are not repeated. Only an admin can open the alerts, so
 * staff get the cards without the bell.
 */
export const AlertBell = ({ session }: { readonly session: IAdminSession }) => {
  const { notify } = useToast();
  const navigate = useNavigate();
  const [{ openCount, latestId }, setCounts] = useState({ openCount: 0, latestId: 0 });
  const [seenId, setSeenId] = useState(readSeenAlertId);
  const [isOpen, setIsOpen] = useState(false);

  const show = useEffectEvent(({ alerts, openCount: count, latestId: newestId }: StaffNews): void => {
    setCounts({ openCount: count, latestId: newestId });
    const { hasAlertCards, hasOrderSound } = readAppearance();
    for (const { id, kind, orderId, title, summary } of hasAlertCards ? alerts : [])
      notify({
        id: `alert-${id}`,
        tone: kind === NEW_ORDER ? 'success' : 'warning',
        title,
        description: summary,
        durationMs: SHOWN_MS,
        ...(orderId !== null && {
          action: { label: 'Mở đơn', onClick: () => void navigate(orderPath(orderId)) },
        }),
      });
    if (hasOrderSound && alerts.some(({ kind }) => kind === NEW_ORDER)) chime();
  });

  useEffect(
    () =>
      openLiveStream<StaffNews>({
        url: STREAM_URL,
        onNews: (news) => {
          show(news);
        },
      }),
    [],
  );

  if (session.role !== 'ADMIN') return null;
  const hasNew = openCount > 0 && latestId > seenId;
  return (
    <Popover
      label="Thông báo"
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      align="end"
      className="w-[min(25rem,calc(100vw-1.5rem))]"
      trigger={
        <button
          type="button"
          aria-label={openCount > 0 ? `${openCount} cảnh báo chưa xử lý` : 'Cảnh báo'}
          className={cn(
            'relative inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 data-[state=open]:bg-mist-card',
            HEADER_BUTTON,
          )}
        >
          <Icon name="bell" size={19} className={cn('origin-top', hasNew && 'animate-ring')} />
          {openCount > 0 ? (
            <span
              key={openCount}
              className={cn(
                'absolute top-0.5 right-0 inline-flex h-[1.125rem] min-w-[1.125rem] animate-pop items-center justify-center rounded-full px-1 text-[0.6875rem] leading-none font-semibold tabular-nums',
                // Red while there is something nobody here has seen; quiet once it is only waiting.
                hasNew ? 'bg-danger text-white' : 'bg-lead text-mist',
              )}
            >
              {openCount > 99 ? '99+' : openCount}
            </span>
          ) : null}
        </button>
      }
    >
      <AlertPanel
        session={session}
        openCount={openCount}
        seenId={seenId}
        onSeen={(id) => {
          const newestId = Math.max(id, latestId);
          keepSeenAlertId(newestId);
          setSeenId(newestId);
        }}
        onClose={() => {
          setIsOpen(false);
        }}
      />
    </Popover>
  );
};
