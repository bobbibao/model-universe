import { Query } from '@nestjs/cqrs';
import type { Audience, ConnectionScope } from '../../../domain/connection-scope.js';

export interface IConnectionView {
  readonly id: number;
  readonly application: string;
  readonly returnHost: string;
  /** What the person allowed, with what is blocked now. */
  readonly scopes: readonly ConnectionScope[];
  readonly blockedScopes: readonly ConnectionScope[];
  /** Who allowed it, in whose name it works. */
  readonly allowedBy: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly lastUsedAt: Date | null;
}

/** The open connections of one audience: of everybody, or of one person. */
export class GetConnectionsQuery extends Query<readonly IConnectionView[]> {
  constructor(
    readonly audience: Audience,
    readonly userId?: number,
  ) {
    super();
  }
}
