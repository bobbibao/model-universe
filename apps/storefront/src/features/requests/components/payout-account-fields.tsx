'use client';

import { BANKS } from '@mu/domain';
import { FormField, Input } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

const NAME_MAX = 150;
const NUMBER_MAX = 50;

export interface IPayoutAccount {
  readonly bankName: string;
  readonly accountNumber: string;
  readonly accountHolder: string;
}

export const NO_ACCOUNT: IPayoutAccount = { bankName: '', accountNumber: '', accountHolder: '' };

/** People write an account number with spaces, dots and dashes; the bank takes only its letters and digits. */
export const accountNumberOf = ({ accountNumber }: IPayoutAccount): string => accountNumber.replaceAll(/[\s.-]/g, '');

/** Whether a transfer to this account can be made at all. */
export const isAccountComplete = (account: IPayoutAccount): boolean =>
  account.bankName.trim() !== '' &&
  account.accountHolder.trim() !== '' &&
  /^[A-Za-z\d]{4,34}$/.test(accountNumberOf(account));

export interface IPayoutAccountFieldsProps {
  readonly account: IPayoutAccount;
  readonly onChange: (account: IPayoutAccount) => void;
}

/** Where the shop sends money of this customer. A bank that is not in the list can be typed. */
export const PayoutAccountFields = ({ account, onChange }: IPayoutAccountFieldsProps) => {
  const t = useTranslations('requests');
  const listId = useId();
  const { bankName, accountNumber, accountHolder } = account;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FormField label={t('bank')} isRequired>
        {({ hasError, ...attrs }) => (
          <Input
            {...attrs}
            hasError={hasError}
            list={listId}
            autoComplete="off"
            maxLength={NAME_MAX}
            value={bankName}
            onChange={(event) => {
              onChange({ ...account, bankName: event.target.value });
            }}
          />
        )}
      </FormField>
      <datalist id={listId}>
        {BANKS.map(({ bin, name }) => (
          <option key={bin} value={name} />
        ))}
      </datalist>
      <FormField label={t('accountNumber')} isRequired>
        {({ hasError, ...attrs }) => (
          <Input
            {...attrs}
            hasError={hasError}
            inputMode="numeric"
            autoComplete="off"
            maxLength={NUMBER_MAX}
            value={accountNumber}
            onChange={(event) => {
              onChange({ ...account, accountNumber: event.target.value });
            }}
          />
        )}
      </FormField>
      <FormField label={t('accountHolder')} isRequired>
        {({ hasError, ...attrs }) => (
          <Input
            {...attrs}
            hasError={hasError}
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={NAME_MAX}
            value={accountHolder}
            onChange={(event) => {
              onChange({ ...account, accountHolder: event.target.value });
            }}
          />
        )}
      </FormField>
    </div>
  );
};
