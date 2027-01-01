import { Query } from '@nestjs/cqrs';

/** A proposal that is over, as the agent remembers it. */
export interface IFinishedCase {
  readonly threadId: string;
  readonly kind: string | null;
  readonly outcome: string | null;
  /** How the numbers of the shop changed; `null` when nothing was measured. */
  readonly verdict: string | null;
  /** What was found, decided, done and measured. */
  readonly story: string;
  readonly lessons: readonly string[];
  readonly closedAt: string;
}

/** What the agent learned from proposals that are over: those most like `words`, or without words any of them. */
export class SearchCasesQuery extends Query<readonly IFinishedCase[]> {
  constructor(
    readonly words: string,
    readonly limit: number,
    readonly userId: number,
  ) {
    super();
  }
}
