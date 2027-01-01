/** The bank or provider reference of real money, upper-case. */
export const EXTERNAL_REFERENCE_PATTERN = /^[A-Z0-9:_.-]{8,128}$/;

export { equivalentReferences, providerReference } from '@mu/domain';
