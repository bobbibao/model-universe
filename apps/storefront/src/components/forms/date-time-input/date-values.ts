const two = (value: number): string => String(value).padStart(2, '0');

/** `2026-12-25`, or `2026-12-25T08:05`, on the clock of the device. */
export const dateValue = (date: Date, hasTime = false): string => {
  const day = `${String(date.getFullYear())}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return hasTime ? `${day}T${two(date.getHours())}:${two(date.getMinutes())}` : day;
};

/** `undefined` for anything that is no day of the calendar. */
export const parseDateValue = (value: string | undefined): Date | undefined => {
  if (value === undefined || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value)) return undefined;
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0] = value.split(/[-T:]/).map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  return dateValue(date, true) === (value.includes('T') ? value : `${value}T00:00`) ? date : undefined;
};
