import { useToast } from '@mu/ui';
import { useEffect, useEffectEvent } from 'react';
import { useNavigate } from 'react-router';
import { bodyOf } from '../../lib/api-answer';
import { shopApi } from '../../lib/shop-api';
import { orderPath } from '../orders/order';

const REFRESH_MS = 15_000;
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

/** Shows new alerts about orders while the admin site is open. Those from before it was opened are not repeated. */
export const LiveAlerts = () => {
  const { notify } = useToast();
  const navigate = useNavigate();

  const show = useEffectEvent(async (after: number | undefined): Promise<number | undefined> => {
    const answer = await shopApi.GET('/api/v1/admin/notifications/alerts/live', {
      params: { query: after === undefined ? {} : { after: after || '0' } },
    });
    const { latestId, alerts } = bodyOf(answer);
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
    return latestId;
  });

  useEffect(() => {
    let isGone = false;
    let after: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = async (): Promise<void> => {
      // After a lost answer the next one goes on from the same alert.
      if (document.visibilityState === 'visible') after = await show(after).catch(() => after);
      if (!isGone) timer = setTimeout(() => void refresh(), REFRESH_MS);
    };
    void refresh();
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, []);

  return null;
};
