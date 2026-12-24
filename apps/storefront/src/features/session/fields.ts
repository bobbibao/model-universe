/** The rules of the server for what a visitor types; the server checks them again. */
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 128;
export const HOME_ADDRESS_MIN = 4;
export const CODE_LENGTH = 6;
export const PHONE_PATTERN = /^\+?[0-9\s.-]{8,15}$/;
/** One more email or code may be asked for after this time. */
export const RESEND_SECONDS = 60;
