import { Query } from '@nestjs/cqrs';
import type { SettingChange } from '../../../../domain/settings/saved-setting.js';
import type { IGrowthTargets, ISettingHistoryEntry } from '../../ports/agent-settings.repository.interface.js';

export interface IAgentSettingsView {
  readonly settings: readonly (SettingChange & {
    /** 0 and `null` for one nobody saved yet. */
    readonly version: number;
    readonly updatedAt: Date | null;
  })[];
  readonly targets: IGrowthTargets | null;
  /** By the models of the customer assistant. */
  readonly assistantSpentTodayVnd: number;
  readonly history: readonly ISettingHistoryEntry[];
}

/** What the owner lets the agent do, what it aims at, and the latest changes. */
export class GetAgentSettingsQuery extends Query<IAgentSettingsView> {}
