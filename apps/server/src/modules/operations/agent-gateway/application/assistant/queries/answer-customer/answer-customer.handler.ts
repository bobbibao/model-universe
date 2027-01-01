import { randomUUID } from 'node:crypto';
import { Inject, Logger } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { LRUCache } from 'lru-cache';
import type { z } from 'zod';
import { DomainError } from '#common/domain/domain.error.js';
import { UnavailableError } from '#common/domain/errors.js';
import { IdentityFacade } from '../../../../../../customers/identity/index.js';
import { customerPath, productKeyOf, productPath, unknownPagesIn } from '../../../../domain/assistant/customer-path.js';
import { ASSISTANT_TEXTS } from '../../assistant-texts.js';
import { customerDecisionSchema, customerReadSchema, withoutNulls } from '../../customer-action.schema.js';
import {
  CUSTOMER_MEMORY_REPOSITORY,
  type ICustomerMemoryRepository,
} from '../../ports/customer-memory.repository.interface.js';
import {
  CUSTOMER_PLANNER,
  type CustomerSubject,
  type ICustomerPlanner,
  type ReplyPiece,
} from '../../ports/customer.planner.interface.js';
import { ANSWER_TIERS, type AnswerTier, type NumberCheck } from '../../ports/assistant-answer.repository.interface.js';
import { AnswerJournal } from '../../services/answer.journal.js';
import { ActionChecker, type CheckedAction } from '../../../actions/services/action.checker.js';
import { AssistantMeter } from '../../services/assistant.meter.js';
import { CustomerProfileReader } from '../../services/customer-profile.reader.js';
import { CustomerReader } from '../../services/customer.reader.js';
import { ProductsFacade } from '../../../../../../catalog/products/index.js';
import {
  knownNumbersOf,
  unknownNumbersIn,
  withoutWrongSentences,
} from '../../../../domain/assistant/stated-numbers.js';
import { AnswerGate } from './answer.gate.js';
import { AnswerCustomerQuery, type IAssistantReply, type ICustomerQuestion } from './answer-customer.query.js';
import { TurnFacts } from './turn-facts.js';

/** Rounds that may still ask for data; one more has to answer. */
const READ_ROUNDS = 3;
const MAX_READS = 4;
const MAX_ACTIONS = 4;
const MAX_ANSWER_LENGTH = 12_000;
const TURN_MS = 180_000;
const SHARED_REPLY_MS = 300_000;
/** The tiers that answer without a model. */
const NO_MODEL: ReadonlySet<string> = new Set(['code', 'reflex']);

type Decision = z.output<typeof customerDecisionSchema>;

interface IAnswered {
  readonly reply: IAssistantReply;
  readonly isTimeless: boolean;
  readonly tier: AnswerTier;
  readonly isHandoff: boolean;
  readonly turnId: string | null;
  readonly numberCheck: NumberCheck | null;
}
/** Without an answer of the agent. */
const NOTHING_SAID = { isHandoff: false, turnId: null, numberCheck: null } as const;

