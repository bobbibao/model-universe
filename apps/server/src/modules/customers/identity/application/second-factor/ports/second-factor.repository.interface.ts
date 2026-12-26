import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { SecondFactor } from '../../../domain/second-factor/second-factor.entity.js';

export interface ISecondFactorRepository {
  hasEnabled(userId: number): Promise<boolean>;
  /** Locks it until the transaction ends; a new, empty one when the person has none. */
  lock(userId: number, transaction: ITransaction): Promise<SecondFactor>;
  save(factor: SecondFactor, transaction: ITransaction): Promise<void>;
  /** `false` when there was none. */
  remove(userId: number, transaction: ITransaction): Promise<boolean>;
}

export const SECOND_FACTOR_REPOSITORY = Symbol('SECOND_FACTOR_REPOSITORY');
