'use client';

import { useEffect, useRef } from 'react';
import { showToast } from '@/shared/client/utils/toast';

type LiveAlert = {
  id: number;
  kind: 'order_placed' | 'confirmation_overdue' | 'cancel_requested';
  orderId: number | null;
  title: string;
  summary: string;
};

const POLL_MS = 15_000;

// Live order alerts in the admin (owner request 2026-12-02): every 15 seconds, while the tab is visible, the admin asks
// for alerts newer than the last one it showed (the same ones the staff's Telegram group gets) and shows each as a
// toast that opens the order, with a short chime for a new order. Opening the admin never replays old alerts.
export default function LiveOrderAlerts() {
  const cursor = useRef(0);
  const primed = useRef(false);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const chime = () => {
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
        /* No sound before the first interaction: the toast still shows. */
      }
    };
    const poll = async () => {
      if (stopped) return;
      if (document.visibilityState === 'visible') {
        try {
          const response = await fetch(
            primed.current ? `/api/admin/live-alerts?after=${cursor.current}` : '/api/admin/live-alerts',
            {
              credentials: 'same-origin',
            },
          );
          if (response.ok) {
            const data = (await response.json()) as { latestId: number; alerts: LiveAlert[] };
            // The first answer only sets where to start (an empty table answers 0 too).
            const first = !primed.current;
            primed.current = true;
            cursor.current = data.latestId;
            if (!first) {
              for (const alert of data.alerts) {
                const options = {
                  title: alert.title,
                  autoClose: 12_000,
                  ...(alert.orderId ? { href: `/admin/orders/${alert.orderId}` } : {}),
                };
                if (alert.kind === 'order_placed') showToast.success(alert.summary || 'Đơn hàng mới', options);
                else showToast.warning(alert.summary || alert.title, options);
              }
              if (data.alerts.some((alert) => alert.kind === 'order_placed')) chime();
            }
          }
        } catch {
          /* Offline for a moment: the next poll catches up from the same cursor. */
        }
      }
      timer = setTimeout(poll, POLL_MS);
    };
    void poll();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, []);
  return null;
}
