import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ICustomerFact, INewCustomerFact } from '../../../domain/assistant/customer-fact.js';

/** What a customer said and was answered; nothing was learned from it yet. */
export interface ICustomerTurn {
  readonly id: number;
  readonly userId: number;
  readonly said: string;
  readonly answered: string;
}

export interface ICustomerMemoryRepository {
  /** The latest first. */
  listFacts(userId: number): Promise<ICustomerFact[]>;
  /** One that is there already stays as it is. */
  addFacts(userId: number, facts: readonly INewCustomerFact[], transaction: ITransaction): Promise<void>;
  /** `false` when this customer has no such fact. */
  removeFact(userId: number, factId: number): Promise<boolean>;
  removeFacts(factIds: readonly number[], transaction: ITransaction): Promise<void>;
  /** All that is kept about the customer, what waits to be learned included. */
  removeAll(userId: number, transaction: ITransaction): Promise<void>;
  removeFactsBefore(learnedBefore: Date): Promise<void>;
  addTurn(turn: Omit<ICustomerTurn, 'id'>): Promise<void>;
  /** The oldest first: some turns of some customers. */
  listTurns(limits: { readonly customers: number; readonly turnsEach: number }): Promise<ICustomerTurn[]>;
  /** How many of them were still there. */
  removeTurns(turnIds: readonly number[], transaction: ITransaction): Promise<number>;
  removeTurnsBefore(createdBefore: Date): Promise<void>;
}

export const CUSTOMER_MEMORY_REPOSITORY = Symbol('CUSTOMER_MEMORY_REPOSITORY');
