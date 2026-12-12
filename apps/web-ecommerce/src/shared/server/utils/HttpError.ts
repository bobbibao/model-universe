// Expected business/validation failure raised by services; controllers turn it into an ApiResponse.
export default class HttpError extends Error {
  statusCode: number;
  validationMessages?: string[];
  code?: string;
  params?: Record<string, string | number>;
  // A failure of the system or of an outside service (a carrier, the payment gateway), not something the customer can
  // fix. Customers never see its message: they get a friendly one with a reference, and the shop is alerted
  // (ApiBase.Controller.handleError, SystemIncidentService).
  technical = false;

  constructor(
    statusCode: number,
    message: string,
    validationMessages?: string[],
    code?: string,
    params?: Record<string, string | number>,
  ) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.validationMessages = validationMessages;
    this.code = code;
    this.params = params;
  }

  static badRequest(message: string, validationMessages?: string[], code?: string) {
    return new HttpError(400, message, validationMessages, code);
  }

  static unauthorized(message = 'Sign in to continue.') {
    return new HttpError(401, message, undefined, 'AUTH_REQUIRED');
  }

  static forbidden(message = 'You are not permitted to perform this action.') {
    return new HttpError(403, message, undefined, 'FORBIDDEN');
  }

  static notFound(message = 'The requested record was not found.') {
    return new HttpError(404, message, undefined, 'NOT_FOUND');
  }

  static conflict(message: string, code?: string) {
    return new HttpError(409, message, undefined, code);
  }

  static policyApprovalRequired(domain: string) {
    return new HttpError(
      409,
      `An approved ${domain} policy is required before this transaction.`,
      undefined,
      'POLICY_APPROVAL_REQUIRED',
      { domain },
    );
  }

  static serviceUnavailable(message: string, code = 'SERVICE_UNAVAILABLE') {
    return HttpError.technicalError(503, message, code);
  }

  // A technical failure (see `technical`) with the status the caller should get.
  static technicalError(statusCode: number, message: string, code = 'SERVICE_UNAVAILABLE') {
    const error = new HttpError(statusCode, message, undefined, code);
    error.technical = true;
    return error;
  }

  static tooManyRequests(message: string) {
    return new HttpError(429, message);
  }
}
