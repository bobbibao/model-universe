import { type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes, useId } from 'react';

const INPUT_CLASS =
  'w-full rounded border-[1.5px] border-stroke bg-transparent px-4 py-3 text-black outline-none transition focus:border-brand-hover disabled:cursor-default disabled:bg-whiter dark:border-form-strokedark dark:bg-form-input dark:text-white dark:focus:border-brand-hover';

export interface IFieldTexts {
  readonly label: string;
  readonly hint?: ReactNode;
  readonly error?: string | undefined;
}

interface IFieldFrameProps extends IFieldTexts {
  readonly fieldId: string;
  readonly className: string;
  readonly isRequired: boolean;
  readonly children: ReactNode;
}

export const FieldFrame = ({ fieldId, className, label, isRequired, hint, error, children }: IFieldFrameProps) => (
  <div className={className}>
    <label htmlFor={fieldId} className="mb-2 block text-sm font-medium text-black dark:text-white">
      {label}
      {isRequired && (
        <span aria-hidden="true" className="form-required">
          {' '}
          *
        </span>
      )}
    </label>
    {children}
    {hint ? (
      <p id={`${fieldId}-hint`} className="form-field-hint">
        {hint}
      </p>
    ) : null}
    {error ? (
      <p id={`${fieldId}-error`} className="mt-1 text-sm text-danger">
        {error}
      </p>
    ) : null}
  </div>
);

export const fieldAttributes = (fieldId: string, { hint, error }: Pick<IFieldTexts, 'hint' | 'error'>) => ({
  id: fieldId,
  className: `${INPUT_CLASS} ${error ? 'border-danger' : ''}`,
  'aria-invalid': error ? true : undefined,
  'aria-describedby':
    [hint ? `${fieldId}-hint` : '', error ? `${fieldId}-error` : ''].filter(Boolean).join(' ') || undefined,
});

export interface ITextFieldProps extends InputHTMLAttributes<HTMLInputElement>, IFieldTexts {
  readonly ref?: Ref<HTMLInputElement>;
}

/** A line of text with its label above it. */
export const TextField = ({ label, hint, error, id, className = '', ...input }: ITextFieldProps) => {
  const ownId = useId();
  const fieldId = id ?? `${input.name ?? 'field'}-${ownId}`;
  return (
    <FieldFrame {...{ fieldId, className, label, hint, error }} isRequired={input.required === true}>
      <input {...input} {...fieldAttributes(fieldId, { hint, error })} />
    </FieldFrame>
  );
};

export interface ITextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, IFieldTexts {
  readonly ref?: Ref<HTMLTextAreaElement>;
}

export const TextAreaField = ({ label, hint, error, id, className = '', ref, ...input }: ITextAreaFieldProps) => {
  const ownId = useId();
  const fieldId = id ?? `${input.name ?? 'field'}-${ownId}`;
  return (
    <FieldFrame {...{ fieldId, className, label, hint, error }} isRequired={input.required === true}>
      <textarea rows={3} {...input} {...fieldAttributes(fieldId, { hint, error })} ref={ref} />
    </FieldFrame>
  );
};
