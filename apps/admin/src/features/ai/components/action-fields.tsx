import { DateTimeInput, FormField, formatIsoDateInTimeZone, getVietnamClockParts } from '@mu/ui';
import { MoneyField, TextAreaField, TextField } from '../../../components/forms/fields';

const LABELS: Readonly<Record<string, string>> = {
  percent: 'Mức giảm (%)',
  duration_days: 'Thời gian (ngày)',
  title: 'Tiêu đề',
  description: 'Mô tả công việc',
  due_in_days: 'Hạn xử lý (ngày)',
  add_items: 'Mục bổ sung vào danh sách kiểm tra (mỗi dòng một mục)',
  name: 'Tên chiến dịch',
  budget_vnd: 'Ngân sách chiến dịch',
  min_order_vnd: 'Đơn tối thiểu',
  usage_limit: 'Số lượt dùng tối đa',
  message: 'Nội dung bài đăng',
  scheduled_at: 'Thời điểm đăng',
  daily_budget_vnd: 'Ngân sách ngày',
  headline: 'Tiêu đề quảng cáo',
  primary_text: 'Nội dung quảng cáo',
  headlines: 'Các tiêu đề (mỗi dòng một tiêu đề)',
  descriptions: 'Các mô tả (mỗi dòng một mô tả)',
};
const NUMBERS = new Set(['percent', 'duration_days', 'due_in_days', 'usage_limit']);
const LONG_TEXTS = new Set(['message', 'description', 'primary_text']);

export const fieldLabel = (field: string): string => LABELS[field] ?? field;

const isMoney = (field: string): boolean => field.endsWith('_vnd');

/** What a person may change and what the agent chose for it. */
export type Fields = ReadonlyMap<string, unknown>;
/** Only what somebody typed in. */
export type Edits = Readonly<Record<string, string>>;

export const fieldText = (value: unknown): string => {
  if (Array.isArray(value)) return value.join('\n');
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
};

/** The agent signs the types too: a number stays a number, and a list is one line for each. */
const parse = (field: string, original: unknown, text: string): unknown => {
  if (typeof original === 'number' || NUMBERS.has(field) || isMoney(field))
    return text.trim() === '' ? Number.NaN : Number(text.replace(',', '.'));
  if (Array.isArray(original) || field === 'add_items')
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  return text;
};

interface IChanges {
  readonly args: Readonly<Record<string, unknown>>;
  /** Fields that need a number and have none. */
  readonly invalid: readonly string[];
}

/** What differs from what the agent chose. */
export const changesOf = (fields: Fields, edits: Edits): IChanges => {
  const parsed = [...fields]
    .filter(([field, original]) => edits[field] !== undefined && edits[field] !== fieldText(original))
    .map(([field, original]) => [field, parse(field, original, edits[field] ?? '')] as const);
  return {
    args: Object.fromEntries(parsed),
    invalid: parsed.flatMap(([field, value]) => (Number.isNaN(value) ? [field] : [])),
  };
};

const toShopTime = (text: string): string => {
  const at = new Date(text);
  if (Number.isNaN(at.getTime())) return '';
  return `${formatIsoDateInTimeZone(at)}T${getVietnamClockParts(at).clock.slice(0, 5)}`;
};

interface IActionFieldsProps {
  readonly fields: Fields;
  readonly edits: Edits;
  readonly invalid: readonly string[];
  readonly onEdit: (edits: Edits) => void;
}

export const ActionFields = ({ fields, edits, invalid, onEdit }: IActionFieldsProps) => (
  <div className="grid gap-4 sm:grid-cols-2">
    {[...fields].map(([field, original]) => {
      const text = edits[field] ?? fieldText(original);
      const edit = (next: string): void => {
        onEdit({ ...edits, [field]: next });
      };
      const shared = {
        label: fieldLabel(field),
        error: invalid.includes(field) ? 'Hãy nhập một số hợp lệ (ví dụ: 10).' : undefined,
      };
      if (isMoney(field))
        return (
          <MoneyField
            key={field}
            {...shared}
            valueVnd={text === '' ? null : Number(text)}
            onValueVndChange={(next) => {
              edit(next === null ? '' : String(next));
            }}
          />
        );
      if (field === 'scheduled_at')
        return (
          <FormField key={field} {...shared}>
            {(attrs) => (
              <DateTimeInput
                {...attrs}
                mode="datetime"
                value={toShopTime(text)}
                onValueChange={(next) => {
                  // The picker shows the time of the shop.
                  edit(next && `${next}:00+07:00`);
                }}
              />
            )}
          </FormField>
        );
      if (Array.isArray(original) || field === 'add_items' || LONG_TEXTS.has(field))
        return (
          <TextAreaField key={field} {...shared} className="sm:col-span-2" rows={4} value={text} onValueChange={edit} />
        );
      return (
        <TextField
          key={field}
          {...shared}
          inputMode={NUMBERS.has(field) ? 'decimal' : 'text'}
          value={text}
          onValueChange={edit}
        />
      );
    })}
  </div>
);
