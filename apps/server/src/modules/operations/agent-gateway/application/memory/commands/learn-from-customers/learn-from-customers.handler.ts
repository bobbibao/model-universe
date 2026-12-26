import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import type { INewCustomerFact } from '../../../../domain/memory/customer-fact.js';
import {
  CUSTOMER_MEMORY_REPOSITORY,
  type ICustomerMemoryRepository,
  type ICustomerTurn,
} from '../../ports/customer-memory.repository.interface.js';
import { type IMemoryLearner, MEMORY_LEARNER } from '../../ports/memory.learner.interface.js';
import { AssistantMeter } from '../../../assistant/services/assistant.meter.js';
import { LearnFromCustomersCommand } from './learn-from-customers.command.js';

const LIMITS = { customers: 20, turnsEach: 4 };
/** While the agent does not answer. What people said is not kept longer for it. */
const MAX_WAIT_MS = 15 * 60_000;

const keyOf = ({ kind, text }: INewCustomerFact): string => `${kind} ${text}`;

@CommandHandler(LearnFromCustomersCommand)
export class LearnFromCustomersHandler implements ICommandHandler<LearnFromCustomersCommand> {
  private readonly logger = new Logger(LearnFromCustomersHandler.name);

  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(CUSTOMER_MEMORY_REPOSITORY) private readonly repository: ICustomerMemoryRepository,
    @Inject(MEMORY_LEARNER) private readonly learner: IMemoryLearner,
    private readonly meter: AssistantMeter,
  ) {}

  async execute(): Promise<void> {
    const { memory } = await this.meter.settingsForAgent();
    const canLearn = memory.enabled && memory.categories.preferences;
    await this.repository.removeTurnsBefore(new Date(Date.now() - (canLearn ? MAX_WAIT_MS : 0)));
    if (!canLearn) return;
    const turns = await this.repository.listTurns(LIMITS);
    for (const userId of new Set(turns.map((turn) => turn.userId)))
      try {
        await this.learn(
          userId,
          turns.filter((turn) => turn.userId === userId),
          memory,
        );
      } catch (error) {
        // The next minute tries again. Never what the customer said: it may be private.
        this.logger.warn(`Nothing learned: ${error instanceof Error ? error.name : 'unknown'}`);
      }
  }

  private async learn(userId: number, turns: readonly ICustomerTurn[], memory: object): Promise<void> {
    const known = await this.repository.listFacts(userId);
    const { facts, costVnd } = await this.learner.learn({
      messages: turns.flatMap(({ said, answered }) => [
        { role: 'user' as const, text: said },
        { role: 'assistant' as const, text: answered },
      ]),
      known: known.map(({ kind, text, quote, learnedAt }) => ({ kind, text, quote, learnedAt })),
      memory,
    });
    await this.meter.charge(costVnd);
    const [before, after] = [new Set(known.map(keyOf)), new Set(facts.map(keyOf))];
    await this.unitOfWork.run(async (transaction) => {
      const removed = await this.repository.removeTurns(
        turns.map(({ id }) => id),
        transaction,
      );
      // The customer deleted everything meanwhile, or another worker was faster.
      if (removed < turns.length) return;
      // Only the differences, so that a fact the customer just deleted does not come back.
      await this.repository.removeFacts(
        known.filter((fact) => !after.has(keyOf(fact))).map(({ id }) => id),
        transaction,
      );
      await this.repository.addFacts(
        userId,
        facts.filter((fact) => !before.has(keyOf(fact))),
        transaction,
      );
    });
  }
}
