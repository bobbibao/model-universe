import { useEffect, useState } from 'react';

const SECOND_MS = 1000;
const MINUTE = 60;

/** `04:09` */
export const clockOf = (seconds: number): string =>
  `${String(Math.floor(seconds / MINUTE)).padStart(2, '0')}:${String(seconds % MINUTE).padStart(2, '0')}`;

/** The seconds until a payment ends, by the clock of the server; `null` until they are known. */
export const useSecondsLeft = (expiresAt: string | null | undefined, serverTime: string | undefined): number | null => {
  const [state, setState] = useState<{ readonly for: string; readonly seconds: number }>();
  useEffect(() => {
    if (!expiresAt) return undefined;
    const targetMs = Date.parse(expiresAt);
    const offset = serverTime === undefined ? 0 : Date.parse(serverTime) - Date.now();
    let timer: ReturnType<typeof setInterval> | undefined;

    const stop = (): void => {
      clearInterval(timer);
      timer = undefined;
    };
    const count = (): number => {
      const seconds = Math.max(0, Math.floor((targetMs - Date.now() - offset) / SECOND_MS));
      setState((current) =>
        current?.for === expiresAt && current.seconds === seconds ? current : { for: expiresAt, seconds },
      );
      if (seconds === 0) stop();
      return seconds;
    };
    const start = (): void => {
      if (timer !== undefined || document.visibilityState === 'hidden') return;
      if (count() > 0) timer = setInterval(count, SECOND_MS);
    };
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') stop();
      else start();
    };

    if (document.visibilityState === 'hidden') count();
    else start();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [expiresAt, serverTime]);
  return expiresAt && state?.for === expiresAt ? state.seconds : null;
};
