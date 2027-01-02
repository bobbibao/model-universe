import { useEffect } from 'react';
import type { ShopAlert } from '../utils/alert';
import { markAlertsSeen } from '../utils/open-alerts';

/** The alerts a list shows count as looked at, once the page itself is in view: a tab in the background shows nobody. */
export const useLookedAt = (alerts: readonly ShopAlert[] | undefined): void => {
  useEffect(() => {
    const unseen = alerts?.filter(({ isSeen, status }) => !isSeen && status === 'open').map(({ id }) => id) ?? [];
    if (unseen.length === 0) return undefined;
    const mark = (): void => {
      if (document.visibilityState === 'hidden') return;
      document.removeEventListener('visibilitychange', mark);
      // A mark that got lost is made again with the next look.
      markAlertsSeen({ alertIds: unseen }).catch(() => undefined);
    };
    document.addEventListener('visibilitychange', mark);
    mark();
    return () => {
      document.removeEventListener('visibilitychange', mark);
    };
  }, [alerts]);
};
