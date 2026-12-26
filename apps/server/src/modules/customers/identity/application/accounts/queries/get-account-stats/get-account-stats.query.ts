import { Query } from '@nestjs/cqrs';

/** Customers only, without staff and admins. */
export interface IAccountStats {
  readonly total: number;
  readonly new30Days: number;
  /** With a delivered order; `null` when the server does not know. */
  readonly purchased: number | null;
  /** With two or more delivered orders; `null` when the server does not know. */
  readonly repeat: number | null;
}

/** The figures above the list of customers. */
export class GetAccountStatsQuery extends Query<IAccountStats> {}
