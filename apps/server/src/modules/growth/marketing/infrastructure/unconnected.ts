import type { IAdPlatform } from '../application/ads/ports/ad-platform.interface.js';
import type { IFacebookPage } from '../application/posts/ports/facebook-page.interface.js';
import { notConnected } from '../domain/shared/platform.error.js';

const refuse = (platform: string) => (): Promise<never> => Promise.reject(notConnected(platform));

/** Of the real shop without credentials. */
export const unconnectedAdPlatform = (name: string): IAdPlatform => {
  const refused = refuse(name);
  return {
    mode: 'off',
    createPaused: refused,
    activate: refused,
    pause: refused,
    setDailyBudget: refused,
    setObjective: refused,
    listDays: refused,
  };
};

export const unconnectedFacebookPage = (): IFacebookPage => {
  const refused = refuse('Facebook');
  return { mode: 'off', publish: refused, remove: refused, readTotals: refused };
};
