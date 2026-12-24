import { FormField, Input, MoneyInput, Select, type ISelectOption, Textarea } from '@mu/ui';
import type { ComponentProps, ReactNode } from 'react';

interface IFieldProps {
  readonly label: ReactNode;
  readonly hint?: ReactNode;
  readonly error?: string | undefined;
  readonly isRequired?: boolean;
  readonly className?: string;
}

interface ITextFieldProps
  extends IFieldProps, Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'children' | 'className'> {
  readonly value: string;
  readonly onValueChange: (value: string) => void;
}

export const TextField = ({
  label,
  hint,
  error,
  isRequired = false,
  className,
  onValueChange,
  ...input
}: ITextFieldProps) => (
  <FormField label={label} hint={hint} error={error} isRequired={isRequired} className={className}>
    {(attrs) => (
      <Input
        {...input}
        {...attrs}
        onChange={(event) => {
          onValueChange(event.target.value);
        }}
      />
    )}
  </FormField>
);

interface ITextAreaFieldProps
  extends IFieldProps, Omit<ComponentProps<typeof Textarea>, 'value' | 'onChange' | 'children' | 'className'> {
  readonly value: string;
  readonly onValueChange: (value: string) => void;
}

export const TextAreaField = ({
  label,
  hint,
  error,
  isRequired = false,
  className,
  onValueChange,
  ...textarea
}: ITextAreaFieldProps) => (
  <FormField label={label} hint={hint} error={error} isRequired={isRequired} className={className}>
    {(attrs) => (
      <Textarea
        {...textarea}
        {...attrs}
        onChange={(event) => {
          onValueChange(event.target.value);
        }}
      />
    )}
  </FormField>
);

/** What the list shows for "nothing chosen": a choice of the list is never empty. */
const NOTHING = 'none';

interface ISelectFieldProps<TValue extends string> extends IFieldProps {
  readonly value: TValue | '';
  readonly onValueChange: (value: TValue | '') => void;
  readonly options: readonly (ISelectOption & { readonly value: TValue })[];
  readonly placeholder?: string;
  /** The choice of nothing, when that is allowed. */
  readonly emptyLabel?: string;
  readonly isDisabled?: boolean;
}

export const SelectField = <TValue extends string>({
  label,
  hint,
  error,
  isRequired = false,
  className,
  value,
  onValueChange,
  options,
  placeholder,
  emptyLabel,
  isDisabled = false,
}: ISelectFieldProps<TValue>) => (
  <FormField label={label} hint={hint} error={error} isRequired={isRequired} className={className}>
    {(attrs) => (
      <Select
        {...attrs}
        value={value === '' && emptyLabel !== undefined ? NOTHING : value}
        placeholder={placeholder}
        disabled={isDisabled}
        options={emptyLabel === undefined ? options : [{ value: NOTHING, label: emptyLabel }, ...options]}
        onValueChange={(next) => {
          onValueChange(options.find((option) => option.value === next)?.value ?? '');
        }}
      />
    )}
  </FormField>
);

interface IMoneyFieldProps extends IFieldProps {
  readonly valueVnd: number | null;
  readonly onValueVndChange: (valueVnd: number | null) => void;
  readonly isDisabled?: boolean;
}

export const MoneyField = ({
  label,
  hint,
  error,
  isRequired = false,
  className,
  isDisabled = false,
  ...money
}: IMoneyFieldProps) => (
  <FormField label={label} hint={hint} error={error} isRequired={isRequired} className={className}>
    {(attrs) => <MoneyInput {...money} {...attrs} disabled={isDisabled} />}
  </FormField>
);
