/** A member brings a friend: both get points, the member who shared the code more. */
export const REFERRAL_POINTS = { referrer: 50, newcomer: 20 } as const;

/** A member gets points for at most this many friends in `REFERRAL_LIMIT_DAYS`; their friends always get theirs. */
export const REFERRAL_LIMIT = 10;
export const REFERRAL_LIMIT_DAYS = 30;

/** Whoever did not enter a code while signing up, like everybody with Google, can still do it this long. */
export const REFERRAL_ENTRY_DAYS = 7;
