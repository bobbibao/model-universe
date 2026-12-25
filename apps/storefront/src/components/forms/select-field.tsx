import { type Ref, type SelectHTMLAttributes, useId } from 'react';
import { fieldAttributes, FieldFrame, type IFieldTexts } from './text-field';

interface ISelectOption {
  readonly value: string;
  readonly label: string;
}

export interface ISelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement>, IFieldTexts {
  readonly options: readonly ISelectOption[];
  readonly placeholder?: string;
  readonly ref?: Ref<HTMLSelectElement>;
}

/** A list to choose from with its label above it. */
export const SelectField = ({
  label,
  hint,
  error,
  id,
  options,
  placeholder,
  className = '',
  ...select
}: ISelectFieldProps) => {
  const ownId = useId();
  const fieldId = id ?? `${select.name ?? 'field'}-${ownId}`;
  return (
    <FieldFrame {...{ fieldId, className, label, hint, error }} isRequired={select.required === true}>
      <select {...select} {...fieldAttributes(fieldId, { hint, error })}>
        {placeholder === undefined ? null : <option value="">{placeholder}</option>}
        {options.map(({ value, label: text }) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </FieldFrame>
  );
};
