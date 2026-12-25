'use client';

import { type Control, Controller, type FieldPath, type FieldValues } from 'react-hook-form';
import { type ITextFieldProps as IPlainProps, TextField as PlainField } from '@/components/text-field';

type OwnedByForm = 'name' | 'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'ref' | 'error';

export interface ITextFieldProps<TValues extends FieldValues> extends Omit<IPlainProps, OwnedByForm> {
  readonly control: Control<TValues>;
  readonly name: FieldPath<TValues>;
}

/** A line of text of a form that `react-hook-form` holds. */
export const TextField = <TValues extends FieldValues>({ control, name, ...input }: ITextFieldProps<TValues>) => (
  <Controller
    control={control}
    name={name}
    render={({ field, fieldState }) => <PlainField {...input} {...field} error={fieldState.error?.message} />}
  />
);
