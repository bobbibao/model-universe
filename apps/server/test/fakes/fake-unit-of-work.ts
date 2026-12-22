import type { ITransaction, IUnitOfWork } from '../../src/common/application/unit-of-work.interface.js';

/** Runs the work and its after-commit callbacks; it cannot roll back, so atomicity is proved by database tests. */
export class FakeUnitOfWork implements IUnitOfWork {
  /** To prove that no transaction is open while an outside service is called. */
  openTransactions = 0;

  async run<T>(work: (transaction: ITransaction) => Promise<T>): Promise<T> {
    const callbacks: (() => void)[] = [];
    this.openTransactions++;
    try {
      const result = await work({ afterCommit: (callback) => callbacks.push(callback) });
      for (const callback of callbacks) callback();
      return result;
    } finally {
      this.openTransactions--;
    }
  }
}
