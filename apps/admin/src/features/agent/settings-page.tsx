import { Button, formatDateTime, FormPage, FormPageSection, formatVnd, Switch, useToast } from '@mu/ui';
import { type ReactNode, useId, useState } from 'react';
import { useLoaderData, useRevalidator } from 'react-router';
import { Alert } from '../../components/alert';
import { MoneyField, TextField } from '../../components/fields';
import { useWrite } from '../../lib/use-write';
import {
  loadSettings,
  saveSetting,
  type SettingChange,
  settingOf,
  type Settings,
  type Targets,
  type ValueOf,
} from './agent-settings';
import { AutonomyForm } from './autonomy-form';

export const loader = loadSettings;

const SWITCHES = [
  {
    key: 'growth.enabled',
    label: 'Cho Agent hoạt động',
    description:
      'Khi tắt, Agent không mở đề xuất tăng trưởng mới và mọi thay đổi của nó bị từ chối, trừ tạm dừng và hoàn tác.',
  },
  {
    key: 'brand.approved',
    label: 'Đã duyệt tài liệu thương hiệu',
    description: 'Trước khi duyệt, các năng lực bán hàng chỉ được tắt hoặc quan sát.',
  },
  {
    key: 'approvals.high.two_person',
    label: 'Hai người duyệt việc rủi ro cao',
    description: 'Cần hai quản trị viên khác nhau cùng duyệt.',
  },
] as const;

const SETTING_LABELS: Readonly<Record<string, string>> = {
  'growth.enabled': 'Cho Agent hoạt động',
  'growth.goal': 'Mục tiêu tháng',
  'growth.caps': 'Ngân sách quảng cáo',
  autonomy: 'Mức tự chủ',
  'brand.approved': 'Duyệt thương hiệu',
  'approvals.high.two_person': 'Hai người duyệt',
  'market.trend_keywords': 'Từ khóa xu hướng',
};

const SOURCES: Readonly<Record<Targets['revenueTargetSource'] | Targets['monthlyAdCapSource'], string>> = {
  owner: 'do bạn đặt',
  auto_last_year: 'tính từ cùng tháng năm trước',
  auto_trailing_3m: 'tính từ ba tháng gần nhất',
  auto: 'tính từ doanh thu tháng',
  none: 'chưa có lịch sử bán hàng, hãy tự đặt',
};

const amountText = (amountVnd: number | null, source: keyof typeof SOURCES): string =>
  `${amountVnd === null ? 'Chưa có' : formatVnd(amountVnd)}, ${SOURCES[source]}`;

const numberOf = (text: string): number | null => {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() === '' || Number.isNaN(value) ? null : value;
};

interface IAutoAmountProps {
  readonly label: string;
  readonly value: number | 'auto' | null;
  /** What the shop uses now. */
  readonly inUse: string | undefined;
  readonly onChange: (value: number | 'auto' | null) => void;
}

/** An amount of the owner, or the one the shop works out by itself. */
const AutoAmount = ({ label, value, inUse, onChange }: IAutoAmountProps) => (
  <div className="flex flex-col gap-3">
    <Switch
      label={`${label}: để hệ thống tự tính`}
      description={inUse && `Đang dùng: ${inUse}`}
      checked={value === 'auto'}
      onCheckedChange={(isAuto) => {
        onChange(isAuto ? 'auto' : null);
      }}
    />
    {value === 'auto' ? null : <MoneyField label={label} isRequired valueVnd={value} onValueVndChange={onChange} />}
  </div>
);

interface ISettingFormProps {
  readonly title: string;
  readonly saveLabel: string;
  readonly version: number;
  /** `null` while a field is empty. */
  readonly change: SettingChange | null;
  readonly onSaved: () => Promise<void>;
  readonly children: ReactNode;
}

const SettingForm = ({ title, saveLabel, version, change, onSaved, children }: ISettingFormProps) => {
  const { write, isBusy, problem } = useWrite();
  const [isIncomplete, setIsIncomplete] = useState(false);
  const id = useId();
  const save = async (): Promise<void> => {
    setIsIncomplete(change === null);
    if (!change) return;
    await write(async () => {
      await saveSetting(change, version);
      await onSaved();
    });
  };
  const shown = isIncomplete && change === null ? 'Hãy điền đủ các ô bằng số.' : problem;
  return (
    <FormPageSection title={title}>
      <form
        id={id}
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {children}
        {shown ? <Alert>{shown}</Alert> : null}
        <Button type="submit" className="self-start" isLoading={isBusy}>
          {saveLabel}
        </Button>
      </form>
    </FormPageSection>
  );
};

interface ISettingsProps {
  readonly settings: Settings;
  readonly targets: Targets | null;
  readonly onSaved: () => Promise<void>;
}

