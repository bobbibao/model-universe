import { UnavailableError } from '#common/domain/errors.js';

interface IPlatformFailure {
  /** The platform refused: nothing happened there. Otherwise nobody knows. */
  readonly isRefused: boolean;
  readonly isRetryable?: boolean;
  readonly reason?: 'PLATFORM_ERROR' | 'PLATFORM_NOT_CONNECTED';
  readonly cause?: unknown;
}

/** Facebook or an ad platform refused, failed or did not answer. */
export class PlatformError extends UnavailableError {
  readonly isRefused: boolean;

  constructor(
    platform: string,
    message: string,
    { isRefused, isRetryable = false, reason = 'PLATFORM_ERROR', cause }: IPlatformFailure,
  ) {
    super(`${platform}: ${message}`, { reason, isRetryable, cause });
    this.isRefused = isRefused;
  }
}

/** The shop has no account there: nothing is sent, and nothing is pretended. */
export const notConnected = (platform: string): PlatformError =>
  new PlatformError(platform, 'the shop has not connected its account.', {
    isRefused: true,
    reason: 'PLATFORM_NOT_CONNECTED',
  });
