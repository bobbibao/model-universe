import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { AgentCapability } from '../../domain/capability.js';
import type { IAgentSettings } from '../../domain/agent-settings.js';

export interface IAgentSettingsRepository {
  read(transaction: ITransaction): Promise<IAgentSettings>;
  /** Capabilities that acted alone have to ask a person again; kept in the history of the settings with the reason. */
  demote(
    capabilities: readonly AgentCapability[],
    reason: string,
    transaction: ITransaction,
  ): Promise<AgentCapability[]>;
}

export const AGENT_SETTINGS_REPOSITORY = Symbol('AGENT_SETTINGS_REPOSITORY');
