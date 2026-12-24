import { Badge, Button, FormPageSection, formatDate, formatDateTime, ListPage, Tabs, useToast } from '@mu/ui';
import { type SubmitEvent, useRef, useState } from 'react';
import { useLoaderData, useRevalidator, useSearchParams } from 'react-router';
import { Alert } from '../../components/alert';
import { ConfirmField, MoneyField, SelectField, TextAreaField, TextField } from '../../components/fields';
import { focusFirstError } from '../../components/focus-first-error';
import { useUnsavedGuard } from '../../components/use-unsaved-guard';
import { bodyOf } from '../../lib/api-answer';
import { shopApi } from '../../lib/shop-api';
import { useWrite } from '../../lib/use-write';
import {
  isInForceWithoutApproval,
  loadPolicies,
  NAMES,
  POLICIES,
  type Policy,
  type PolicyName,
  rangeText,
  readTerms,
  termLabel,
  textsOf,
  valueText,
} from './policy';

export { loadPolicies as loader };

const MAX_REASON_LENGTH = 1000;

interface IPolicyProps {
  readonly name: PolicyName;
  /** Of this policy, the latest first. */
  readonly versions: readonly Policy[];
}

const StateBadge = ({ name, version }: { readonly name: PolicyName; readonly version: number | undefined }) => {
  if (version !== undefined) return <Badge tone="success">Phiên bản {version}</Badge>;
  return isInForceWithoutApproval(name) ? (
    <Badge tone="neutral">Mặc định v6.2</Badge>
  ) : (
    <Badge tone="warning">Chưa duyệt</Badge>
  );
};

const PolicyForm = ({ name, versions }: IPolicyProps) => {
  const [current] = versions;
  const { terms, explanation, title, startingValues = {} } = POLICIES[name];
  const [start] = useState(() => textsOf(name, current?.settings ?? startingValues));
  const [texts, setTexts] = useState(start);
  const [reason, setReason] = useState('');
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const { write, headersFor, isBusy, problem } = useWrite();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { question, release } = useUnsavedGuard(texts !== start || reason !== '');
  const { settings, errors } = readTerms(name, texts);
  const errorOf = (key: string): string | undefined => (isChecked ? errors[key] : undefined);

  const approve = async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setIsChecked(true);
    if (Object.keys(errors).length > 0 || !reason.trim() || !isConfirmed) {
      focusFirstError(form);
      return;
    }
    const body = {
      expectedVersion: current?.version ?? 0,
      settings,
      reason: reason.trim(),
      isConfirmed: true as const,
    };
    await write(async () => {
      const approved = bodyOf(
        await shopApi.POST('/api/v1/admin/policies/{name}/approval', {
          params: { path: { name } },
          headers: headersFor([name, body]),
          body,
        }),
      );
      release();
      notify({ tone: 'success', title: `Đã duyệt ${title}, phiên bản ${approved.version}.` });
      await revalidate();
    });
  };

  return (
    <form ref={form} noValidate onSubmit={(event) => void approve(event)}>
      <FormPageSection title={title} description={explanation}>
        <div className="flex flex-col gap-5">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <StateBadge name={name} version={current?.version} />
            {current ? `Áp dụng cho giao dịch mới từ ${formatDate(current.createdAt)}.` : null}
            {!current && isInForceWithoutApproval(name) ? 'Voucher đang được kiểm tra bằng ngưỡng mặc định.' : null}
            {!current && !isInForceWithoutApproval(name)
              ? 'Nghiệp vụ này chưa nhận giao dịch mới cho đến khi có phiên bản được duyệt.'
              : null}
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            {Object.entries(terms).map(([key, { label, options, unit }]) => {
              const change = (text: string): void => {
                setTexts((typed) => ({ ...typed, [key]: text }));
              };
              const field = { label, value: texts[key] ?? '', error: errorOf(key), onValueChange: change };
              if (options)
                return (
                  <SelectField
                    key={key}
                    {...field}
                    placeholder="Chọn rõ điều khoản"
                    options={options.map((option) => ({
                      value: String(option),
                      label: valueText(name, key, option),
                    }))}
                  />
                );
              if (unit === 'vnd')
                return (
                  <MoneyField
                    key={key}
                    label={label}
                    error={errorOf(key)}
                    hint={rangeText(name, key)}
                    valueVnd={texts[key] ? Number(texts[key]) : null}
                    onValueVndChange={(valueVnd) => {
                      change(valueVnd === null ? '' : String(valueVnd));
                    }}
                  />
                );
              return unit ? (
                <TextField
                  key={key}
                  {...field}
                  label={unit === 'rate' ? `${label} (%)` : `${label} (ngày)`}
                  inputMode={unit === 'rate' ? 'decimal' : 'numeric'}
                  hint={rangeText(name, key)}
                />
              ) : (
                <TextField key={key} {...field} className="sm:col-span-2" maxLength={1000} />
              );
            })}
          </div>
          <TextAreaField
            label="Lý do phê duyệt"
            isRequired
            rows={2}
            maxLength={MAX_REASON_LENGTH}
            value={reason}
            error={isChecked && !reason.trim() ? 'Hãy ghi lý do.' : undefined}
            onValueChange={setReason}
          />
          <ConfirmField
            label="Tôi phê duyệt chính xác các điều khoản này và kích hoạt cho giao dịch mới."
            isChecked={isConfirmed}
            hasError={isChecked && !isConfirmed}
            onChange={setIsConfirmed}
          />
          {problem ? <Alert>{problem}</Alert> : null}
          <Button type="submit" className="self-start" isLoading={isBusy}>
            Duyệt phiên bản {(current?.version ?? 0) + 1}
          </Button>
        </div>
      </FormPageSection>
      {question}
    </form>
  );
};

