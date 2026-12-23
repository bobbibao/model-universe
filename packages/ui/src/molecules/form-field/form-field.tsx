'use client';

import { Label as LabelPrimitive } from 'radix-ui';
import { type JSX, type ReactNode, useId } from 'react';
import {
  Controller,
  type Control,
  type ControllerFieldState,
  type ControllerRenderProps,
  type FieldPath,
  type FieldValues,
  type UseFormStateReturn,
} from 'react-hook-form';
import { cn } from '../../lib/cn';

export interface IFormFieldControlAttrs {
  readonly id: string;
  readonly 'aria-describedby': string | undefined;
  readonly 'aria-invalid': boolean | undefined;
  readonly hasError: boolean;
}

export interface IUseFormFieldIdsOptions {
  readonly htmlFor?: string | undefined;
  readonly hasHint?: boolean | undefined;
  readonly hasError?: boolean | undefined;
  readonly extraDescribedBy?: string | undefined;
}

export interface IFormFieldIds {
  readonly controlId: string;
  readonly hintId: string;
  readonly errorId: string;
  readonly describedBy: string | undefined;
}

export const useFormFieldIds = ({
  htmlFor,
  hasHint = false,
  hasError = false,
  extraDescribedBy,
}: IUseFormFieldIdsOptions = {}): IFormFieldIds => {
  const generatedId = useId();
  const controlId = htmlFor !== undefined && htmlFor !== '' ? htmlFor : generatedId;
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;

  const describedByParts = [extraDescribedBy, hasHint ? hintId : undefined, hasError ? errorId : undefined].filter(
    (part): part is string => part !== undefined && part !== '',
  );

  return {
    controlId,
    hintId,
    errorId,
    describedBy: describedByParts.length > 0 ? describedByParts.join(' ') : undefined,
  };
};

const hasVisibleNode = (node: ReactNode): boolean =>
  node !== undefined && node !== null && node !== false && node !== '';

export interface IFormFieldProps {
  readonly label: ReactNode;
  readonly htmlFor?: string | undefined;
  readonly hint?: ReactNode | undefined;
  readonly error?: ReactNode | undefined;
  readonly isRequired?: boolean | undefined;
  readonly className?: string | undefined;
  readonly children: ReactNode | ((attrs: IFormFieldControlAttrs) => ReactNode);
}

export const FormField = ({
  label,
  htmlFor,
  hint,
  error,
  isRequired = false,
  className,
  children,
}: IFormFieldProps): JSX.Element => {
  const hasHint = hasVisibleNode(hint);
  const hasError = hasVisibleNode(error);
  const { controlId, hintId, errorId, describedBy } = useFormFieldIds({
    htmlFor,
    hasHint,
    hasError,
  });

  const controlAttrs: IFormFieldControlAttrs = {
    id: controlId,
    'aria-describedby': describedBy,
    'aria-invalid': hasError ? true : undefined,
    hasError,
  };

  return (
    <div className={cn('flex w-full flex-col', className)}>
      <LabelPrimitive.Root htmlFor={controlId} className="mb-2 block text-sm font-medium text-ink dark:text-white">
        {label}
        {isRequired ? (
          <span aria-hidden="true" className="ml-0.5 text-danger">
            *
          </span>
        ) : null}
      </LabelPrimitive.Root>
      {typeof children === 'function' ? children(controlAttrs) : children}
      {hasHint ? (
        <p id={hintId} className="mt-1.5 text-xs text-muted dark:text-bodydark">
          {hint}
        </p>
      ) : null}
      {hasError ? (
        <p id={errorId} role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
};

export interface IControlledFormFieldRenderParams<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> {
  readonly field: ControllerRenderProps<TFieldValues, TName>;
  readonly fieldState: ControllerFieldState;
  readonly formState: UseFormStateReturn<TFieldValues>;
  readonly controlAttrs: IFormFieldControlAttrs;
}

export interface IControlledFormFieldProps<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TContext = unknown,
  TTransformedValues = TFieldValues,
> {
  readonly control: Control<TFieldValues, TContext, TTransformedValues>;
  readonly name: TName;
  readonly label: ReactNode;
  readonly htmlFor?: string | undefined;
  readonly hint?: ReactNode | undefined;
  readonly error?: ReactNode | undefined;
  readonly isRequired?: boolean | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly className?: string | undefined;
  readonly render: (params: IControlledFormFieldRenderParams<TFieldValues, TName>) => ReactNode;
}

export const ControlledFormField = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TContext = unknown,
  TTransformedValues = TFieldValues,
>({
  control,
  name,
  label,
  htmlFor,
  hint,
  error,
  isRequired = false,
  isDisabled,
  className,
  render,
}: IControlledFormFieldProps<TFieldValues, TName, TContext, TTransformedValues>): JSX.Element => (
  <Controller
    control={control}
    name={name}
    {...(isDisabled !== undefined ? { disabled: isDisabled } : {})}
    render={({ field, fieldState, formState }) => (
      <FormField
        label={label}
        htmlFor={htmlFor}
        hint={hint}
        error={error ?? fieldState.error?.message}
        isRequired={isRequired}
        className={className}
      >
        {(controlAttrs) => render({ field, fieldState, formState, controlAttrs })}
      </FormField>
    )}
  />
);
