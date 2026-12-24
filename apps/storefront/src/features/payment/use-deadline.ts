'use client';

import { useMemo } from 'react';

/** The end of a payment by the clock of this device, which may differ from the one of the server. */
export const useDeadline = (expiresAt: string | undefined, serverTime: string | undefined): Date | null =>
  useMemo(
    () =>
      expiresAt === undefined || serverTime === undefined
        ? null
        : new Date(Date.now() + Date.parse(expiresAt) - Date.parse(serverTime)),
    // Later answers name the same end with a later time of the server: the first one is as good.
    [expiresAt],
  );
