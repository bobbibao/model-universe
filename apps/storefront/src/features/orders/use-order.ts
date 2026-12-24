'use client';

import { useCallback, useEffect, useState } from 'react';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Order } from './order';

/** One order of the signed-in customer. */
export const useOrder = (orderId: number) => {
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState<unknown>();

  const load = useCallback(async (): Promise<void> => {
    setError(undefined);
    try {
      setOrder(await answerOf(visitorApi().GET('/api/v1/orders/{orderId}', { params: { path: { orderId } } })));
    } catch (failure) {
      setError(failure);
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  return { order, error, load, setOrder };
};