const GoalForm = ({ settings, targets, onSaved }: ISettingsProps) => {
  const { value: goal, version } = settingOf(settings, 'growth.goal');
  const [revenueVnd, setRevenueVnd] = useState<number | 'auto' | null>(goal.revenue_target_vnd);
  const [margin, setMargin] = useState(String(goal.margin_floor_pct));
  const [spend, setSpend] = useState(String(goal.max_spend_ratio_pct));
  const marginPercent = numberOf(margin);
  const spendPercent = numberOf(spend);
  const value: ValueOf<'growth.goal'> | null =
    revenueVnd === null || marginPercent === null || spendPercent === null
      ? null
      : { revenue_target_vnd: revenueVnd, margin_floor_pct: marginPercent, max_spend_ratio_pct: spendPercent };
  return (
    <SettingForm
      title="Mục tiêu tháng"
      saveLabel="Lưu mục tiêu"
      version={version}
      change={value && { key: 'growth.goal', value }}
      onSaved={onSaved}
    >
      <AutoAmount
        label="Doanh thu mục tiêu"
        value={revenueVnd}
        inUse={targets ? amountText(targets.revenueTargetVnd, targets.revenueTargetSource) : undefined}
        onChange={setRevenueVnd}
      />
      <TextField
        label="Biên lợi nhuận gộp tối thiểu (%)"
        inputMode="decimal"
        value={margin}
        onValueChange={setMargin}
      />
      <TextField
        label="Chi phí tiếp thị tối đa (% doanh thu)"
        inputMode="decimal"
        value={spend}
        onValueChange={setSpend}
      />
    </SettingForm>
  );
};

const CapsForm = ({ settings, targets, onSaved }: ISettingsProps) => {
  const { value: caps, version } = settingOf(settings, 'growth.caps');
  const [monthVnd, setMonthVnd] = useState<number | 'auto' | null>(caps.monthly_ad_cap_vnd);
  const [campaignVnd, setCampaignVnd] = useState<number | null>(caps.per_campaign_vnd);
  const [dayVnd, setDayVnd] = useState<number | null>(caps.per_day_vnd);
  const value: ValueOf<'growth.caps'> | null =
    monthVnd === null || campaignVnd === null || dayVnd === null
      ? null
      : { monthly_ad_cap_vnd: monthVnd, per_campaign_vnd: campaignVnd, per_day_vnd: dayVnd };
  return (
    <SettingForm
      title="Ngân sách quảng cáo"
      saveLabel="Lưu ngân sách"
      version={version}
      change={value && { key: 'growth.caps', value }}
      onSaved={onSaved}
    >
      <AutoAmount
        label="Tối đa mỗi tháng"
        value={monthVnd}
        inUse={targets ? amountText(targets.monthlyAdCapVnd, targets.monthlyAdCapSource) : undefined}
        onChange={setMonthVnd}
      />
      <MoneyField
        label="Tối đa mỗi chiến dịch"
        hint="Không quá mức của tháng."
        valueVnd={campaignVnd}
        onValueVndChange={setCampaignVnd}
      />
      <MoneyField
        label="Tối đa mỗi ngày"
        hint="Không quá mức của chiến dịch."
        valueVnd={dayVnd}
        onValueVndChange={setDayVnd}
      />
    </SettingForm>
  );
};

/** What the owner lets the agent do, and what it aims at. */
export const Page = () => {
  const { settings, targets, history } = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();

  const onSaved = async (): Promise<void> => {
    await revalidate();
    notify({ tone: 'success', title: 'Đã lưu cài đặt.' });
  };
  const turn = async (key: (typeof SWITCHES)[number]['key'], value: boolean): Promise<void> => {
    await write(async () => {
      await saveSetting({ key, value }, settingOf(settings, key).version);
      await onSaved();
    });
  };
  // A form starts again from what the server has once its setting was saved.
  const versionOf = (key: 'growth.goal' | 'growth.caps' | 'autonomy'): string =>
    `${key}-${settingOf(settings, key).version}`;
  const autonomy = settingOf(settings, 'autonomy');
  const shared = { settings, targets, onSaved };

  return (
    <FormPage title="Cài đặt Agent">
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          <FormPageSection title="Công tắc">
            <div className="flex flex-col gap-5">
              {SWITCHES.map(({ key, label, description }) => (
                <Switch
                  key={key}
                  label={label}
                  description={description}
                  disabled={isBusy}
                  checked={settingOf(settings, key).value}
                  onCheckedChange={(isOn) => void turn(key, isOn)}
                />
              ))}
              {problem ? <Alert>{problem}</Alert> : null}
            </div>
          </FormPageSection>
          <GoalForm key={versionOf('growth.goal')} {...shared} />
          <CapsForm key={versionOf('growth.caps')} {...shared} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <AutonomyForm
            key={versionOf('autonomy')}
            modes={autonomy.value}
            version={autonomy.version}
            onSaved={onSaved}
          />
          <FormPageSection title="Lịch sử thay đổi">
            {history.length === 0 ? (
              <p className="text-sm text-muted dark:text-bodydark">Chưa có thay đổi nào.</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {history.map(({ id, key, createdAt, changedByUserId, reason }) => (
                  <li key={id}>
                    <span className="text-muted dark:text-bodydark">{formatDateTime(createdAt)}</span> ·{' '}
                    {SETTING_LABELS[key] ?? key}
                    {changedByUserId === null ? ' · hệ thống' : ` · quản trị viên #${changedByUserId}`}
                    {reason ? <span className="block text-muted dark:text-bodydark">“{reason}”</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </FormPageSection>
        </div>
      </div>
    </FormPage>
  );
};
