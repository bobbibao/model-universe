import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  ASSISTANT_ANSWER_REPOSITORY,
  type IAssistantAnswerRepository,
} from '../../../assistant/ports/assistant-answer.repository.interface.js';
import { type IReflexBook, REFLEX_BOOK } from '../../ports/reflex-book.interface.js';
import { TellOutcomesCommand } from './tell-outcomes.command.js';

const BATCH = 200;

@CommandHandler(TellOutcomesCommand)
export class TellOutcomesHandler implements ICommandHandler<TellOutcomesCommand> {
  constructor(
    @Inject(REFLEX_BOOK) private readonly book: IReflexBook,
    @Inject(ASSISTANT_ANSWER_REPOSITORY) private readonly answers: IAssistantAnswerRepository,
  ) {}

  /** Told twice after a lost answer, an outcome still counts once at the agent. */
  async execute(): Promise<void> {
    const outcomes = await this.answers.listUntoldOutcomes(BATCH);
    if (outcomes.size === 0) return;
    await this.book.tellOutcomes(outcomes);
    await this.answers.markTold([...outcomes.keys()]);
  }
}
