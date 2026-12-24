'use client';

import { useSyncExternalStore } from 'react';
import { visitorApi } from '@/lib/visitor-api';

/** The name and the form of today's shop, so that nobody is asked again. */
const COOKIE_NAME = 'consent';
const MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

export interface IConsent {
  readonly analytics: boolean;
  readonly marketing: boolean;
}

const cookieText = (): string =>
  document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1) ?? '';

/** Every page reads the cookie, so it is checked by hand and the schema library stays out of their bundle. */
const parseConsent = (text: string): IConsent | null => {
  try {
    const value: unknown = JSON.parse(decodeURIComponent(text));
    if (typeof value !== 'object' || value === null || !('v' in value) || value.v !== 1) return null;
    if (!('analytics' in value) || typeof value.analytics !== 'boolean') return null;
    if (!('marketing' in value) || typeof value.marketing !== 'boolean') return null;
    return { analytics: value.analytics, marketing: value.marketing };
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

let known: { readonly text: string; readonly consent: IConsent | null } = { text: '', consent: null };
/** What the visitor chose; `null` until they have. */
export const readConsent = (): IConsent | null => {
  const text = cookieText();
  if (text !== known.text) known = { text, consent: parseConsent(text) };
  return known.consent;
};

/** `undefined` on the server, which draws the same page for everybody. */
export const useConsent = (): IConsent | null | undefined =>
  useSyncExternalStore<IConsent | null | undefined>(subscribe, readConsent, () => undefined);

export const saveConsent = (consent: IConsent): void => {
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
