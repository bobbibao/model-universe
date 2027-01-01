import { Button, FormField, Input } from '@mu/ui';
import { useState } from 'react';
import type { ICredentials } from '../utils/sign-in';

export interface ISignInFormProps {
  readonly problem: string | undefined;
  readonly isBusy: boolean;
}

interface IPasswordFormProps extends ISignInFormProps {
  readonly onSubmit: (credentials: ICredentials) => void;
}

export const PasswordForm = ({ problem, isBusy, onSubmit }: IPasswordFormProps) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({ email: email.trim(), password });
      }}
    >
      <h1 className="text-xl font-semibold">Đăng nhập quản trị</h1>
      <FormField label="Email">
        {(attrs) => (
          <Input
            {...attrs}
            type="email"
            autoComplete="username"
            autoFocus
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
          />
        )}
      </FormField>
      <FormField label="Mật khẩu" error={problem}>
        {(attrs) => (
          <Input
            {...attrs}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
          />
        )}
      </FormField>
      <Button type="submit" isLoading={isBusy} isFullWidth>
        Đăng nhập
      </Button>
    </form>
  );
};
