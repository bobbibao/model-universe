import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  ASSISTANT_ANSWER_REPOSITORY,
  type IAssistantAnswerRepository,
} from '../../../assistant/ports/assistant-answer.repository.interface.js';
import { type IReflexBook, REFLEX_BOOK } from '../../ports/reflex-book.interface.js';
import { AssistantMeter } from '../../../assistant/services/assistant.meter.js';
import { TeachAssistantCommand } from './teach-assistant.command.js';

/** The longest time an admin can look back, and a little more. */
const KEPT_MS = 100 * 86_400_000;

@CommandHandler(TeachAssistantCommand)
export class TeachAssistantHandler implements ICommandHandler<TeachAssistantCommand> {
  private readonly logger = new Logger(TeachAssistantHandler.name);

  constructor(
    @Inject(REFLEX_BOOK) private readonly book: IReflexBook,
    @Inject(ASSISTANT_ANSWER_REPOSITORY) private readonly answers: IAssistantAnswerRepository,
    private readonly meter: AssistantMeter,
  ) {}

  async execute(): Promise<void> {
    await this.answers.removeBefore(new Date(Date.now() - KEPT_MS));
    const { reflexesEnabled: canLearn } = await this.meter.settingsForAgent();
    if (!canLearn) return;
    const learned = await this.book.learn();
    if (learned.length > 0) this.logger.log(`The assistant tries ${learned.length} learned answers.`);
  }
}
