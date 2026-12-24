'use client';

import { useCallback, useRef } from 'react';

interface ISent {
  readonly content: string;
  readonly key: string;
}

type SendWithKey = <TAnswer>(
  value: unknown,
  send: (requestKey: string) => Promise<TAnswer>,
  slot?: string,
) => Promise<TAnswer>;

/**
 * The same content sent again, after an answer got lost or the shop refused it, gets the same key and so counts once.
 * After a success it is a new wish, with a new key. A page that sends several things has a `slot` for each.
 */
export const useRequestKey = (): SendWithKey => {
  const sent = useRef(new Map<string, ISent>());

  return useCallback(async (value, send, slot = '') => {
    const content = JSON.stringify(value);
    const before = sent.current.get(slot);
    const key = before?.content === content ? before.key : crypto.randomUUID();
    sent.current.set(slot, { content, key });
    const answer = await send(key);
    sent.current.delete(slot);
    return answer;
  }, []);
};
