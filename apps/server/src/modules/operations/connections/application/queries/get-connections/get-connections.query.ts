import { Query } from '@nestjs/cqrs';
import type { Audience, ConnectionScope } from '../../../domain/connection-scope.js';

export interface IConnectionView {
  readonly id: number;
  readonly application: string;
  readonly returnHost: string;
  readonly scopes: readonly ConnectionScope[];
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
