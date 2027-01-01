import { openLiveStream, type operations } from '@mu/api-client';
import { Icon, useToast } from '@mu/ui';
import { useEffect, useEffectEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { HEADER_BUTTON } from '../utils/header-button';
import { orderPath } from '../../orders/utils/order';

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
 * The open alerts of the shop, and a message for each new one about an order. Those from before the site was opened are
 * not repeated. Only an admin can open the alerts, so staff get the messages without the bell.
 */
export const AlertBell = ({ isAdmin }: { readonly isAdmin: boolean }) => {
  const { notify } = useToast();
  const navigate = useNavigate();
  const [openCount, setOpenCount] = useState(0);

  const show = useEffectEvent(({ alerts, openCount: count }: StaffNews): void => {
    setOpenCount(count);
    for (const { id, kind, orderId, title, summary } of alerts)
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
    if (alerts.some(({ kind }) => kind === NEW_ORDER)) chime();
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

  return isAdmin ? (
    <Link
      to="/alerts"
      aria-label={openCount > 0 ? `${openCount} cảnh báo chưa xử lý` : 'Cảnh báo'}
      className={`relative inline-flex min-h-11 min-w-11 items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${HEADER_BUTTON}`}
    >
      <Icon name="bell" size={19} />
      {openCount > 0 ? (
        <span className="absolute top-0.5 right-0 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[11px] leading-none font-semibold text-white tabular-nums">
          {openCount > 99 ? '99+' : openCount}
        </span>
      ) : null}
    </Link>
  ) : null;
};
