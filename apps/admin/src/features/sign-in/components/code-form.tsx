import { Button, FormField, Input } from '@mu/ui';
import { type ReactNode, useState } from 'react';
import type { ISignInFormProps } from './password-form';

interface ICodeFormProps extends ISignInFormProps {
  readonly title: string;
  readonly hint: string;
  readonly children?: ReactNode;
  readonly onSubmit: (code: string) => void;
}

export const CodeForm = ({ title, hint, problem, isBusy, children, onSubmit }: ICodeFormProps) => {
  const [code, setCode] = useState('');
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(code.trim());
      }}
    >
      <h1 className="text-xl font-semibold">{title}</h1>
      {children}
      <FormField label="Mã xác thực" hint={hint} error={problem}>
        {(attrs) => (
          <Input
            {...attrs}
            autoComplete="one-time-code"
            autoFocus
            required
            maxLength={32}
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
            }}
          />
        )}
      </FormField>
      <Button type="submit" isLoading={isBusy} isFullWidth>
        Xác nhận
      </Button>
    </form>
  );
};
