import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import {
  AGENT_SETTINGS_REPOSITORY,
  type IAgentSettingsRepository,
} from '../../ports/agent-settings.repository.interface.js';
import { RampGate } from '../../services/ramp.gate.js';
import { ChangeAgentSettingCommand } from './change-agent-setting.command.js';

const changed = () =>
  new ConflictError('Somebody else changed this setting. Load the page again.', { reason: 'SETTING_CHANGED' });

@CommandHandler(ChangeAgentSettingCommand)
export class ChangeAgentSettingHandler implements ICommandHandler<ChangeAgentSettingCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AGENT_SETTINGS_REPOSITORY) private readonly settings: IAgentSettingsRepository,
    private readonly gate: RampGate,
  ) {}

  execute({ wish: { change, expectedVersion, reason, isForced }, userId }: ChangeAgentSettingCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const { values, saved } = await this.settings.readAll(transaction);
      if (expectedVersion !== (saved.get(change.key)?.version ?? 0)) throw changed();
      if (change.key === 'autonomy') {
        const isBrandApproved = values['brand.approved'];
        await this.gate.assertAllowed(
          { before: values.autonomy, after: change.value, isBrandApproved, isForced },
          transaction,
        );
      }
      const isSaved = await this.settings.save(
        {
          change,
          oldValue: values[change.key],
          expectedVersion,
          userId,
          reason: isForced ? `[force] ${reason ?? ''}` : reason,
        },
        transaction,
      );
      if (!isSaved) throw changed();
    });
  }
}
