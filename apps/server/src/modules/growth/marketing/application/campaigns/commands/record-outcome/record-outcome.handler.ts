import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { isToBeAskedAgain, NEGATIVES_IN_A_ROW } from '../../../../domain/campaigns/outcome.js';
import { type IOutcomeRepository, OUTCOME_REPOSITORY } from '../../ports/outcome.repository.interface.js';
import { RecordOutcomeCommand } from './record-outcome.command.js';

@CommandHandler(RecordOutcomeCommand)
export class RecordOutcomeHandler implements ICommandHandler<RecordOutcomeCommand> {
  constructor(@Inject(OUTCOME_REPOSITORY) private readonly outcomes: IOutcomeRepository) {}

  async execute({ outcome, transaction }: RecordOutcomeCommand): Promise<boolean> {
    await this.outcomes.add(outcome, transaction);
    if (outcome.verdict !== 'negative') return false;
    return isToBeAskedAgain(await this.outcomes.latestVerdicts(outcome.capability, NEGATIVES_IN_A_ROW, transaction));
  }
}
