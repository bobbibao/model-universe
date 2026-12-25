import { useCallback, useState } from 'react';

const STORED = 'mu-admin.direct-sale-key';

const makeKey = (): string => {
  const key = crypto.randomUUID();
  sessionStorage.setItem(STORED, key);
  return key;
};

/**
 * One key for one sale until the server has made its order, also after the page was loaded again: a sale whose answer
 * got lost is never made twice.
 */
export const useSaleKey = () => {
  const [key, setKey] = useState(() => sessionStorage.getItem(STORED) ?? makeKey());
  const renew = useCallback((): void => {
    setKey(makeKey());
  }, []);
  const finish = useCallback((): void => {
    sessionStorage.removeItem(STORED);
  }, []);
  return { key, renew, finish };
};
