import type { AdPlatformName } from '../../../domain/shared/capability.js';

/** `skipped`: nothing told the platform whose purchase it was. */
export type ConversionStatus = 'waiting' | 'sent' | 'fake' | 'skipped' | 'failed';

export interface IConversion {
  readonly orderId: number;
  readonly platform: AdPlatformName;
  readonly status: ConversionStatus;
  readonly event: object;
}

export interface IWaitingConversion extends IConversion {
  readonly id: number;
  readonly notedAt: Date;
}

export interface IConversionRepository {
  /** An order counts once for each platform; what is noted already stays. */
  add(conversions: readonly IConversion[]): Promise<void>;
  /** The oldest first. */
  listWaiting(limit: number): Promise<IWaitingConversion[]>;
  settle(id: number, status: ConversionStatus, error?: string): Promise<void>;
}

export const CONVERSION_REPOSITORY = Symbol('CONVERSION_REPOSITORY');
