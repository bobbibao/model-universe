'use client';

import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { visitorApi } from '@/lib/visitor-api';

/** The name and the form of today's shop, so that nobody is asked again. */
const COOKIE_NAME = 'consent';
const MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

const consentSchema = z.object({ v: z.literal(1), analytics: z.boolean(), marketing: z.boolean() });
export type Consent = Omit<z.infer<typeof consentSchema>, 'v'>;

const cookieText = (): string =>
  document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1) ?? '';

const parseConsent = (text: string): Consent | null => {
  try {
    const { data } = consentSchema.safeParse(JSON.parse(decodeURIComponent(text)));
    return data ? { analytics: data.analytics, marketing: data.marketing } : null;
  } catch {
    return null;
  }
};

const listeners = new Set<() => void>();
const tellAll = (): void => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

let known: { readonly text: string; readonly consent: Consent | null } = { text: '', consent: null };
/** What the visitor chose; `null` until they have. */
export const readConsent = (): Consent | null => {
  const text = cookieText();
  if (text !== known.text) known = { text, consent: parseConsent(text) };
  return known.consent;
};

/** `undefined` on the server, which draws the same page for everybody. */
export const useConsent = (): Consent | null | undefined =>
  useSyncExternalStore<Consent | null | undefined>(subscribe, readConsent, () => undefined);

export const saveConsent = (consent: Consent): void => {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  const value = encodeURIComponent(JSON.stringify({ v: 1, ...consent }));
  document.cookie = `${COOKIE_NAME}=${value}; Max-Age=${String(MAX_AGE_SECONDS)}; Path=/; SameSite=Lax${secure}`;
  tellAll();
  // The choice holds already; the server only keeps count of the choices.
  visitorApi()
    .POST('/api/v1/consent', { body: consent })
    .catch(() => undefined);
};

let isAsking = false;
/** Opens the choice again, from the foot of the page. */
export const setIsAsking = (isOpen: boolean): void => {
  isAsking = isOpen;
  tellAll();
};
export const useIsAsking = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => isAsking,
    () => false,
  );
