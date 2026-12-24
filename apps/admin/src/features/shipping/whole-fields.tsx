import { Input, FormField } from '@mu/ui';

export interface IWholeFieldSpec<TKey extends string> {
  readonly key: TKey;
  readonly label: string;
  readonly min: number;
  readonly max: number;
}
export type WholeValues<TKey extends string> = Readonly<Record<TKey, number | null>>;

const isInRange = (value: number | null, { min, max }: Pick<IWholeFieldSpec<string>, 'min' | 'max'>): value is number =>
  value !== null && value >= min && value <= max;

/** The numbers once each of them is there and in its range, otherwise `null`. */
export const completeValues = <TKey extends string>(
  fields: readonly IWholeFieldSpec<TKey>[],
  values: WholeValues<TKey>,
): Record<TKey, number> | null =>
  fields.every((field) => isInRange(values[field.key], field)) ? (values as Record<TKey, number>) : null;

interface IWholeFieldsProps<TKey extends string> {
  readonly fields: readonly IWholeFieldSpec<TKey>[];
  readonly values: WholeValues<TKey>;
  /** Somebody tried to save, so what is missing shows. */
  readonly isChecked: boolean;
  readonly onChange: (key: TKey, value: number | null) => void;
}

/** Sizes, weights and other whole numbers side by side, each with its range. */
export const WholeFields = <TKey extends string>({ fields, values, isChecked, onChange }: IWholeFieldsProps<TKey>) =>
  fields.map((field) => {
    const { key, label, min, max } = field;
    const value = values[key];
    const range = `Từ ${min.toLocaleString('vi-VN')} đến ${max.toLocaleString('vi-VN')}.`;
    return (
      <FormField key={key} label={label} isRequired error={isChecked && !isInRange(value, field) ? range : undefined}>
        {(attrs) => (
          <Input
            {...attrs}
            inputMode="numeric"
            autoComplete="off"
            value={value === null ? '' : String(value)}
            onChange={({ target }) => {
              const digits = target.value.replace(/\D/g, '').slice(0, 9);
              onChange(key, digits === '' ? null : Number(digits));
            }}
          />
        )}
      </FormField>
    );
  });

export const BOX_FIELDS = [
  { key: 'weightGram', label: 'Cân nặng (g)', min: 1, max: 50_000 },
  { key: 'lengthCm', label: 'Dài (cm)', min: 1, max: 200 },
  { key: 'widthCm', label: 'Rộng (cm)', min: 1, max: 200 },
  { key: 'heightCm', label: 'Cao (cm)', min: 1, max: 200 },
] as const satisfies readonly IWholeFieldSpec<string>[];
export type BoxKey = (typeof BOX_FIELDS)[number]['key'];
