import { Button, FormPageSection, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { approvePolicy, type Policy, type PolicyName } from '../utils/policy';
import { type ITerm, POLICIES, rangeText, typedOf, valueOf } from '../utils/policy-terms';

const REASON_MAX = 1000;

interface ITermFieldProps {
  readonly term: ITerm;
  readonly typed: string;
  readonly isChecked: boolean;
  readonly onChange: (typed: string) => void;
}

const TermField = ({ term, typed, isChecked, onChange }: ITermFieldProps) => {
  const { label, kind, options = [], max } = term;
  const error = isChecked && valueOf(term, typed) === null ? rangeText(term) : undefined;
  const hint = error === undefined ? rangeText(term) : undefined;
  const common = { label, error, isRequired: true };
  if (kind === 'buybacks')
    return <TextAreaField label={label} hint={hint} error={error} rows={4} value={typed} onValueChange={onChange} />;
  if (kind === 'choice')
    return (
      <SelectField
        {...common}
        placeholder="Chọn điều khoản"
        options={options.map(({ value, label: text }) => ({ value: String(value), label: text }))}
        value={typed}
        onValueChange={onChange}
      />
    );
  if (kind === 'money')
    return (
      <MoneyField
        {...common}
        hint={hint}
        valueVnd={typed === '' ? null : Number(typed)}
        onValueVndChange={(amountVnd) => {
          onChange(amountVnd === null ? '' : String(amountVnd));
        }}
      />
    );
  return (
    <TextField
      {...common}
      {...(kind === 'text' ? { maxLength: max } : { hint, inputMode: 'decimal' })}
      autoComplete="off"
      value={typed}
      onValueChange={onChange}
    />
  );
};

interface IApprovalFormProps {
  readonly name: PolicyName;
  readonly current: Policy | undefined;
  readonly canApprove?: boolean;
  readonly onSaved: () => Promise<void>;
}

/** Every rule of a policy, approved together as its next version. Deals already made keep theirs. */
export const ApprovalForm = ({ name, current, canApprove = true, onSaved }: IApprovalFormProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const { title, about, terms, start } = POLICIES[name];
  const [typed, setTyped] = useState<Readonly<Record<string, string>>>(() => {
    const known = current?.settings ?? start ?? {};
    return Object.fromEntries(terms.map((term) => [term.key, typedOf(term, known[term.key])]));
  });
  const [reason, setReason] = useState('');
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [isChecked, setIsChecked] = useState(false);

  const approve = async (): Promise<void> => {
    setIsChecked(true);
    const settings = Object.fromEntries(terms.map((term) => [term.key, valueOf(term, typed[term.key] ?? '')]));
    if (Object.values(settings).includes(null) || !reason.trim() || !isConfirmed) return;
    await write(async () => {
      await approvePolicy(name, {
        ...{ settings, expectedVersion: current?.version ?? 0, reason: reason.trim() },
        isConfirmed: true,
      });
      await onSaved();
      notify({ tone: 'success', title: `Đã duyệt chính sách ${title.toLowerCase()}.` });
    });
  };

  return (
    <FormPageSection title={title} description={about}>
      {!canApprove ? <Alert tone="info">Duyệt chính sách cầm cố cần quyền pháp chế do chủ cửa hàng cấp.</Alert> : null}
      <form
        noValidate
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void approve();
        }}
      >
        <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-2">
          {terms.map((term) => (
            <TermField
              key={term.key}
              term={term}
              typed={typed[term.key] ?? ''}
              isChecked={isChecked}
              onChange={(text) => {
                setTyped((all) => ({ ...all, [term.key]: text }));
              }}
            />
          ))}
        </div>
        <TextAreaField
          label="Lý do duyệt"
          isRequired
          rows={2}
          maxLength={REASON_MAX}
          value={reason}
          error={isChecked && !reason.trim() ? 'Hãy ghi lý do.' : undefined}
          onValueChange={setReason}
        />
        <ConfirmField
          label="Tôi duyệt đúng các điều khoản này và áp dụng cho giao dịch mới."
          isChecked={isConfirmed}
          hasError={isChecked && !isConfirmed}
          onChange={setIsConfirmed}
        />
        {problem ? <Alert>{problem}</Alert> : null}
        <Button type="submit" isLoading={isBusy}>
          Duyệt chính sách
        </Button>
      </form>
    </FormPageSection>
  );
};
