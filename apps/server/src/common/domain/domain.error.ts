export type ErrorCode =
  'invalid_request' | 'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'rate_limited' | 'unavailable';

export interface IErrorDetail {
  /** The field in the request, such as `lines.0.sku`. */
  readonly path: string;
  readonly message: string;
  /** Like the reason of the whole error, when each entry of a list has one of its own. */
  readonly reason?: string;
}

interface IDomainErrorOptions extends ErrorOptions {
  /** A stable UPPER_SNAKE_CASE name clients can translate, such as `PAYMENT_EXPIRED`. */
  readonly reason?: string;
  /** The same request can succeed later without a change. */
  readonly isRetryable?: boolean;
  /** What is wrong with each field, when only the database could tell. */
  readonly details?: readonly IErrorDetail[];
}

/** An expected failure. The exception filter answers `{ error, code, reason?, details?, retryable? }`. */
export abstract class DomainError extends Error {
  abstract readonly code: ErrorCode;
  readonly reason: string | undefined;
  readonly isRetryable: boolean;
  readonly details: readonly IErrorDetail[] | undefined;

  constructor(message: string, { reason, isRetryable = false, details, ...options }: IDomainErrorOptions = {}) {
    super(message, options);
    this.name = new.target.name;
    this.reason = reason;
    this.isRetryable = isRetryable;
    this.details = details;
  }
}
