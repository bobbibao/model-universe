import { Checkbox, DateTimeInput, FormField, Input, MoneyInput, Select, type ISelectOption, Textarea } from '@mu/ui';
import type { ComponentProps, ReactNode } from 'react';
import { useId } from 'react';

interface IFieldProps {
  /** For a link that leads to the field; otherwise it gets one of its own. */
  readonly id?: string | undefined;
  readonly label: ReactNode;
  readonly hint?: ReactNode;
  readonly error?: string | undefined;
  readonly isRequired?: boolean;
  readonly className?: string;
}

interface ITextFieldProps
  extends IFieldProps, Omit<ComponentProps<typeof Input>, 'id' | 'value' | 'onChange' | 'children' | 'className'> {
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
  id,
  ...input
}: ITextFieldProps) => (
  <FormField htmlFor={id} label={label} hint={hint} error={error} isRequired={isRequired} className={className}>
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
  extends IFieldProps, Omit<ComponentProps<typeof Textarea>, 'id' | 'value' | 'onChange' | 'children' | 'className'> {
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
  id,
  ...textarea
}: ITextAreaFieldProps) => (
  <FormField htmlFor={id} label={label} hint={hint} error={error} isRequired={isRequired} className={className}>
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
  id,
}: ISelectFieldProps<TValue>) => (
  <FormField htmlFor={id} label={label} hint={hint} error={error} isRequired={isRequired} className={className}>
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
  id,
  ...money
}: IMoneyFieldProps) => (
  <FormField htmlFor={id} label={label} hint={hint} error={error} isRequired={isRequired} className={className}>
    {(attrs) => <MoneyInput {...money} {...attrs} disabled={isDisabled} />}
  </FormField>
);

interface IDateTimeFieldProps extends IFieldProps {
  readonly value: string;
  readonly onValueChange: (value: string) => void;
}

/** `YYYY-MM-DDTHH:mm` on the clock of the shop. */
export const DateTimeField = ({
  label,
  hint,
  error,
  isRequired = false,
  className,
  id,
  ...input
}: IDateTimeFieldProps) => (
  <FormField htmlFor={id} label={label} hint={hint} error={error} isRequired={isRequired} className={className}>
    {(attrs) => <DateTimeInput {...input} {...attrs} mode="datetime" />}
  </FormField>
);

/** `YYYY-MM-DD`, a day of the shop's calendar. */
export const DateField = ({ label, hint, error, isRequired = false, className, id, ...input }: IDateTimeFieldProps) => (
  <FormField htmlFor={id} label={label} hint={hint} error={error} isRequired={isRequired} className={className}>
    {(attrs) => <DateTimeInput {...input} {...attrs} mode="date" />}
  </FormField>
);

interface IConfirmFieldProps {
  readonly label: ReactNode;
  readonly isChecked: boolean;
  readonly hasError?: boolean | undefined;
  readonly error?: string | undefined;
  readonly onChange: (isChecked: boolean) => void;
}

const DEFAULT_CONFIRM_ERROR = 'Hãy đánh dấu xác nhận.';

/** What somebody has to vouch for before a write. */
export const ConfirmField = ({ label, isChecked, hasError = false, error, onChange }: IConfirmFieldProps) => {
  const errorId = useId();
  const message = error ?? (hasError && !isChecked ? DEFAULT_CONFIRM_ERROR : undefined);
  const isInvalid = hasError || message !== undefined;

  return (
    <div className="flex w-full min-w-0 flex-col">
      <Checkbox
        label={label}
        required
        hasError={isInvalid}
        aria-describedby={message ? errorId : undefined}
        checked={isChecked}
        onCheckedChange={(checked) => {
          onChange(checked === true);
        }}
      />
      {message ? (
        <p id={errorId} role="alert" className="mt-1 text-sm text-danger">
          {message}
        </p>
      ) : null}
    </div>
  );
};
