'use client';

import { useCallback } from 'react';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { useBag } from './use-bag';

/** Takes the goods of a placed order out of the bag. */
export const useTakeOrdered = (): ((orderId: number) => Promise<void>) => {
  const { takeOut, clear } = useBag();

  return useCallback(
    async (orderId) => {
      try {
        takeOut(
          (await answerOf(visitorApi().GET('/api/v1/orders/{orderId}', { params: { path: { orderId } } }))).items,
        );
      } catch {
        // Better an empty bag than one that asks to pay for the same goods again.
        clear();
      }
    },
    [takeOut, clear],
  );
};