/** One the agent does not name is one of its models. */
const tierOf = (name: string | undefined): AnswerTier => ANSWER_TIERS.find((tier) => tier === name) ?? 'fast';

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
    private readonly journal: AnswerJournal,
    private readonly profiles: CustomerProfileReader,
    @Inject(CUSTOMER_MEMORY_REPOSITORY) private readonly memory: ICustomerMemoryRepository,
  ) {}

  async execute(query: AnswerCustomerQuery): Promise<IAssistantReply> {
    const { question, customerUserId, visitorKey, signal } = query;
    const startedAt = performance.now();
    let firstWordAt: number | undefined;
    const onProgress: typeof query.onProgress = (progress) => {
      if (progress.type === 'answer') firstWordAt ??= performance.now();
      query.onProgress(progress);
    };
    const keep = async (answered: Omit<IAnswered, 'reply' | 'isTimeless'>, costVnd: number) => {
      const endedAt = performance.now();
      const firstWordMs = Math.round((firstWordAt ?? endedAt) - startedAt);
      const { tier, isHandoff, turnId, numberCheck } = answered;
      const numbers = { visitorKey, tier, isHandoff, turnId, numberCheck, costVnd };
      await this.journal.keep({ ...numbers, firstWordMs, totalMs: Math.round(endedAt - startedAt) }, question);
    };
    const isFirstOfGuest = customerUserId === null && question.history.length === 0 && question.cart.length === 0;
    const key = questionKey(question);
    const shared = isFirstOfGuest ? this.sharedReplies.get(key) : undefined;
    if (shared) {
      onProgress({ type: 'progress', step: 'cached' });
      await keep({ tier: 'shared', ...NOTHING_SAID }, 0);
      return shared;
    }
    const timeout = AbortSignal.timeout(TURN_MS);
    let spentVnd = 0;
    const onCost = (costVnd: number): void => {
      spentVnd += costVnd;
    };
    try {
      const answered = await this.answer(
        { question, customerUserId, visitorKey, onProgress },
        AbortSignal.any([signal, timeout]),
        onCost,
      );
      if (isFirstOfGuest && answered.isTimeless) this.sharedReplies.set(key, answered.reply);
      await keep(answered, spentVnd);
      return answered.reply;
    } catch (error) {
      // Who went away did not wait for an answer.
      if (!signal.aborted) await keep({ tier: 'failed', ...NOTHING_SAID }, spentVnd);
      if (!timeout.aborted || signal.aborted) throw error;
      throw new UnavailableError('The assistant took too long.', { reason: 'ASSISTANT_TIMED_OUT', cause: error });
    } finally {
      await this.meter.charge(spentVnd);
    }
  }

  private async answer(
    {
      question,
      customerUserId,
      visitorKey,
      onProgress,
    }: Pick<AnswerCustomerQuery, 'question' | 'customerUserId' | 'visitorKey' | 'onProgress'>,
    signal: AbortSignal,
    onCost: (costVnd: number) => void,
  ): Promise<IAnswered> {
    const { message, locale, history, cart } = question;
    const facts = new TurnFacts();
    const settings = await this.meter.settingsForAgent();
    const path = await this.openPage(question.path, facts);
    const subject: CustomerSubject = customerUserId === null ? `guest:${randomUUID()}` : `user:${customerUserId}`;
    const { enabled: isMemoryOn, categories } = settings.memory;
    const [customer, profile] =
      customerUserId === null
        ? [null, null]
        : await Promise.all([
            this.identity.publicAuthorsOf([customerUserId]).then((authors) => authors.get(customerUserId)),
            isMemoryOn ? this.profiles.read(customerUserId, categories) : null,
          ]);
    const said = [message, ...history.filter(({ role }) => role === 'user').map(({ text }) => text)];
    let route: Decision['route'];
    let round = 0;
    let known = knownNumbersOf(null, said);
    /** The numbers nobody read and the pages that do not exist. */
    const inventedIn = (text: string) => [...unknownNumbersIn(text, known), ...unknownPagesIn(text)];
    const isRight = (sentence: string) => inventedIn(sentence).length === 0;

    const onPiece = (piece: ReplyPiece): void => {
      onProgress(piece.type === 'products' ? { type: 'products', products: facts.cardsOf(piece.productIds) } : piece);
    };
    const plan = async (readsAllowed: boolean, invented: readonly string[] = []): Promise<Decision> => {
      signal.throwIfAborted();
      onProgress({ type: 'progress', step: readsAllowed ? (round++ === 0 ? 'thinking' : 'analyzing') : 'writing' });
      const request = {
        ...{ message, locale, history, path, cart, readsAllowed },
        ...facts.forAgent(locale),
        ...(route && { route }),
        loggedIn: customerUserId !== null,
        customer: customer ? { name: customer.name } : null,
        settings,
        visitor: visitorKey,
        ...(profile && { profile }),
        ...(invented.length > 0 && { wrongNumbers: invented }),
      };
      known = knownNumbersOf([facts.numbersFor(locale), profile], said);
      const gate = new AnswerGate(onPiece, isRight);
      const decision = customerDecisionSchema.parse(
        await this.planner.decide({
          subject,
          request,
          signal,
          onPiece: (piece) => {
            gate.pass(piece);
          },
          onCost,
        }),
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
    let numberCheck: NumberCheck | null = null;
    const isOfModel = !NO_MODEL.has(decision.tier ?? '');
    const invented = isOfModel ? inventedIn(decision.answer) : [];
    if (invented.length > 0) {
      onPiece({ type: 'restart' });
      const corrected = await this.unlessItFails(() => plan(false, invented), signal);
      decision = corrected ?? decision;
      numberCheck = isRight(decision.answer) ? 'corrected' : 'shortened';
      decision = { ...decision, answer: withoutWrongSentences(decision.answer, isRight) };
    }
    const reply = await this.replyOf(decision, facts, { customerUserId, locale });
    signal.throwIfAborted();
    // A greeting or the state of an order says nothing about a customer.
    const isLearnedFrom = isMemoryOn && categories.preferences && !NO_MODEL.has(decision.tier ?? '');
    if (customerUserId !== null && isLearnedFrom) await this.remember(customerUserId, message, reply.answer);
    return {
      reply,
      isTimeless: reply.actions.length === 0 && facts.isTimeless,
      tier: tierOf(decision.tier),
      isHandoff: decision.handoff ?? false,
      turnId: decision.turnId ?? null,
      numberCheck,
    };
  }

  /** The first answer without its wrong sentences is better than none. */
  private async unlessItFails(again: () => Promise<Decision>, signal: AbortSignal): Promise<Decision | null> {
    try {
      return await again();
    } catch (error) {
      signal.throwIfAborted();
      this.logger.warn(`An answer was not written again: ${error instanceof Error ? error.name : 'unknown'}`);
      return null;
    }
  }

  /** For the worker, which learns from it within minutes. The customer has their answer even when this fails. */
  private async remember(userId: number, said: string, answered: string): Promise<void> {
    try {
      await this.memory.addTurn({ userId, said, answered });
    } catch (error) {
      // Only the name: the rest of a database error can hold what the customer said.
      this.logger.error(`A turn was not kept: ${error instanceof Error ? error.name : 'unknown'}`);
    }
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
