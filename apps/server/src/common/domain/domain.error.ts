export type ErrorCode =
  'invalid_request' | 'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'rate_limited' | 'unavailable';

interface IDomainErrorOptions extends ErrorOptions {
  /** A stable UPPER_SNAKE_CASE name clients can translate, such as `PAYMENT_EXPIRED`. */
  readonly reason?: string;
  /** The same request can succeed later without a change. */
  readonly isRetryable?: boolean;
}

/** An expected failure. The exception filter answers `{ error, code, reason?, retryable? }`. */
export abstract class DomainError extends Error {
  abstract readonly code: ErrorCode;
  readonly reason: string | undefined;
  readonly isRetryable: boolean;

  constructor(message: string, { reason, isRetryable = false, ...options }: IDomainErrorOptions = {}) {
    super(message, options);
    this.name = new.target.name;
    this.reason = reason;
    this.isRetryable = isRetryable;
  }
}
