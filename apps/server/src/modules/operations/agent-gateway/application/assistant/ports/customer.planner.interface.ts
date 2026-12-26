/** A customer by account, or a guest by an id that lives as long as one question. */
export type CustomerSubject = `user:${number}` | `guest:${string}`;

/** A piece of an answer while the model writes it; the decision at the end is what counts. */
export type ReplyPiece =
  | { readonly type: 'products'; readonly productIds: readonly number[] }
  | { readonly type: 'answer'; readonly delta: string }
  /** Drop what was shown: the answer begins again. */
  | { readonly type: 'restart' };

export interface ICustomerPlannerCall {
  readonly subject: CustomerSubject;
  readonly request: object;
  /** Of the browser: it went away. */
  readonly signal: AbortSignal;
  readonly onPiece: (piece: ReplyPiece) => void;
  /** What a part of the run cost; it can come more than once. */
  readonly onCost: (costVnd: number) => void;
}

/** The `customer_assistant` graph: it reads and changes nothing itself and keeps no thread. */
export interface ICustomerPlanner {
  /** Answers with what the graph decided, not checked. */
  decide(call: ICustomerPlannerCall): Promise<unknown>;
}

export const CUSTOMER_PLANNER = Symbol('CUSTOMER_PLANNER');
