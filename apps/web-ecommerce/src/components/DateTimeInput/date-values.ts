export const dateValue = (date: Date, time = false) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return time ? `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}` : day;
};

export function parseDateValue(value?: string | number) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value)) return undefined;
  const [year, month, day, hour = 0, minute = 0] = value.split(/[-T:]/).map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date.getHours() === hour &&
    date.getMinutes() === minute
    ? date
    : undefined;
}

// A form's date (and time) in the browser's own time zone as an ISO instant, so the server never reads a bare clock
// time in its own zone (UTC in production). '' when the value is empty or not a real date.
export const localInstant = (date: string, time = '00:00') => {
  const parsed = parseDateValue(`${date}T${time.slice(0, 5)}`);
  if (!parsed) return '';
  const seconds = Number(time.slice(6, 8)) || 0;
  return new Date(parsed.getTime() + seconds * 1000).toISOString();
};
