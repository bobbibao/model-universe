import { CsvError, parse } from 'csv-parse/sync';
import { z } from 'zod';
import { businessTime } from '#common/domain/business-day.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { type IFieldError, MAX_PRICE_VND, MAX_TITLE_LENGTH } from '../policies/market.policy.js';

const COLUMNS = ['competitor', 'sku', 'url', 'title', 'price_vnd', 'observed_at'] as const;
const EXAMPLE = 'Hobby ABC,SKU123,https://abc.example/san-pham/1,Motor Nuclear MNP-XH01 Bạch Khởi,720000,2026-09-30';
/** With the mark Excel needs to read Vietnamese letters. */
export const PRICE_FILE_TEMPLATE = `\uFEFF${COLUMNS.join(',')}\n${EXAMPLE}\n`;

const MAX_ROWS = 1000;

const emptyAsNull = <T extends z.ZodType>(schema: T, error = 'This value is not valid.') =>
  z.union([z.literal('').transform(() => null), schema], { error });

const rowSchema = z.object({
  competitor: z.string(),
  sku: emptyAsNull(z.string()),
  url: emptyAsNull(z.url({ protocol: /^https?$/ }).max(255), 'This is not an http(s) address.'),
  title: emptyAsNull(z.string().transform((title) => title.slice(0, MAX_TITLE_LENGTH))),
  /** "1.250.000", "1,250,000 ₫" and "1250000" are the same price. */
  price_vnd: z
    .string()
    .transform((text) => text.replace(/[\s.,₫đ]|VND/gi, ''))
    .pipe(z.string().regex(/^\d+$/, 'This is not a price in VND.'))
    .transform(Number)
    .pipe(z.int().min(1).max(MAX_PRICE_VND)),
  /** Today when nobody wrote a day. */
  observed_at: emptyAsNull(
    z.iso.date().transform((day) => businessTime(day, '12:00')),
    'Write the day as YYYY-MM-DD.',
  ),
});

interface IPriceRow {
  /** As a spreadsheet numbers it: the first one holds the names of the columns. */
  readonly number: number;
  readonly values: z.output<typeof rowSchema>;
}

const readRecords = (csv: string): Record<string, string>[] => {
  try {
    return parse<Record<string, string>>(csv, { bom: true, columns: true, skip_empty_lines: true, trim: true });
  } catch (error) {
    if (!(error instanceof CsvError)) throw error;
    throw new InvalidRequestError(`The file cannot be read: ${error.message}`, { reason: 'PRICE_FILE_UNREADABLE' });
  }
};

/** The rows of a file that follows the template, and what is wrong with the others. */
export const readPriceFile = (csv: string): { readonly rows: IPriceRow[]; readonly errors: IFieldError[] } => {
  const records = readRecords(csv);
  const [first] = records;
  if (!first || records.length > MAX_ROWS)
    throw new InvalidRequestError(`Send 1 to ${MAX_ROWS} prices in one file.`, { reason: 'PRICE_FILE_SIZE' });
  if (!COLUMNS.every((column) => column in first))
    throw new InvalidRequestError(`The file needs the columns ${COLUMNS.join(', ')}.`, {
      reason: 'PRICE_FILE_COLUMNS',
    });

  const rows: IPriceRow[] = [];
  const errors: IFieldError[] = [];
  for (const [index, record] of records.entries()) {
    const number = index + 2;
    const result = rowSchema.safeParse(record);
    if (result.success) rows.push({ number, values: result.data });
    else
      errors.push(
        ...result.error.issues.map(({ path, message }) => ({ path: `${number}.${path.join('.')}`, message })),
      );
  }
  return { rows, errors };
};
