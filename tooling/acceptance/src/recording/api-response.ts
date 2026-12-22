/** One answer of a shop, with typed access to the values the next request needs. */
export class ApiResponse {
  readonly status: number;
  readonly headers: Headers;
  readonly body: unknown;

  constructor(status: number, headers: Headers, body: unknown) {
    this.status = status;
    this.headers = headers;
    this.body = body;
  }

  /** The value at a path such as `data.items.0.id`. */
  at(path: string): unknown {
    return path
      .split('.')
      .reduce<unknown>(
        (value, key) =>
          value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined,
        this.body,
      );
  }

  number(path: string): number {
    const value = this.at(path);
    if (typeof value !== 'number') throw this.unexpected(path, 'a number');
    return value;
  }

  text(path: string): string {
    const value = this.at(path);
    if (typeof value !== 'string') throw this.unexpected(path, 'text');
    return value;
  }

  list(path: string): readonly Record<string, unknown>[] {
    const value = this.at(path);
    if (!Array.isArray(value)) throw this.unexpected(path, 'a list');
    return value as Record<string, unknown>[];
  }

  private unexpected(path: string, expected: string): Error {
    return new Error(`Expected ${expected} at "${path}" of ${this.status} ${JSON.stringify(this.body).slice(0, 300)}`);
  }
}
