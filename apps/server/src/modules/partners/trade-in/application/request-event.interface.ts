/** What happened to a request or contract, by whom. Append-only. */
export interface INewRequestEvent {
  /** The buyback request or pawn contract. */
  readonly requestId: number;
  /** `null`: the shop's own clock. */
  readonly actorUserId: number | null;
  readonly action: string;
  readonly details: Readonly<Record<string, unknown>>;
}

export interface IRequestEvent extends INewRequestEvent {
  readonly id: number;
  readonly createdAt: Date;
}
