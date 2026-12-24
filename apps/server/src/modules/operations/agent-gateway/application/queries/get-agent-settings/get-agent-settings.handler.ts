import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { SETTING_KEYS, type SettingChange } from '../../../domain/saved-setting.js';
import {
  AGENT_SETTINGS_REPOSITORY,
  type IAgentSettingsRepository,
} from '../../ports/agent-settings.repository.interface.js';
import { GetAgentSettingsQuery, type IAgentSettingsView } from './get-agent-settings.query.js';

const HISTORY = 20;

@QueryHandler(GetAgentSettingsQuery)
export class GetAgentSettingsHandler implements IQueryHandler<GetAgentSettingsQuery> {
  constructor(@Inject(AGENT_SETTINGS_REPOSITORY) private readonly settings: IAgentSettingsRepository) {}

  async execute(): Promise<IAgentSettingsView> {
    const [{ values, saved }, targets, history] = await Promise.all([
      this.settings.readAll(),
      this.settings.findTargets(),
      this.settings.listHistory(HISTORY),
    ]);
    return {
      settings: SETTING_KEYS.map((key) => ({
        ...({ key, value: values[key] } as SettingChange),
        version: saved.get(key)?.version ?? 0,
        updatedAt: saved.get(key)?.updatedAt ?? null,
      })),
      targets,
      history,
    };
  }
}
