import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { AgentCapability } from '../../../domain/settings/capability.js';
import type { IAgentSettings } from '../../../domain/settings/agent-settings.js';
import type { ISettingValues, SettingChange, SettingKey } from '../../../domain/settings/saved-setting.js';

export interface IStoredSettings {
  /** With the defaults of those nobody saved. */
  readonly values: ISettingValues;
  readonly saved: ReadonlyMap<string, { readonly version: number; readonly updatedAt: Date }>;
}

export interface ISettingHistoryEntry {
  readonly id: number;
  readonly key: string;
  readonly oldValue: unknown;
  readonly newValue: unknown;
  readonly version: number;
  /** `null`: the shop did it by itself, to protect. */
  readonly changedByUserId: number | null;
  readonly reason: string | null;
  readonly createdAt: Date;
}

/** What the agent aims at this month: the owner's numbers, or those computed from the sales so far. */
export interface IGrowthTargets {
  readonly month: string;
  readonly trailingMonthlyRevenueVnd: number | null;
  readonly revenueTargetVnd: number | null;
  readonly revenueTargetSource: 'owner' | 'auto_last_year' | 'auto_trailing_3m' | 'none';
  readonly monthlyAdCapVnd: number;
  readonly monthlyAdCapSource: 'owner' | 'auto' | 'none';
}

export interface ISettingSave {
  readonly change: SettingChange;
  readonly oldValue: ISettingValues[SettingKey];
  /** The version the person saw. */
  readonly expectedVersion: number;
  readonly userId: number;
  readonly reason: string | null;
}

export interface IAgentSettingsRepository {
  read(transaction: ITransaction): Promise<IAgentSettings>;
  readAll(transaction?: ITransaction): Promise<IStoredSettings>;
  /** With a line in the history. `false` when somebody else saved it since that version. */
  save(save: ISettingSave, transaction: ITransaction): Promise<boolean>;
  /** The latest first. */
  listHistory(limit: number): Promise<ISettingHistoryEntry[]>;
  findTargets(): Promise<IGrowthTargets | null>;
  /** Capabilities that acted alone have to ask a person again; kept in the history of the settings with the reason. */
  demote(
    capabilities: readonly AgentCapability[],
    reason: string,
    transaction: ITransaction,
  ): Promise<AgentCapability[]>;
}

export const AGENT_SETTINGS_REPOSITORY = Symbol('AGENT_SETTINGS_REPOSITORY');
