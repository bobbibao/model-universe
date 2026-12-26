import type { AdPlatformName } from '../../../domain/shared/capability.js';

/** Where an ad platform takes the purchases of the shop. */
export interface IConversionAccount {
  /** `fake` only keeps what it would send. */
  readonly mode: 'live' | 'fake';
  /** Throws a `PlatformError`. Sending an event again is safe: its id is that of the order. */
  send(event: object): Promise<void>;
}

/** Without a pixel or its key a platform is missing, and nothing is noted for it. */
export type ConversionAccounts = ReadonlyMap<AdPlatformName, IConversionAccount>;

export const CONVERSION_ACCOUNTS = Symbol('CONVERSION_ACCOUNTS');
