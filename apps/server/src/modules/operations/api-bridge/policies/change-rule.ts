export type Input = Readonly<Record<string, unknown>>;

/** A read whose answer says how things are now. */
export interface ILook {
  readonly operation: string;
  readonly input: Input;
  /** The one that counts, when the read answers a list. */
  readonly isRecord?: (item: Input) => boolean;
  /** Which list, when the answer has several. */
  readonly list?: string;
}

/** How an application may change something. */
export interface IChangeRule {
  /** What will happen, for the person who confirms it. */
  readonly sentence: string;
  /** The shop pays, or commits a budget: a person enters the code of their authenticator app on a page of the shop. */
  readonly isCodeRequired?: boolean | ((body: Input) => boolean);
  /** What the confirmation shows and compares; left out: the record in the path, see `StateReader`. */
  readonly looks?: (input: Input) => readonly ILook[];
}

/** One read, with these inputs of the change. */
export const look = (operation: string, ...names: string[]) => {
  return (input: Input): ILook[] => [
    { operation, input: Object.fromEntries(names.map((name) => [name, input[name]])) },
  ];
};
