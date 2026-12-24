import { randomUUID } from 'node:crypto';
import { Inject, Logger } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { LRUCache } from 'lru-cache';
import type { z } from 'zod';
import { DomainError } from '#common/domain/domain.error.js';
import { UnavailableError } from '#common/domain/errors.js';
import { IdentityFacade } from '../../../../../customers/identity/index.js';
import { customerPath, productKeyOf, productPath } from '../../../domain/customer-path.js';
import { ASSISTANT_TEXTS } from '../../assistant-texts.js';
import { customerDecisionSchema, customerReadSchema, withoutNulls } from '../../customer-action.schema.js';
import {
  CUSTOMER_PLANNER,
  type CustomerSubject,
  type ICustomerPlanner,
  type ReplyPiece,
} from '../../ports/customer.planner.interface.js';
import { ActionChecker, type CheckedAction } from '../../services/action.checker.js';
import { AssistantMeter } from '../../services/assistant.meter.js';
import { CustomerReader } from '../../services/customer.reader.js';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import { AnswerCustomerQuery, type IAssistantReply, type ICustomerQuestion } from './answer-customer.query.js';
import { TurnFacts } from './turn-facts.js';

/** Rounds that may still ask for data; one more has to answer. */
const READ_ROUNDS = 3;
const MAX_READS = 4;
const MAX_ACTIONS = 4;
const MAX_ANSWER_LENGTH = 12_000;
const TURN_MS = 180_000;
const SHARED_REPLY_MS = 300_000;

type Decision = z.output<typeof customerDecisionSchema>;

/** The same question in other letters, spaces or marks at the end. */
const questionKey = ({ message, locale, path }: ICustomerQuestion): string => {
  const words = message
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[\s?!.]+$/, '');
  return JSON.stringify([words, locale, path]);
};

/**
 * One question to the shopping assistant. The agent only decides: this reads what it asks for, a few rounds long, and
 * checks what it proposes. Products, prices and pages come from the shop, never from the model.
 */
@QueryHandler(AnswerCustomerQuery)
export class AnswerCustomerHandler implements IQueryHandler<AnswerCustomerQuery> {
  private readonly logger = new Logger(AnswerCustomerHandler.name);
  /** Answers to what guests ask first, such as the policies. Never one with a price or a stock in it. */
  private readonly sharedReplies = new LRUCache<string, IAssistantReply>({ max: 500, ttl: SHARED_REPLY_MS });

  constructor(
    @Inject(CUSTOMER_PLANNER) private readonly planner: ICustomerPlanner,
    private readonly products: ProductsFacade,
    private readonly identity: IdentityFacade,
    private readonly reader: CustomerReader,
    private readonly checker: ActionChecker,
    private readonly meter: AssistantMeter,
  ) {}

  async execute(query: AnswerCustomerQuery): Promise<IAssistantReply> {
    const { question, customerUserId, signal, onProgress } = query;
    const isFirstOfGuest = customerUserId === null && question.history.length === 0 && question.cart.length === 0;
    const key = questionKey(question);
    const shared = isFirstOfGuest ? this.sharedReplies.get(key) : undefined;
    if (shared) {
      onProgress({ type: 'progress', step: 'cached' });
      return shared;
    }
    const timeout = AbortSignal.timeout(TURN_MS);
    let spentVnd = 0;
    const onCost = (costVnd: number): void => {
      spentVnd += costVnd;
    };
    try {
      const { reply, isTimeless } = await this.answer(query, AbortSignal.any([signal, timeout]), onCost);
      if (isFirstOfGuest && isTimeless) this.sharedReplies.set(key, reply);
      return reply;
    } catch (error) {
      if (!timeout.aborted || signal.aborted) throw error;
      throw new UnavailableError('The assistant took too long.', { reason: 'ASSISTANT_TIMED_OUT', cause: error });
    } finally {
      await this.meter.charge(spentVnd);
    }
  }

