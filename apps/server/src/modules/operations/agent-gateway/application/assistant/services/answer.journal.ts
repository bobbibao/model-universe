import { Inject, Injectable, Logger } from '@nestjs/common';
import { outcomeOf } from '../../../domain/assistant/turn-outcome.policy.js';
import {
  ASSISTANT_ANSWER_REPOSITORY,
  type IAssistantAnswerRepository,
  type INewAssistantAnswer,
} from '../ports/assistant-answer.repository.interface.js';
import type { ICustomerQuestion } from '../queries/answer-customer/answer-customer.query.js';

/** Later the customer talks about something else. */
const SAME_TALK_MS = 30 * 60_000;

/** Keeps the numbers of each answer, and what the next question says about the one before; nothing that was said. */
@Injectable()
export class AnswerJournal {
  private readonly logger = new Logger(AnswerJournal.name);

  constructor(@Inject(ASSISTANT_ANSWER_REPOSITORY) private readonly answers: IAssistantAnswerRepository) {}

  /** The customer has their answer even when this fails. */
  async keep(answer: INewAssistantAnswer, { message, history }: ICustomerQuestion): Promise<void> {
    try {
      const before = history.findLast(({ role }) => role === 'user');
      if (before) {
        const outcome = outcomeOf(before.text, message, answer.isHandoff);
        await this.answers.setLastOutcome(answer.visitorKey, outcome, new Date(Date.now() - SAME_TALK_MS));
      }
      await this.answers.add(answer);
    } catch (error) {
      this.logger.error(error, 'The numbers of an answer were not kept.');
    }
  }
}
