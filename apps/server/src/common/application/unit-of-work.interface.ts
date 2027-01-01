/** An open database transaction. Use cases only pass it along; repositories know what it is. */
export interface ITransaction {
  afterCommit(work: () => void): unknown;
}

export interface IUnitOfWork {
  /** Commits when `work` resolves, rolls back and rethrows when it rejects. Never call an outside service inside. */
  run<T>(work: (transaction: ITransaction) => Promise<T>): Promise<T>;
}

export const UNIT_OF_WORK = Symbol('UNIT_OF_WORK');
