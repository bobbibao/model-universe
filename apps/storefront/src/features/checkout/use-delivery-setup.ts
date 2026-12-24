'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SavedAddress } from '@/features/account/islands/address-form.island';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Showroom } from './checkout';

export interface IDeliverySetup {
  readonly addresses: readonly SavedAddress[];
  readonly hasAreas: boolean;
  readonly codLimitVnd: number;
  /** `null` while the shop has not said where customers collect. */
  readonly showroom: Showroom | null;
}

/** How this customer can get an order. Asked once somebody is signed in. */
export const useDeliverySetup = (customerId: number | null) => {
  const [setup, setSetup] = useState<IDeliverySetup>();
  const [error, setError] = useState<unknown>();

  const load = useCallback(async (): Promise<void> => {
    setError(undefined);
    try {
      const [addresses, { hasAreas, codLimitVnd }, { showroom }] = await Promise.all([
        answerOf(visitorApi().GET('/api/v1/addresses')),
        answerOf(visitorApi().GET('/api/v1/shipping/config')),
        answerOf(visitorApi().GET('/api/v1/shipping/showroom')),
      ]);
      setSetup({ addresses, hasAreas, codLimitVnd, showroom });
    } catch (failure) {
      setError(failure);
    }
  }, []);

  useEffect(() => {
    setSetup(undefined);
    if (customerId !== null) void load();
  }, [customerId, load]);

  const putAddress = useCallback((address: SavedAddress): void => {
    setSetup((current) => {
      if (!current) return current;
      const isKnown = current.addresses.some(({ id }) => id === address.id);
      const addresses = isKnown
        ? current.addresses.map((saved) => (saved.id === address.id ? address : saved))
        : [address, ...current.addresses];
      return { ...current, addresses };
    });
  }, []);

  return { setup, error, reload: load, putAddress };
};
