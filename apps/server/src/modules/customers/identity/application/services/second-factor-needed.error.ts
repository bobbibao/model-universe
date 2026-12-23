import { ForbiddenError } from '#common/domain/errors.js';

/** The password was right and the person has to do one step more: no failed sign-in. */
export class SecondFactorNeededError extends ForbiddenError {}
