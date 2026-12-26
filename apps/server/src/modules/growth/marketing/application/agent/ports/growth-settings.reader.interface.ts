import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IGrowthSettings } from '../../../domain/agent/growth-settings.js';

/** The owner's settings for the agent. The gateway of the agent owns and changes them; marketing only reads. */
export interface IGrowthSettingsReader {
  read(transaction: ITransaction): Promise<IGrowthSettings>;
  /** The owner's cap for ads this month, or the one that follows from the revenue. */
  readMonthlyAdCapVnd(transaction: ITransaction): Promise<number>;
}

export const GROWTH_SETTINGS_READER = Symbol('GROWTH_SETTINGS_READER');