  private async answer(
    { question, customerUserId, onProgress }: AnswerCustomerQuery,
    signal: AbortSignal,
    onCost: (costVnd: number) => void,
  ): Promise<{ readonly reply: IAssistantReply; readonly isTimeless: boolean }> {
    const { message, locale, history, cart } = question;
    const facts = new TurnFacts();
    const settings = await this.meter.settingsForAgent();
    const path = await this.openPage(question.path, facts);
    const subject: CustomerSubject = customerUserId === null ? `guest:${randomUUID()}` : `user:${customerUserId}`;
    const customer =
      customerUserId === null ? null : (await this.identity.publicAuthorsOf([customerUserId])).get(customerUserId);
    let route: Decision['route'];
    let round = 0;

    const onPiece = (piece: ReplyPiece): void => {
      onProgress(piece.type === 'products' ? { type: 'products', products: facts.cardsOf(piece.productIds) } : piece);
    };
    const plan = async (readsAllowed: boolean): Promise<Decision> => {
      signal.throwIfAborted();
      onProgress({ type: 'progress', step: readsAllowed ? (round++ === 0 ? 'thinking' : 'analyzing') : 'writing' });
      const request = {
        ...{ message, locale, history, path, cart, readsAllowed },
        ...facts.forAgent(locale),
        ...(route && { route }),
        loggedIn: customerUserId !== null,
        customer: customer ? { name: customer.name } : null,
        settings,
      };
      const decision = customerDecisionSchema.parse(
        await this.planner.decide({ subject, request, signal, onPiece, onCost }),
      );
      signal.throwIfAborted();
      route = decision.route ?? route;
      return decision;
    };

    const asked = new Set<string>();
    const isNew = (read: unknown): boolean => {
      const { size } = asked;
      return asked.add(JSON.stringify(read)).size > size;
    };
    let decision = await plan(true);
    while (decision.reads.length > 0) {
      const reads = decision.reads.slice(0, MAX_READS).filter(isNew);
      for (const read of reads) {
        signal.throwIfAborted();
        await this.read(read, facts, { question, customerUserId, onProgress });
      }
      const canRead = reads.length > 0 && round < READ_ROUNDS;
      decision = await plan(canRead);
      if (!canRead) break;
    }
    const reply = await this.replyOf(decision, facts, { customerUserId, locale });
    signal.throwIfAborted();
    return { reply, isTimeless: reply.actions.length === 0 && facts.isTimeless };
  }

  /** The agent knows a product page by the id of the product. */
  private async openPage(page: string, facts: TurnFacts): Promise<string> {
    const path = customerPath(page) ?? '/';
    const key = productKeyOf(path);
    if (key === null) return path;
    try {
      const product = await this.products.getForCustomers(key);
      facts.showsPage(product);
      return productPath(product.id);
    } catch (error) {
      if (error instanceof DomainError) return '/';
      throw error;
    }
  }

  private async read(
    tool: unknown,
    facts: TurnFacts,
    { question, customerUserId, onProgress }: Pick<AnswerCustomerQuery, 'question' | 'customerUserId' | 'onProgress'>,
  ): Promise<void> {
    const { data: read } = customerReadSchema.safeParse(withoutNulls(tool));
    if (!read) {
      facts.addFailure(tool, 'There is no such read.');
      return;
    }
    onProgress({ type: 'progress', step: 'read', kind: read.kind });
    try {
      facts.add(read, await this.reader.read(read, customerUserId, question));
    } catch (error) {
      // The model learns what a customer would, nothing about our database.
      if (!(error instanceof DomainError)) this.logger.error(error);
      facts.addFailure(tool, error instanceof DomainError ? error.message : 'This could not be read.');
    }
  }

  private async replyOf(
    decision: Decision,
    facts: TurnFacts,
    {
      customerUserId,
      locale,
    }: { readonly customerUserId: number | null; readonly locale: ICustomerQuestion['locale'] },
  ): Promise<IAssistantReply> {
    const texts = ASSISTANT_TEXTS[locale];
    const proposals = decision.actions.slice(0, MAX_ACTIONS);
    const actions: CheckedAction[] = [];
    for (const proposal of proposals) {
      const action = await this.checker.check(proposal, customerUserId);
      if (action) actions.push(action);
    }
    if (actions.length < proposals.length)
      this.logger.warn(`Left out ${proposals.length - actions.length} proposals that do not fit the shop.`);
    // The model could say that something is done: nothing is until the customer confirms it.
    const notices = [
      ...(actions.length < proposals.length ? [texts.dropped] : []),
      ...(actions.length > 0 ? [texts.pending] : []),
    ];
    return {
      answer: [decision.answer.slice(0, MAX_ANSWER_LENGTH) || texts.fallback, ...notices].join('\n\n'),
      products: decision.productIds.length > 0 ? facts.cardsOf(decision.productIds) : facts.firstCards(),
      sources: facts.sourcePages(),
      actions,
    };
  }
}
