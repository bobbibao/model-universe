import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Ad } from '../../../domain/ads/ad.entity.js';
import type { AdPlatformName } from '../../../domain/shared/capability.js';
import type { IAdDay } from './ad-platform.interface.js';

export interface IAdRepository {
  add(ad: Ad, transaction: ITransaction): Promise<void>;
  /** The ad, locked until the transaction ends. Every change of a stored ad starts here. */
  lock(ref: string, transaction: ITransaction): Promise<Ad | null>;
  save(ad: Ad, transaction: ITransaction): Promise<void>;
  /** One the platform never created. */
  remove(ref: string, transaction: ITransaction): Promise<void>;
  find(ref: string): Promise<Ad | null>;
  /** By ref; those that do not exist are left out. */
  platformsOf(refs: readonly string[], transaction: ITransaction): Promise<ReadonlyMap<string, AdPlatformName>>;
  /** Those that deliver. */
  lockActive(filter: { readonly isOfAgentOnly: boolean }, transaction: ITransaction): Promise<Ad[]>;
  /** Neither ended nor reverted. */
  lockOpenOfCampaign(campaignRef: string, transaction: ITransaction): Promise<Ad[]>;
  listPendingStops(): Promise<Ad[]>;
  /** Of which nobody heard since then: the process stopped while the platform was asked. */
  listCreatingSince(before: Date): Promise<Ad[]>;
  /** Those that delivered and did not end before `endedAfter`: the platform can still report something. */
  listDelivered(endedAfter: Date): Promise<Ad[]>;
  /** Replaces what was known of the day; answers how much more was spent than was known. */
  saveDay(ad: Ad, day: IAdDay, transaction: ITransaction): Promise<number>;
}

export const AD_REPOSITORY = Symbol('AD_REPOSITORY');
