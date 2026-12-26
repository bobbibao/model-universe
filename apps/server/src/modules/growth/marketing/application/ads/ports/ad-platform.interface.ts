import type { AdObjective } from '../../../domain/ads/ad-content.js';
import type { IAdCreative, IPlatformIds } from '../../../domain/ads/ad.entity.js';
import type { AdPlatformName } from '../../../domain/shared/capability.js';

/** `off`: not connected, so nothing is sent and nothing is pretended. `fake`: only for development and tests. */
export type PlatformMode = 'off' | 'fake' | 'live';

export interface IAdSpec {
  readonly ref: string;
  readonly name: string;
  readonly objective: AdObjective;
  readonly dailyBudgetVnd: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly landingUrl: string;
  readonly creative: IAdCreative;
}

export interface IAdDelivery {
  readonly ref: string;
  readonly ids: IPlatformIds;
  /** Days of the shop's calendar, both included. */
  readonly since: string;
  readonly until: string;
  /** Only the simulation computes with these. */
  readonly dailyBudgetVnd: number;
  readonly totalBudgetVnd: number;
  readonly activatedAt: Date;
  readonly endsAt: Date;
}

export interface IAdDay {
  /** `YYYY-MM-DD` in Vietnam, the time zone of the ad accounts. */
  readonly date: string;
  readonly impressions: number;
  readonly clicks: number;
  readonly spendVnd: number;
  readonly conversions: number;
  readonly conversionValueVnd: number;
}

/** An account for ads. Every method throws `PlatformError` when the platform refuses or does not answer. */
export interface IAdPlatform {
  readonly mode: PlatformMode;
  /** Everything of the ad, which does not deliver before `activate`. */
  createPaused(ad: IAdSpec): Promise<IPlatformIds>;
  activate(ids: IPlatformIds): Promise<void>;
  /** Also harmless for an ad that does not deliver. */
  pause(ids: IPlatformIds): Promise<void>;
  setDailyBudget(ids: IPlatformIds, dailyBudgetVnd: number): Promise<void>;
  /**
   * Switches what the ad is optimised for. Where the objective of a campaign is fixed, that one is paused and a paused
   * copy with the new objective takes its place; its ids come back.
   */
  setObjective(ids: IPlatformIds, ad: IAdSpec): Promise<IPlatformIds | null>;
  listDays(ad: IAdDelivery): Promise<IAdDay[]>;
}

export type AdPlatforms = Readonly<Record<AdPlatformName, IAdPlatform>>;
export const AD_PLATFORM_ACCOUNTS = Symbol('AD_PLATFORM_ACCOUNTS');
