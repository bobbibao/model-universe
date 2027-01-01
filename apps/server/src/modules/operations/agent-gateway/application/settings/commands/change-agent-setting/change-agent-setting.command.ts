import { Command } from '@nestjs/cqrs';
import type { SettingChange } from '../../../../domain/settings/saved-setting.js';

export interface IChangeAgentSetting {
  readonly change: SettingChange;
  /** The version the person saw; 0 for one nobody saved yet. */
  readonly expectedVersion: number;
  readonly reason: string | null;
  /** Lets a capability act alone that has not earned it; needs a reason. */
  readonly isForced: boolean;
}

export class ChangeAgentSettingCommand extends Command<void> {
  constructor(
    readonly wish: IChangeAgentSetting,
    readonly userId: number,
  ) {
    super();
  }
}
