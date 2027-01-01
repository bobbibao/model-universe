import { DomainError } from './domain.error.js';

/** Too many requests; the answer names the wait in `Retry-After`. */
export class RateLimitedError extends DomainError {
  readonly code = 'rate_limited';

  constructor(
    message: string,
    readonly retryAfterSeconds: number,
    reason: string,
  ) {
    super(message, { reason, isRetryable: true });
  }
}
