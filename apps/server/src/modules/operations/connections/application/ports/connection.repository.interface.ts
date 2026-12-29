import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Audience } from '../../domain/connection-scope.js';
import type { Connection, ConnectionEnd, INewConnection } from '../../domain/connection.entity.js';

export interface IConnectionRepository {
  /** `null` when there is a connection of this grant already. */
  add(connection: INewConnection, transaction: ITransaction): Promise<number | null>;
  find(id: number): Promise<Connection | null>;
  findByGrant(grantId: string): Promise<Connection | null>;
  /** Those that did not end, the newest first; `userId`: only of this person. */
  listNotEnded(audience: Audience, userId?: number): Promise<Connection[]>;
  /** How many people have one that did not end. */
  countPeople(audience: Audience): Promise<number>;
  /** Ends it with all its codes and tokens. `null` when it is not there, belongs to somebody else or ended already. */
  end(
    id: number,
    how: {
      readonly end: ConnectionEnd;
      readonly audience?: Audience | undefined;
      readonly userId?: number | undefined;
    },
    transaction: ITransaction,
  ): Promise<Connection | null>;
  /** Remembered to the minute. */
  markUsed(id: number, now: Date): Promise<void>;
}

export const CONNECTION_REPOSITORY = Symbol('CONNECTION_REPOSITORY');