const History = ({ name, versions }: IPolicyProps) => (
  <FormPageSection
    title="Các phiên bản đã duyệt"
    description="Hợp đồng đã tạo giữ nguyên điều khoản của phiên bản khi đó."
  >
    {versions.length === 0 ? <p className="text-sm">Chưa có phiên bản nào.</p> : null}
    <ul className="flex flex-col gap-4 text-sm">
      {versions.map(({ id, version, createdAt, settings, reason }, index) => (
        <li key={id}>
          <details open={index === 0}>
            <summary className="cursor-pointer font-semibold">
              Phiên bản {version} · {formatDateTime(createdAt)}
            </summary>
            <dl className="mt-3 flex flex-col gap-2">
              {Object.entries(settings).map(([key, value]) => (
                <div key={key} className="flex justify-between gap-4">
                  <dt className="text-muted dark:text-bodydark">{termLabel(name, key)}</dt>
                  <dd className="text-right font-medium break-words">{valueText(name, key, value)}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 whitespace-pre-wrap text-muted dark:text-bodydark">{reason}</p>
          </details>
        </li>
      ))}
    </ul>
  </FormPageSection>
);

/** The terms the shop does business on; each approval is a new version, and nothing already contracted changes. */
export const Page = () => {
  const policies = useLoaderData<typeof loadPolicies>();
  const [search, setSearch] = useSearchParams();
  const name = NAMES.find((known) => known === search.get('name')) ?? 'loyalty';
  const versions = policies.filter((policy) => policy.name === name);
  return (
    <ListPage
      title="Chính sách nghiệp vụ"
      subtitle="Mỗi lần duyệt lưu phiên bản, người chịu trách nhiệm và lý do."
      tabs={
        <Tabs
          items={NAMES.map((value) => ({ value, label: POLICIES[value].title }))}
          value={name}
          listLabel="Nghiệp vụ"
          onValueChange={(value) => {
            setSearch({ name: value });
          }}
        />
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <PolicyForm key={`${name}-${versions[0]?.version ?? 0}`} name={name} versions={versions} />
        <History name={name} versions={versions} />
      </div>
    </ListPage>
  );
};
