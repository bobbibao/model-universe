/** One request of a scenario and what the shop answered. */
export interface IStep {
  readonly request: string;
  readonly body?: unknown;
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly response: unknown;
}
