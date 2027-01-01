/** Days of the shop's calendar in Vietnam, written `YYYY-MM-DD`: they sort and compare as text. */
const TIME_ZONE = 'Asia/Ho_Chi_Minh';
const DAY_MS = 86_400_000;

// Canada writes dates as YYYY-MM-DD.
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const offsetFormat = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, timeZoneName: 'longOffset' });

/** The day it is in the shop at this moment. */
export const businessDay = (at: Date): string => dayFormat.format(at);

/** The moment the clock in the shop shows this time (`HH:MM`) on this day. */
export const businessTime = (day: string, clock = '00:00'): Date => {
  const offset = offsetFormat.format(new Date(`${day}T${clock}Z`)).replace(/^.*GMT/, '');
  return new Date(`${day}T${clock}${offset}`);
};

export const addDays = (day: string, count: number): string =>
  new Date(Date.parse(day) + count * DAY_MS).toISOString().slice(0, 10);

/** The Monday of the week this day is in: the week of the shop starts then. */
export const weekStartOf = (day: string): string => addDays(day, -((new Date(day).getUTCDay() + 6) % 7));
