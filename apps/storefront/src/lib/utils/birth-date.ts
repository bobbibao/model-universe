export const OLDEST_BIRTH_DATE = '1900-01-01';

const VIETNAM_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's calendar date (`YYYY-MM-DD`) in Vietnam time. */
export const todayInVietnam = (): string => VIETNAM_DAY.format(new Date());

/** Whether an ISO calendar date is a real day from 1900-01-01 through today in Vietnam. */
export const isValidBirthDate = (value: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return false;
  return value >= OLDEST_BIRTH_DATE && value <= todayInVietnam();
};
