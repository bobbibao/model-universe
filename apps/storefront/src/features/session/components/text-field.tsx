'use client';

import { ControlledFormField, Input, type IInputProps } from '@mu/ui';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';

export interface ITextFieldProps<TValues extends FieldValues> extends Omit<
  IInputProps,
  'name' | 'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'ref' | 'hasError' | 'inputSize'
> {
  readonly control: Control<TValues>;
  readonly name: FieldPath<TValues>;
  readonly label: string;
  readonly hint?: string | undefined;
  readonly fieldClassName?: string | undefined;
}

/** A line of text of a form, with its label, hint and error. */
export const TextField = <TValues extends FieldValues>({
  control,
  name,
  label,
  hint,
  fieldClassName,
  required: isRequired = false,
  ...inputProps
}: ITextFieldProps<TValues>) => (
  <ControlledFormField
    control={control}
    name={name}
    label={label}
    hint={hint}
    isRequired={isRequired}
    className={fieldClassName}
    render={({ field, controlAttrs }) => (
      <Input {...inputProps} {...controlAttrs} {...field} aria-required={isRequired} inputSize="lg" />
    )}
  />
);
