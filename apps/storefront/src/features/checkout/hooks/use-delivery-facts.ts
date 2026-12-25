'use client';

import { useEffect, useState } from 'react';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Showroom } from '../utils/checkout';

/** The most a carrier collects for the shop; 0 while it is not known or has no limit. */
export const useCodLimit = (): number => {
  const [limitVnd, setLimitVnd] = useState(0);
  useEffect(() => {
    answerOf(visitorApi().GET('/api/v1/shipping/config')).then(
      ({ codLimitVnd }) => {
        setLimitVnd(codLimitVnd);
      },
      // The checkout says how much is paid before in any case.
      () => undefined,
    );
  }, []);
  return limitVnd;
};

/** Where customers collect; asked for once it is needed. `null` while the shop has not said it. */
export const useShowroom = (isNeeded: boolean): Showroom | null | undefined => {
  const [showroom, setShowroom] = useState<Showroom | null>();
  useEffect(() => {
    if (!isNeeded) return;
    answerOf(visitorApi().GET('/api/v1/shipping/showroom')).then(
      (answer) => {
        setShowroom(answer.showroom);
      },
      () => {
        setShowroom(null);
      },
    );
  }, [isNeeded]);
  return showroom;
};
